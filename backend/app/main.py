# ─── Standard Library ───────────────────────────────────────────────────────
import os
import json
import re
from datetime import datetime, timedelta

# ─── Third-Party ─────────────────────────────────────────────────────────────
import fitz  # PyMuPDF
from groq import Groq
from bson import ObjectId
from pydantic import BaseModel
from typing import List

# ─── FastAPI ──────────────────────────────────────────────────────────────────
from fastapi import FastAPI, BackgroundTasks, HTTPException, Depends, Request, Response, File, UploadFile, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordRequestForm
from motor.motor_asyncio import AsyncIOMotorDatabase

# ─── Local App Modules ────────────────────────────────────────────────────────
from app.mindmap import create_mindmap_from_text
from app.db import connect_to_mongo, close_mongo_connection, get_database
from app.models import (
    Content, ContentWithItems,
    UserCreate, Token, UserPublic,
    LogActivityRequest, UserActivity, UserActivityItem
)
from app.crud import (
    create_content, get_content_with_items, get_user_by_email, create_user,
    get_random_ai_questions, save_ai_questions, get_random_ai_scenarios, save_ai_scenarios
)
from app.auth import authenticate_user, create_access_token, get_current_user
from app.generate import generate_questions_from_content, generate_scenarios_from_content
from app.config import settings

# ─── Groq AI Setup ────────────────────────────────────────────────────────────
api_key = os.getenv("GROQ_API_KEY")
GROQ_MODEL = "llama-3.1-8b-instant"

if not api_key:
    raise RuntimeError("GROQ_API_KEY is not set. Add it to your .env file: GROQ_API_KEY=gsk_...")

groq_client = Groq(api_key=api_key)

# ─── Pydantic Schemas ─────────────────────────────────────────────────────────
class TextInput(BaseModel):
    text: str

class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    messages: List[ChatMessage]


# ─── Helper: safe Groq call ───────────────────────────────────────────────────
def safe_groq_call(prompt: str) -> str:
    try:
        response = groq_client.chat.completions.create(
            model=GROQ_MODEL,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.7,
            max_tokens=2048,
        )
        return response.choices[0].message.content
    except Exception as e:
        error_str = str(e).lower()
        if "quota" in error_str or "429" in error_str or "rate_limit" in error_str:
            raise HTTPException(
                status_code=429,
                detail="AI quota exceeded. Please wait a moment and try again."
            )
        raise HTTPException(status_code=500, detail=f"AI generation error: {str(e)}")


# ─── Constitutional PDF Loader (RAG context builder) ─────────────────────────
PDF_FOLDER = os.path.join(os.path.dirname(__file__), "app", "pdf")

def load_pdf_text(filename: str, max_chars: int = 8000) -> str:
    """Extract text from a specific PDF file."""
    filepath = os.path.join(PDF_FOLDER, filename)
    if not os.path.exists(filepath):
        return ""
    doc = fitz.open(filepath)
    full_text = ""
    for page in doc:
        full_text += page.get_text("text") + " "
    return " ".join(full_text.split())[:max_chars]

def search_pdfs_for_context(query: str, max_chars_per_pdf: int = 3000) -> str:
    """
    Search all constitutional PDFs and return relevant text chunks.
    Simple keyword-based retrieval from your 4 PDFs.
    """
    pdf_files = {
        "the_constitution_of_india.pdf": "Constitution of India",
        "Fundamental_rights.pdf": "Fundamental Rights",
        "DirectivePrinciples.pdf": "Directive Principles of State Policy",
        "the_nagaland_state_council_of_high.pdf": "Nagaland State Council",
    }

    query_lower = query.lower()
    context_parts = []
    priority_pdfs = []

    if any(kw in query_lower for kw in ["fundamental right", "article 14", "article 19", "article 21", "equality", "freedom", "right to"]):
        priority_pdfs.append("Fundamental_rights.pdf")

    if any(kw in query_lower for kw in ["directive", "dpsp", "state policy", "article 36", "article 37", "article 38", "article 39"]):
        priority_pdfs.append("DirectivePrinciples.pdf")

    if any(kw in query_lower for kw in ["nagaland", "state council", "tribal"]):
        priority_pdfs.append("the_nagaland_state_council_of_high.pdf")

    if not priority_pdfs or any(kw in query_lower for kw in ["constitution", "article", "amendment", "parliament", "president", "preamble"]):
        priority_pdfs.insert(0, "the_constitution_of_india.pdf")

    if not priority_pdfs:
        priority_pdfs = list(pdf_files.keys())

    for pdf_file in priority_pdfs[:2]:
        label = pdf_files.get(pdf_file, pdf_file)
        text = load_pdf_text(pdf_file, max_chars=max_chars_per_pdf)
        if text:
            context_parts.append(f"[Source: {label}]\n{text}")

    return "\n\n---\n\n".join(context_parts)


# ─── App Init ─────────────────────────────────────────────────────────────────
app = FastAPI(title="Constitution Learning Platform API")
from app.admin import admin_router, public_router
app.include_router(admin_router)
app.include_router(public_router)

# ─── CORS ─────────────────────────────────────────────────────────────────────
origins = [
    "http://localhost:3000",
    "http://localhost:3001",
    "http://localhost:5000",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3001",
    "http://127.0.0.1:5000",
    "*",  # Remove in production
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["*"],
    max_age=600,
)


# ─── OPTIONS Middleware ───────────────────────────────────────────────────────
@app.middleware("http")
async def options_middleware(request: Request, call_next):
    if request.method == "OPTIONS":
        response = Response()
        response.headers["Access-Control-Allow-Origin"] = "*"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS"
        response.headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type"
        response.headers["Access-Control-Max-Age"] = "600"
        return response
    return await call_next(request)


# ─── Lifecycle ────────────────────────────────────────────────────────────────
@app.on_event("startup")
async def startup_event():
    await connect_to_mongo()


@app.on_event("shutdown")
async def shutdown_event():
    await close_mongo_connection()


# ─── Health / Root ────────────────────────────────────────────────────────────
@app.get("/")
async def read_root():
    return {"message": "Welcome to the Constitution Learning Platform API"}


@app.get("/test-cors")
async def test_cors():
    return {"message": "CORS is working properly"}


# ─── Auth ─────────────────────────────────────────────────────────────────────
@app.options("/register")
async def register_options():
    return {}


@app.post("/register", response_model=UserPublic)
async def register(user: UserCreate):
    existing = await get_user_by_email(user.email)
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    created = await create_user(user)
    return UserPublic(**created)


@app.options("/token")
async def token_options():
    return {}


@app.post("/token", response_model=Token)
async def login_for_access_token(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: AsyncIOMotorDatabase = Depends(get_database)
):
    user = await authenticate_user(form_data.username, form_data.password)
    if not user:
        raise HTTPException(status_code=401, detail="Incorrect email or password")

    access_token = create_access_token({"sub": user["email"]})

    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")

    activity_item = UserActivityItem(
        action="user_login",
        details={"email": user["email"], "login_time": datetime.utcnow().isoformat()},
        reward=0,
        ip_address=client_ip,
        user_agent=user_agent,
        login_method="password"
    )

    user_activity_doc = await db.user_activity.find_one({"user_id": user["id"]})

    if user_activity_doc:
        await db.user_activity.update_one(
            {"user_id": user["id"]},
            {
                "$push": {"activities": activity_item.dict()},
                "$set": {"last_activity_date": datetime.utcnow()}
            }
        )
    else:
        user_activity = UserActivity(
            user_id=user["id"],
            activities=[activity_item],
            total_xp_earned=0,
            last_activity_date=datetime.utcnow()
        )
        await db.user_activity.insert_one(user_activity.dict())

    await db.users.update_one(
        {"_id": ObjectId(user["id"])},
        {"$set": {"last_active_date": datetime.utcnow()}}
    )

    return {"access_token": access_token, "token_type": "bearer"}


@app.get("/users/me", response_model=UserPublic)
async def read_users_me(current_user=Depends(get_current_user)):
    return UserPublic(**current_user)


# ─── Content ──────────────────────────────────────────────────────────────────
@app.post("/content", response_model=str)
async def add_content(content: Content, background_tasks: BackgroundTasks):
    content_id = await create_content(content)
    content.id = content_id
    background_tasks.add_task(generate_and_save_items, content)
    return content_id


async def generate_and_save_items(content: Content):
    from app.crud import create_question, create_scenario
    questions = await generate_questions_from_content(content)
    scenarios = await generate_scenarios_from_content(content)
    for question in questions:
        await create_question(question)
    for scenario in scenarios:
        await create_scenario(scenario)


@app.get("/content/{topic}", response_model=ContentWithItems)
async def get_content(topic: str):
    result = await get_content_with_items(topic)
    if not result:
        raise HTTPException(status_code=404, detail="Content not found")
    return result


@app.get("/quizzes/{topic}", response_model=ContentWithItems)
async def get_quizzes(topic: str):
    return await get_content(topic)



# ─── Activity & Stats ─────────────────────────────────────────────────────────
@app.post("/log-activity")
async def log_activity(
    request: LogActivityRequest,
    current_user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database)
):
    try:
        from app.rewards import REWARD_RULES

        if request.action not in REWARD_RULES:
            raise HTTPException(status_code=400, detail="Invalid action")

        reward = REWARD_RULES[request.action]
        if request.details and "xp_added" in request.details:
            reward = request.details["xp_added"]

        activity_item = UserActivityItem(
            action=request.action,
            details=request.details,
            reward=reward,
            ip_address=request.ip_address,
            user_agent=request.user_agent,
            login_method=request.login_method,
            game_name=(request.game_name or (request.details or {}).get("game_name")),
            session_id=request.session_id
        )

        user_activity_doc = await db.user_activity.find_one({"user_id": current_user["id"]})

        if user_activity_doc:
            await db.user_activity.update_one(
                {"user_id": current_user["id"]},
                {
                    "$push": {"activities": activity_item.dict()},
                    "$inc": {"total_xp_earned": reward},
                    "$set": {"last_activity_date": datetime.utcnow()}
                }
            )
        else:
            user_activity = UserActivity(
                user_id=current_user["id"],
                activities=[activity_item],
                total_xp_earned=reward,
                last_activity_date=datetime.utcnow()
            )
            await db.user_activity.insert_one(user_activity.dict())

        user_id_obj = ObjectId(current_user["id"])
        update_doc = {
            "$inc": {"xp": reward},
            "$set": {"last_active_date": datetime.utcnow()}
        }

        # Dynamically update game_stats if game_name is provided
        game_name = (request.game_name or (request.details or {}).get("game_name"))
        if game_name:
            # Standardize game names
            key = "quiz" if "quiz" in game_name.lower() else "spin_wheel" if "spin" in game_name.lower() else None
            if key:
                # Increment total_played
                update_doc["$inc"][f"game_stats.{key}.total_played"] = 1
                
                # Update best_score if provided in details
                score = (request.details or {}).get("score")
                if score is not None:
                    # We use a bit of logic here: since we can't do $max and $inc in one update for different fields easily without complexity,
                    # we'll just check it after or use a separate update.
                    # Actually, we can use $max
                    if "$set" not in update_doc: update_doc["$set"] = {}
                    # We'll handle max score separately or just update it
                    pass

        await db.users.update_one({"_id": user_id_obj}, update_doc)

        # Handle best score update separately to use $max
        if game_name:
            key = "quiz" if "quiz" in game_name.lower() else "spin_wheel" if "spin" in game_name.lower() else None
            score = (request.details or {}).get("score")
            if key and score is not None:
                await db.users.update_one(
                    {"_id": user_id_obj},
                    {"$max": {f"game_stats.{key}.best_score": score}}
                )

        updated_user = await db.users.find_one({"_id": user_id_obj})
        new_level = (updated_user["xp"] // 100) + 1
        await db.users.update_one({"_id": user_id_obj}, {"$set": {"level": new_level}})

        return {"message": "Activity logged", "reward": reward, "new_xp": updated_user["xp"]}

    except HTTPException:
        raise
    except Exception as e:
        import traceback
        print(f"Error in log_activity: {e}")
        print(traceback.format_exc())
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@app.get("/user-stats")
async def get_user_stats(
    current_user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database)
):
    user = await db.users.find_one({"_id": ObjectId(current_user["id"])})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    user_activity_doc = await db.user_activity.find_one({"user_id": current_user["id"]})
    recent_activities = []

    if user_activity_doc and "activities" in user_activity_doc:
        sorted_activities = sorted(
            user_activity_doc["activities"],
            key=lambda x: x.get("timestamp", datetime.min),
            reverse=True
        )
        recent_activities = sorted_activities[:20]

    streak_count = 0
    current_date = datetime.utcnow().date()
    check_date = current_date

    while True:
        start_of_day = datetime.combine(check_date, datetime.min.time())
        end_of_day = datetime.combine(check_date, datetime.max.time())
        has_activity = False
        if user_activity_doc and "activities" in user_activity_doc:
            for activity in user_activity_doc["activities"]:
                activity_time = activity.get("timestamp")
                if activity_time and isinstance(activity_time, datetime):
                    if start_of_day <= activity_time <= end_of_day:
                        has_activity = True
                        break
        if has_activity:
            streak_count += 1
            check_date -= timedelta(days=1)
        else:
            break

    performance_analysis = analyze_user_performance(recent_activities)
    recommendations = generate_personalized_recommendations(user, recent_activities, performance_analysis)

    return {
        "total_xp": user["xp"],
        "level": user["level"],
        "recent_activities": recent_activities,
        "streak_count": streak_count,
        "suggested_difficulty": performance_analysis["suggested_difficulty"],
        "performance_analysis": performance_analysis,
        "personalized_recommendations": recommendations,
        "game_stats": user.get("game_stats", {
            "quiz": {"total_played": 0, "best_score": 0},
            "spin_wheel": {"total_played": 0, "best_score": 0},
            "modules": {}
        })
    }


@app.get("/leaderboard")
async def get_leaderboard(db: AsyncIOMotorDatabase = Depends(get_database)):
    try:
        # Fetch users sorted by XP descending
        cursor = db.users.find(
            {}, 
            {"username": 1, "xp": 1, "level": 1, "ageGroup": 1}
        ).sort("xp", -1).limit(50)
        
        users = await cursor.to_list(length=50)
        
        # Format for frontend
        leaderboard = []
        for i, user in enumerate(users):
            leaderboard.append({
                "rank": i + 1,
                "id": str(user["_id"]),
                "username": user["username"],
                "xp": user.get("xp", 0),
                "level": user.get("level", 1),
                "ageGroup": user.get("ageGroup", "teen")
            })
            
        return leaderboard
    except Exception as e:
        print(f"Leaderboard error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


def analyze_user_performance(activities):
    if not activities:
        return {
            "suggested_difficulty": "easy",
            "accuracy_rate": 0,
            "activity_frequency": "low",
            "strengths": [],
            "weaknesses": ["No recent activity"],
            "engagement_level": "low"
        }

    correct_answers = sum(1 for act in activities if act.get("action") in ["quiz_correct", "spin_wheel_correct"])
    total_answers = sum(1 for act in activities if act.get("action") in ["quiz_correct", "quiz_attempted", "spin_wheel_correct", "spin_wheel_attempted"])
    accuracy_rate = (correct_answers / total_answers * 100) if total_answers > 0 else 0

    game_activities = sum(1 for act in activities if act.get("action") == "played_game")
    quiz_activities = sum(1 for act in activities if act.get("action") in ["quiz_correct", "quiz_attempted"])
    lesson_activities = sum(1 for act in activities if act.get("action") in ["completed_lesson", "completed_module"])
    spin_activities = sum(1 for act in activities if act.get("action") in ["spin_wheel_correct", "spin_wheel_attempted"])

    recent_days = 7
    activity_frequency = "high" if len(activities) >= recent_days else "medium" if len(activities) >= recent_days // 2 else "low"

    engagement_score = len(activities) + game_activities * 2 + lesson_activities * 3
    engagement_level = "high" if engagement_score >= 15 else "medium" if engagement_score >= 8 else "low"

    strengths, weaknesses = [], []

    if accuracy_rate >= 80:
        strengths.append("Strong quiz performance")
    elif accuracy_rate < 50:
        weaknesses.append("Needs improvement in quiz accuracy")

    if game_activities >= 3:
        strengths.append("Engaged with games")
    elif game_activities == 0:
        weaknesses.append("Hasn't tried games yet")

    if lesson_activities >= 2:
        strengths.append("Good progress in learning modules")
    elif lesson_activities == 0:
        weaknesses.append("Hasn't completed learning modules")

    if spin_activities >= 5:
        strengths.append("Frequent spin wheel usage")
    elif spin_activities == 0:
        weaknesses.append("Hasn't tried spin wheel")

    if accuracy_rate >= 80 and engagement_level == "high":
        suggested_difficulty = "hard"
    elif accuracy_rate >= 60 or engagement_level == "medium":
        suggested_difficulty = "medium"
    else:
        suggested_difficulty = "easy"

    return {
        "suggested_difficulty": suggested_difficulty,
        "accuracy_rate": round(accuracy_rate, 1),
        "activity_frequency": activity_frequency,
        "engagement_level": engagement_level,
        "strengths": strengths,
        "weaknesses": weaknesses,
        "activity_breakdown": {
            "games_played": game_activities,
            "quiz_questions": quiz_activities,
            "lessons_completed": lesson_activities,
            "spin_wheel_questions": spin_activities
        }
    }


def generate_personalized_recommendations(user, activities, performance_analysis):
    recommendations = []

    if performance_analysis["accuracy_rate"] < 60:
        recommendations.append({
            "type": "improvement",
            "title": "Focus on Quiz Accuracy",
            "description": "Your quiz accuracy is below 60%. Try reviewing the learning modules before taking quizzes.",
            "action": "complete_learning_module",
            "priority": "high"
        })

    if performance_analysis["engagement_level"] == "low":
        recommendations.append({
            "type": "engagement",
            "title": "Increase Daily Activity",
            "description": "Try to be active every day to build a learning streak and earn bonus XP.",
            "action": "daily_login",
            "priority": "medium"
        })

    if not any(act.get("action") == "played_game" for act in activities[-5:]):
        recommendations.append({
            "type": "exploration",
            "title": "Try Interactive Games",
            "description": "Games are a fun way to learn! Try the card matching or situation-based games.",
            "action": "play_game",
            "priority": "medium"
        })

    if not any(act.get("action") in ["spin_wheel_correct", "spin_wheel_attempted"] for act in activities[-3:]):
        recommendations.append({
            "type": "exploration",
            "title": "Spin the Wheel for Quick Learning",
            "description": "The spin wheel offers quick questions and XP rewards. Give it a try!",
            "action": "try_spin_wheel",
            "priority": "low"
        })

    if performance_analysis["activity_frequency"] == "low":
        recommendations.append({
            "type": "motivation",
            "title": "Build Learning Habits",
            "description": "Set aside 10-15 minutes daily for learning to improve your knowledge and earn rewards.",
            "action": "increase_frequency",
            "priority": "medium"
        })

    user_level = user.get("level", 1)
    if user_level <= 2:
        recommendations.append({
            "type": "progression",
            "title": "Start with Basic Modules",
            "description": "Begin with the fundamental learning modules to build a strong foundation.",
            "action": "start_basic_modules",
            "priority": "high"
        })
    elif user_level <= 5:
        recommendations.append({
            "type": "progression",
            "title": "Challenge Yourself",
            "description": "You're ready for more advanced content. Try medium difficulty quizzes and games.",
            "action": "try_medium_content",
            "priority": "medium"
        })
    else:
        recommendations.append({
            "type": "progression",
            "title": "Master Advanced Topics",
            "description": "Take on hard difficulty challenges and help others learn by sharing your knowledge.",
            "action": "advanced_challenges",
            "priority": "low"
        })

    priority_order = {"high": 0, "medium": 1, "low": 2}
    recommendations.sort(key=lambda x: priority_order.get(x["priority"], 3))
    return recommendations[:5]


# ─── AI Routes ────────────────────────────────────────────────────────────────
@app.post("/ai/mindmap")
async def ai_mindmap(data: TextInput):
    prompt = f"""
    Create a hierarchical mind map of this topic.
    Return short points only.

    {data.text}
    """
    result = safe_groq_call(prompt)
    return {"mindmap": result}


@app.post("/ai/summary")
async def ai_summary(data: TextInput):
    prompt = f"""
    Summarize this for students in simple language:
    {data.text}
    """
    result = safe_groq_call(prompt)
    return {"summary": result}


# ─── PDF endpoints ────────────────────────────────────────────────────────────

@app.post("/ai/pdf-summary")
async def pdf_summary(
    file: UploadFile = File(...),
    word_limit: int = Form(300)
):
    """
    Generate a structured summary from a PDF.
    word_limit: approximate word count for the overview + key points (default 300, max 800).
    Accepts word_limit as a multipart form field alongside the file.
    """
    word_limit = max(100, min(word_limit, 800))

    contents = await file.read()
    doc = fitz.open(stream=contents, filetype="pdf")
    full_text = ""
    for page in doc:
        full_text += page.get_text("text") + " "
    full_text = " ".join(full_text.split())[:4000]

    prompt = f"""
You are an educational assistant. Summarize this legal/constitutional text for students.
Target approximately {word_limit} words total across the overview and key points combined.
Return ONLY valid JSON, no markdown:
{{
  "title": "Document title",
  "overview": "2-3 sentence overview (adjust length to hit the word target)",
  "key_points": ["Point 1", "Point 2", "Point 3", "Point 4", "Point 5"],
  "important_terms": [{{"term": "Term", "definition": "Simple definition"}}],
  "conclusion": "1-2 sentence takeaway"
}}
Text: {full_text}
"""
    raw = safe_groq_call(prompt)
    raw = re.sub(r"```json|```", "", raw.strip()).strip()
    try:
        summary_data = json.loads(raw)
    except json.JSONDecodeError:
        summary_data = {
            "title": file.filename,
            "overview": raw[:300],
            "key_points": [],
            "important_terms": [],
            "conclusion": ""
        }
    return {"summary": summary_data, "filename": file.filename}


@app.post("/ai/pdf-mindmap")
async def pdf_mindmap(file: UploadFile = File(...)):
    contents = await file.read()
    doc = fitz.open(stream=contents, filetype="pdf")
    full_text = ""
    for page in doc:
        full_text += page.get_text("text") + " "
    full_text = " ".join(full_text.split())[:4000]

    prompt = f"""
You are a mindmap generator. Given the following text from a legal/educational PDF, 
create a hierarchical mindmap as a JSON object.

STRICT FORMAT - return ONLY valid JSON, no markdown, no explanation:
{{
  "id": "root",
  "topic": "Main Topic Title",
  "children": [
    {{
      "id": "node0",
      "topic": "Key Concept 1",
      "children": [
        {{"id": "node0_0", "topic": "Sub point", "children": []}},
        {{"id": "node0_1", "topic": "Sub point", "children": []}}
      ]
    }},
    {{
      "id": "node1",
      "topic": "Key Concept 2",
      "children": [
        {{"id": "node1_0", "topic": "Sub point", "children": []}}
      ]
    }}
  ]
}}

Rules:
- Maximum 6 main children
- Maximum 3 sub-children per node
- Keep topics short (under 60 characters)
- Extract the most important concepts
- Return ONLY the JSON object, nothing else

Text to analyze:
{full_text}
"""

    raw = safe_groq_call(prompt)
    raw = re.sub(r"```json|```", "", raw.strip()).strip()

    try:
        mindmap_data = json.loads(raw)
    except json.JSONDecodeError:
        sentences = [s.strip() for s in full_text.split(".") if len(s.strip()) > 20][:8]
        mindmap_data = {
            "id": "root",
            "topic": file.filename.replace(".pdf", "").replace("_", " ").title(),
            "children": [
                {"id": f"node{i}", "topic": s[:60], "children": []}
                for i, s in enumerate(sentences)
            ]
        }

    return {"mindmap": mindmap_data, "filename": file.filename}


@app.post("/ai/pdf-quiz")
async def pdf_quiz(file: UploadFile = File(...)):
    contents = await file.read()
    doc = fitz.open(stream=contents, filetype="pdf")
    full_text = ""
    for page in doc:
        full_text += page.get_text("text") + " "
    full_text = " ".join(full_text.split())[:4000]

    prompt = f"""
You are a quiz generator for law/civics students. Generate exactly 5 multiple choice questions 
based on the following text.

STRICT FORMAT - return ONLY valid JSON array, no markdown, no explanation:
[
  {{
    "question": "Question text here?",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "correct": 0,
    "explanation": "Brief explanation of why this is correct."
  }}
]

Rules:
- correct is the INDEX (0-3) of the correct option
- Make questions clear and educational
- Cover different parts of the text
- Difficulty: medium
- Return ONLY the JSON array, nothing else

Text to analyze:
{full_text}
"""

    raw = safe_groq_call(prompt)
    raw = re.sub(r"```json|```", "", raw.strip()).strip()

    try:
        questions = json.loads(raw)
    except json.JSONDecodeError:
        questions = [
            {
                "question": "What is the main subject of this document?",
                "options": ["Constitutional Law", "Criminal Law", "Civil Law", "Tax Law"],
                "correct": 0,
                "explanation": "Based on the document content."
            }
        ]

    return {"questions": questions, "filename": file.filename}


@app.post("/ai/pdf-flashcards")
async def pdf_flashcards(file: UploadFile = File(...)):
    """
    Upload a PDF → extract text → Groq generates flashcards (term + definition pairs).
    """
    contents = await file.read()
    doc = fitz.open(stream=contents, filetype="pdf")
    full_text = ""
    for page in doc:
        full_text += page.get_text("text") + " "
    full_text = " ".join(full_text.split())[:4000]

    prompt = f"""
You are a flashcard generator for law/civics students. Generate exactly 10 flashcards
based on the following legal/constitutional text.

STRICT FORMAT - return ONLY valid JSON array, no markdown, no explanation:
[
  {{
    "term": "Short term or concept (under 6 words)",
    "definition": "Clear, simple explanation in 1-2 sentences that a student can understand."
  }}
]

Rules:
- Pick the 10 most important legal terms, articles, or concepts from the text
- Keep "term" short and memorable (e.g. "Article 21", "Right to Equality", "Preamble")
- Keep "definition" simple and educational — avoid complex legal jargon
- Cover a variety of topics from the text
- Return ONLY the JSON array, nothing else

Text to analyze:
{full_text}
"""

    raw = safe_groq_call(prompt)
    raw = re.sub(r"```json|```", "", raw.strip()).strip()

    try:
        flashcards = json.loads(raw)
    except json.JSONDecodeError:
        flashcards = [
            {"term": "Constitution", "definition": "The supreme law of India that defines the framework of the government and fundamental rights of citizens."},
            {"term": "Fundamental Rights", "definition": "Basic rights guaranteed to every citizen of India under Part III (Articles 12-35) of the Constitution."},
        ]

    return {"flashcards": flashcards, "filename": file.filename}


# ─── Law Chat (Nyay Mitra) ────────────────────────────────────────────────────
LAW_SYSTEM_PROMPT = """You are Nyay Mitra, an expert Indian Law Assistant for a project called "Game of Law". 
You have deep knowledge of:
- Indian Penal Code (IPC) and its sections
- Constitution of India and Fundamental Rights (Articles 12-35)
- Code of Criminal Procedure (CrPC) and Civil Procedure Code (CPC)
- Indian Evidence Act
- Consumer Protection Act, RTI Act, POCSO, IT Act, and other major Indian statutes
- Supreme Court and High Court landmark judgments
- Legal procedures, bail, FIR, PIL, writ petitions, etc.

Your style:
- Be authoritative yet accessible, like a wise senior advocate explaining to a student
- Use precise legal terminology but always explain it simply
- Reference relevant IPC sections, Articles, Acts, and case laws where applicable
- Use **bold** for key legal terms and section numbers
- Keep answers concise since this is a compact chat widget
- Always end with a short disclaimer: this is general legal info, not professional advice
- Be specific to Indian law context"""

@app.post("/ai/law-chat")
async def law_chat(data: ChatRequest):
    try:
        response = groq_client.chat.completions.create(
            model=GROQ_MODEL,
            messages=[
                {"role": "system", "content": LAW_SYSTEM_PROMPT},
                *[{"role": m.role, "content": m.content} for m in data.messages]
            ],
            temperature=0.7,
            max_tokens=1024,
        )
        reply = response.choices[0].message.content
        return {"reply": reply}
    except Exception as e:
        error_str = str(e).lower()
        if "quota" in error_str or "429" in error_str or "rate_limit" in error_str:
            raise HTTPException(status_code=429, detail="AI quota exceeded. Please wait a moment and try again.")
        raise HTTPException(status_code=500, detail=f"Law chat error: {str(e)}")


# ─── Constitution Chat (Samvidhan Mitra) ─────────────────────────────────────
CONSTITUTION_SYSTEM_PROMPT = """You are Samvidhan Mitra, an expert Constitutional Learning Assistant 
for the "Game of Law" educational platform. You teach students about the Indian Constitution.

Your knowledge covers:
- All Articles of the Indian Constitution (1-395+)
- All 12 Schedules of the Constitution
- Fundamental Rights (Part III, Articles 12-35)
- Directive Principles of State Policy (Part IV, Articles 36-51)
- Fundamental Duties (Article 51A)
- Constitutional Amendments (1st to 106th)
- Preamble and its significance
- Nagaland special provisions and state-specific constitutional matters
- Landmark Supreme Court cases on constitutional law

Your teaching style:
- Explain like a friendly professor to college students
- Always cite the exact **Article number** or **Schedule** when relevant
- Break down complex constitutional concepts into simple language
- Use examples from everyday life to explain abstract concepts
- When explaining rights, also explain the reasonable restrictions
- Use **bold** for Article numbers and key constitutional terms
- If asked about a specific article, explain its scope, exceptions, and relevant cases
- Keep answers educational and structured

Important: Base your answers on the constitutional documents provided in context.
Always end complex answers with: "📖 Source: Constitution of India" """

@app.post("/ai/constitution-chat")
async def constitution_chat(data: ChatRequest):
    """
    Samvidhan Mitra — Constitutional Learning Chatbot.
    Uses your existing PDFs (Fundamental Rights, Directive Principles,
    Constitution of India, Nagaland) as context for grounded answers.
    """
    try:
        latest_question = ""
        for msg in reversed(data.messages):
            if msg.role == "user":
                latest_question = msg.content
                break

        pdf_context = search_pdfs_for_context(latest_question)

        system_with_context = CONSTITUTION_SYSTEM_PROMPT
        if pdf_context:
            system_with_context += f"""

--- CONSTITUTIONAL DOCUMENTS CONTEXT ---
Use the following extracted text from our constitutional PDFs to answer accurately:

{pdf_context[:6000]}
--- END CONTEXT ---"""

        response = groq_client.chat.completions.create(
            model=GROQ_MODEL,
            messages=[
                {"role": "system", "content": system_with_context},
                *[{"role": m.role, "content": m.content} for m in data.messages]
            ],
            temperature=0.5,
            max_tokens=1024,
        )
        reply = response.choices[0].message.content
        return {"reply": reply}

    except Exception as e:
        error_str = str(e).lower()
        if "quota" in error_str or "429" in error_str or "rate_limit" in error_str:
            raise HTTPException(status_code=429, detail="AI quota exceeded. Please wait a moment and try again.")
        raise HTTPException(status_code=500, detail=f"Constitution chat error: {str(e)}")


@app.get("/ai/constitution-topics")
async def get_constitution_topics():
    return {
        "topics": [
            {"category": "Fundamental Rights", "questions": [
                "What are the 6 Fundamental Rights?",
                "Explain Article 21 - Right to Life",
                "What is Article 19 freedom of speech?",
                "What are reasonable restrictions on Fundamental Rights?"
            ]},
            {"category": "Directive Principles", "questions": [
                "What are Directive Principles of State Policy?",
                "Difference between Fundamental Rights and DPSP",
                "Which articles cover Directive Principles?",
                "Are Directive Principles enforceable in court?"
            ]},
            {"category": "Constitutional Basics", "questions": [
                "What does the Preamble say?",
                "How many articles does the Constitution have?",
                "What is a Constitutional Amendment?",
                "Explain the federal structure of India"
            ]},
            {"category": "Special Provisions", "questions": [
                "What are special provisions for Nagaland?",
                "What is Article 370?",
                "Explain Fundamental Duties under Article 51A"
            ]}
        ]
    }

# ─── Card Matching Game ───────────────────────────────────────────────────────

AGE_GROUP_PROMPTS = {
    "child": """Generate exactly 6 matching card pairs for a children's constitutional learning memory game.
Each pair must link a simple constitutional concept with its child-friendly explanation.
Focus on: Fundamental Rights names, Preamble keywords (justice, liberty, equality, fraternity), 
basic constitutional facts like 'India is a Republic', 'Parliament makes laws'.
Keep language very simple — for ages 8-12.""",

    "teen": """Generate exactly 6 matching card pairs for a teen constitutional learning memory game.
Each pair must link an Article/Amendment with its name or key provision.
Focus on: Article numbers vs their names (e.g. Article 14 → Right to Equality), 
constitutional amendments (42nd, 44th, 73rd, 86th), Parts of the Constitution, 
DPSP concepts, writs (Habeas Corpus, Mandamus, etc.).""",

    "adult": """Generate exactly 6 matching card pairs for an advanced constitutional learning memory game.
Each pair must link a landmark Supreme Court case with the doctrine/principle it established.
Focus on: Kesavananda Bharati → Basic Structure Doctrine, Maneka Gandhi → Expanded Article 21,
Minerva Mills → Balance FR & DPSP, Golak Nath → FR unamendable, Shankari Prasad → FR amendable,
SR Bommai → Conditions for President's Rule, Vishaka → Sexual harassment guidelines.""",
}

QUIZ_LEVEL_PROMPTS = {
    "beginner": """You are a constitutional law quiz master. Generate 5 beginner-level multiple choice questions about the Indian Constitution.
Focus on: basic articles (like Article 14, 19, 21, 32), Preamble, Fundamental Rights names, simple facts about Parliament structure.
Questions should be factual and straightforward with one clearly correct answer.""",

    "intermediate": """You are a constitutional law quiz master. Generate 5 intermediate-level multiple choice questions about the Indian Constitution.
Focus on: landmark constitutional amendments (42nd, 44th, 73rd, 86th), landmark Supreme Court cases (Kesavananda Bharati, Maneka Gandhi, Golaknath), DPSPs, emergency provisions, and inter-article relationships.
Questions should require some reasoning beyond simple recall.""",

    "pro": """You are a constitutional law quiz master. Generate 5 pro-level multiple choice questions about the Indian Constitution.
Focus on: constitutional doctrines (basic structure, harmonious construction, colourable legislation), nuanced interpretations, minority/conflicting SC judgments, Schedule provisions, comparative constitutional law, and tricky distinctions between similar articles or provisions.
Questions should be challenging even for law graduates.""",
}


@app.post("/ai/card-pairs")
async def get_card_pairs(request: Request):
    """
    Generate 6 AI card pairs for the Card Matching Game.
    Body: { "age_group": "child" | "teen" | "adult" }
    """
    body = await request.json()
    age_group = body.get("age_group", "teen")

    if age_group not in AGE_GROUP_PROMPTS:
        raise HTTPException(status_code=400, detail="Invalid age_group. Must be child, teen, or adult.")

    base_prompt = AGE_GROUP_PROMPTS[age_group]

    prompt = f"""{base_prompt}

Return ONLY a valid JSON array of exactly 6 objects. No markdown, no backticks, no explanation.
Each object must have exactly these fields:
{{
  "id": 1,
  "term": "short term or article or case name (max 5 words)",
  "definition": "its matching meaning or provision (max 10 words)"
}}"""

    raw = safe_groq_call(prompt)
    raw = re.sub(r"```json|```", "", raw.strip()).strip()

    try:
        pairs = json.loads(raw)
        if not isinstance(pairs, list) or len(pairs) == 0:
            raise ValueError("Invalid response shape")
    except (json.JSONDecodeError, ValueError):
        # Fallback pairs per age group
        fallbacks = {
            "child": [
                {"id": 1, "term": "Right to Education", "definition": "Every child must go to school"},
                {"id": 2, "term": "Right to Equality", "definition": "Everyone is treated the same"},
                {"id": 3, "term": "Freedom of Speech", "definition": "You can say what you think"},
                {"id": 4, "term": "India is a Republic", "definition": "People choose their leaders"},
                {"id": 5, "term": "The Preamble", "definition": "Opening statement of the Constitution"},
                {"id": 6, "term": "Fundamental Rights", "definition": "Basic rights all citizens have"},
            ],
            "teen": [
                {"id": 1, "term": "Article 14", "definition": "Right to Equality"},
                {"id": 2, "term": "Article 19", "definition": "Freedom of Speech and Expression"},
                {"id": 3, "term": "Article 21", "definition": "Right to Life and Personal Liberty"},
                {"id": 4, "term": "Article 32", "definition": "Right to Constitutional Remedies"},
                {"id": 5, "term": "42nd Amendment", "definition": "Added Socialist, Secular to Preamble"},
                {"id": 6, "term": "Habeas Corpus", "definition": "Writ against illegal detention"},
            ],
            "adult": [
                {"id": 1, "term": "Kesavananda Bharati Case", "definition": "Established Basic Structure Doctrine"},
                {"id": 2, "term": "Maneka Gandhi Case", "definition": "Expanded interpretation of Article 21"},
                {"id": 3, "term": "Minerva Mills Case", "definition": "Balanced Fundamental Rights and DPSP"},
                {"id": 4, "term": "SR Bommai Case", "definition": "Conditions for imposing President's Rule"},
                {"id": 5, "term": "Vishaka Case", "definition": "Guidelines against workplace harassment"},
                {"id": 6, "term": "Golak Nath Case", "definition": "Parliament cannot amend Fundamental Rights"},
            ],
        }
        pairs = fallbacks.get(age_group, fallbacks["teen"])

    return {"pairs": pairs, "age_group": age_group}



from app.rl_engine import get_next_difficulty, record_feedback, get_summary, get_state, Q_TABLE

@app.post("/ai/adaptive-quiz")
async def get_adaptive_quiz(request: Request):
    """
    Picks next difficulty via RL and returns a batch of questions.
    Body: { "accuracy": 0.0-1.0, "level": "beginner"|"intermediate"|"pro" }
    Q-table updates are handled separately via /ai/rl-feedback.
    """
    body     = await request.json()
    accuracy = body.get("accuracy", 0.5)

    rl_result = get_next_difficulty(accuracy)
    level     = rl_result["level"]

    db    = await get_database()
    count = await db.questions.count_documents({"level": level})

    if count >= 10:
        cached = await get_random_ai_questions(level, limit=10)
        if len(cached) == 10:
            return {"questions": cached, "level": level, "rl": rl_result}

    base_prompt = QUIZ_LEVEL_PROMPTS[level]
    prompt = f"""{base_prompt}

Return ONLY a valid JSON array with exactly 10 objects.
Each object must have:
{{
  "question": "string",
  "options": ["A text", "B text", "C text", "D text"],
  "correct": 0,
  "explanation": "one-sentence explanation"
}}
"""
    raw = safe_groq_call(prompt)
    try:
        questions = json.loads(raw)
    except Exception:
        questions = []

    await save_ai_questions(questions, level)
    return {"questions": questions, "level": level, "rl": rl_result}


@app.post("/ai/rl-feedback")
async def rl_feedback(request: Request):
    """
    Called after EVERY answer to keep Q-table updating continuously.
    Body: { "accuracy": 0.0-1.0, "answered_correctly": bool, "prev_action": "easy"|"medium"|"hard" }
    """
    body               = await request.json()
    accuracy           = body.get("accuracy", 0.5)
    answered_correctly = body.get("answered_correctly")
    prev_action        = body.get("prev_action")

    if prev_action is None or answered_correctly is None:
        return {"status": "skipped", "reason": "missing fields"}

    reward = record_feedback(accuracy, answered_correctly, prev_action)

    return {
        "status":   "updated",
        "state":    get_state(accuracy),
        "action":   prev_action,
        "reward":   reward,
        "q_table":  {k: dict(v) for k, v in Q_TABLE.items()},
    }


@app.get("/debug/rl")
async def rl_debug():
    """Live RL performance dashboard."""
    return get_summary()


@app.get("/debug/rl/logs")
async def rl_logs(last: int = 50):
    """Returns last N entries from the answer history log."""
    from app.rl_engine import STATS
    return {"history": STATS["accuracy_history"][-last:]}


@app.delete("/debug/rl/reset")
async def rl_reset():
    """Resets Q-table and stats to defaults."""
    import app.rl_engine as eng
    eng.Q_TABLE = {k: dict(v) for k, v in eng.DEFAULT_Q_TABLE.items()}
    eng.STATS = {
        "total_decisions": 0, "correct": 0, "wrong": 0,
        "explore_count": 0, "exploit_count": 0,
        "action_counts": {"easy": 0, "medium": 0, "hard": 0},
        "state_counts":  {"low": 0, "medium": 0, "high": 0},
        "accuracy_history": [], "q_table_snapshots": [],
    }
    eng.save_q_table()
    eng.save_stats()
    return {"status": "reset complete"}

@app.post("/ai/adaptive-question")
async def get_adaptive_question(request: Request):
    body       = await request.json()
    accuracy   = body.get("accuracy", 0.5)
    exclude    = body.get("exclude_ids", [])

    print(f"[adaptive-question] accuracy={accuracy}, exclude={exclude}")  # debug

    rl_result = get_next_difficulty(accuracy)
    level     = rl_result["level"]

    print(f"[adaptive-question] RL chose level={level}")  # debug

    db = await get_database()

    # Safe ObjectId conversion — skip anything that fails
    from bson import ObjectId
    exclude_oids = []
    for eid in exclude:
        try:
            exclude_oids.append(ObjectId(eid))
        except Exception:
            pass  # skip malformed IDs silently

    print(f"[adaptive-question] exclude_oids={exclude_oids}")  # debug

    try:
        pipeline = [
            {"$match": {"level": level, "_id": {"$nin": exclude_oids}}},
            {"$sample": {"size": 1}},
        ]
        cursor = db.questions.aggregate(pipeline)
        cached = await cursor.to_list(length=1)
        print(f"[adaptive-question] cached result count={len(cached)}")  # debug
    except Exception as e:
        print(f"[adaptive-question] DB error: {e}")
        cached = []

    if cached:
        q = cached[0]
        q["_id"] = str(q["_id"])
        return {"question": q, "level": level, "rl": rl_result}

    # Cache miss — generate via Groq
    print(f"[adaptive-question] Cache miss, generating for level={level}")
    try:
        base_prompt = QUIZ_LEVEL_PROMPTS[level]
        prompt = f"""{base_prompt}

Return ONLY a valid JSON object (not an array) with exactly these fields:
{{
  "question": "string",
  "options": ["A text", "B text", "C text", "D text"],
  "correct": 0,
  "explanation": "one-sentence explanation"
}}
No markdown, no backticks, no extra keys."""

        raw = safe_groq_call(prompt)
        print(f"[adaptive-question] Groq raw response: {raw[:200]}")  # debug

        clean = re.sub(r"```json|```", "", raw, flags=re.IGNORECASE | re.DOTALL).strip()
        try:
            question, _ = json.JSONDecoder().raw_decode(clean)
        except json.JSONDecodeError:
            brace_start = clean.find("{")
            brace_end = clean.rfind("}")
            if brace_start == -1 or brace_end == -1 or brace_end <= brace_start:
                raise
            question = json.loads(clean[brace_start:brace_end + 1])

        if not isinstance(question, dict):
            raise ValueError("AI response did not parse into a JSON object")

        await save_ai_questions([question], level)
        return {"question": question, "level": level, "rl": rl_result}

    except Exception as e:
        print(f"[adaptive-question] Generation error: {e}")
        raise HTTPException(status_code=500, detail=f"Question generation failed: {str(e)}")

# ─────────────────────────────────────────────────────────────────────────────
# ADD THIS ROUTE TO YOUR main.py
# Paste it after your existing /ai/quiz-questions route
# ─────────────────────────────────────────────────────────────────────────────


# ─── Scenario Prompts per Age Group ──────────────────────────────────────────

SCENARIO_AGE_PROMPTS = {
    "child": """You are a constitutional educator for children aged 8-12 in India.
Generate exactly 5 situation-based scenarios that teach constitutional values.
Focus on: Right to Equality (Article 14), Right to Education (Article 21A), 
Unity in Diversity, Fundamental Duties, treating everyone fairly regardless of 
religion, caste, or language. Use simple school/home/playground settings.""",

    "teen": """You are a constitutional educator for teenagers aged 13-17 in India.
Generate exactly 5 situation-based scenarios that teach constitutional principles.
Focus on: Freedom of Speech with reasonable restrictions (Article 19), Right to Life (Article 21),
Right against Exploitation (Articles 23-24), DPSP in everyday life, 
civic responsibilities, and social justice. Use school, social media, and community settings.""",

    "adult": """You are a constitutional educator for adults in India.
Generate exactly 5 situation-based scenarios that teach constitutional rights and duties.
Focus on: Anti-discrimination laws (Articles 14-17), Right to Constitutional Remedies (Article 32),
workplace rights, RTI Act, consumer rights, writ petitions, gender equality (Article 15),
and landmark Supreme Court judgments. Use workplace, legal, and civic settings.""",
}


@app.post("/ai/scenarios")
async def get_scenarios(request: Request):
    """
    Generate 5 AI constitutional scenarios for the Situation Game.
    Body: { "age_group": "child" | "teen" | "adult" }
    """
    body = await request.json()
    age_group = body.get("age_group", "teen")

    if age_group not in SCENARIO_AGE_PROMPTS:
        raise HTTPException(
            status_code=400,
            detail="Invalid age_group. Must be child, teen, or adult."
        )

    db = await get_database()
    count = await db.scenarios.count_documents({"age_group": age_group})

    # Cache-first logic: if we have a healthy pool of scenarios, use them
    if count >= 15:
        cached = await get_random_ai_scenarios(age_group, limit=5)
        if len(cached) == 5:
            return {"scenarios": cached, "age_group": age_group}

    base_prompt = SCENARIO_AGE_PROMPTS[age_group]

    prompt = f"""{base_prompt}

Return ONLY a valid JSON array of exactly 5 objects. No markdown, no backticks, no explanation.
Each object must have exactly these fields:
{{
  "id": "unique-kebab-case-id",
  "title": "Short catchy title (max 6 words)",
  "setting": "Location or context (max 10 words)",
  "character": "A relevant emoji",
  "description": "2-3 sentence background story about the situation",
  "situation": "The specific dilemma or question the player faces (1-2 sentences)",
  "options": [
    {{
      "text": "First choice text (1 sentence)",
      "consequence": "What happens if this choice is made (1-2 sentences)",
      "isCorrect": false,
      "explanation": "Why this choice relates to the Constitution (1-2 sentences)",
      "xpGain": 0
    }},
    {{
      "text": "Second choice text (1 sentence, the correct constitutional one)",
      "consequence": "Positive outcome of this choice (1-2 sentences)",
      "isCorrect": true,
      "explanation": "Exact Article or constitutional principle this upholds (1-2 sentences)",
      "xpGain": 15
    }}
  ],
  "constitutional_concept": "The key Article or constitutional principle being taught (1 sentence)"
}}

Rules:
- Each scenario must have exactly 2 options: one wrong, one correct
- The correct option must always reference a specific Article or constitutional principle
- Make scenarios feel realistic and relatable to Indian daily life
- constitutional_concept should mention the Article number (e.g. Article 21, Article 19)
- Return ONLY the JSON array, nothing else"""

    raw = safe_groq_call(prompt)
    raw = re.sub(r"```json|```", "", raw.strip()).strip()

    try:
        scenarios = json.loads(raw)
        if not isinstance(scenarios, list) or len(scenarios) == 0:
            raise ValueError("Invalid response shape")
    except (json.JSONDecodeError, ValueError):
        # Fallback scenarios per age group
        fallbacks = {
            "child": [
                {
                    "id": "school-discrimination",
                    "title": "The New Student",
                    "setting": "Your school playground",
                    "character": "🧒",
                    "description": "A new student, Priya, joins your class. She speaks a different language and follows a different religion. Some students say she can't play with them.",
                    "situation": "You see Priya sitting alone during lunch break. What do you do?",
                    "options": [
                        {
                            "text": "Ignore her like everyone else",
                            "consequence": "Priya feels sad and excluded from the group.",
                            "isCorrect": False,
                            "explanation": "The Constitution says everyone deserves equal treatment regardless of religion or language.",
                            "xpGain": 0
                        },
                        {
                            "text": "Go sit with her and be her friend",
                            "consequence": "Priya smiles and you both learn about each other's cultures.",
                            "isCorrect": True,
                            "explanation": "You showed Unity in Diversity — a core value of the Indian Constitution.",
                            "xpGain": 15
                        }
                    ],
                    "constitutional_concept": "Article 14 guarantees the right to equality to every person regardless of religion, caste, or language."
                },
                {
                    "id": "school-library-access",
                    "title": "Library for Everyone",
                    "setting": "Your school library",
                    "character": "📚",
                    "description": "The school librarian tells you that only students from certain sections can borrow books from the new shelf.",
                    "situation": "Your friend from another section is not allowed to access the new books. What do you do?",
                    "options": [
                        {
                            "text": "Say nothing and enjoy the books yourself",
                            "consequence": "The unfair rule continues and many students miss out.",
                            "isCorrect": False,
                            "explanation": "Staying silent about unfair rules goes against the constitutional value of equality.",
                            "xpGain": 0
                        },
                        {
                            "text": "Speak to the teacher about the unfair rule",
                            "consequence": "The teacher reviews the rule and opens the library to all students equally.",
                            "isCorrect": True,
                            "explanation": "Article 14 guarantees equal treatment to all. Speaking up against discrimination upholds this right.",
                            "xpGain": 15
                        }
                    ],
                    "constitutional_concept": "Article 14 guarantees every person the right to equality before law and equal protection of laws."
                },
                {
                    "id": "child-labour",
                    "title": "The Working Child",
                    "setting": "A local tea stall near school",
                    "character": "☕",
                    "description": "You notice a young boy, about your age, working at a tea stall near your school instead of going to school.",
                    "situation": "You realize this child should be in school. What is the right thing to do?",
                    "options": [
                        {
                            "text": "It's not your business, just buy your tea",
                            "consequence": "The child continues to miss his education and his rights are violated.",
                            "isCorrect": False,
                            "explanation": "Ignoring child labour allows a violation of constitutional rights to continue.",
                            "xpGain": 0
                        },
                        {
                            "text": "Tell a trusted adult like a teacher or parent to report it",
                            "consequence": "Authorities are informed and the child gets support to go to school.",
                            "isCorrect": True,
                            "explanation": "Article 21A guarantees free and compulsory education to all children aged 6-14. Child labour violates this right.",
                            "xpGain": 15
                        }
                    ],
                    "constitutional_concept": "Article 21A guarantees free and compulsory education to every child between 6 and 14 years of age."
                },
                {
                    "id": "temple-access",
                    "title": "The Closed Gate",
                    "setting": "A public temple in your town",
                    "character": "🛕",
                    "description": "Your friend from a lower caste is stopped from entering a public temple by some people at the gate.",
                    "situation": "Your friend looks hurt and confused. How do you respond?",
                    "options": [
                        {
                            "text": "Walk in alone without your friend",
                            "consequence": "Your friend is left outside feeling discriminated against.",
                            "isCorrect": False,
                            "explanation": "Accepting caste-based discrimination goes against fundamental constitutional values.",
                            "xpGain": 0
                        },
                        {
                            "text": "Stand with your friend and explain that this discrimination is unconstitutional",
                            "consequence": "You support your friend and raise awareness about their legal rights.",
                            "isCorrect": True,
                            "explanation": "Article 17 abolishes untouchability and Article 15 prohibits discrimination based on caste in public places.",
                            "xpGain": 15
                        }
                    ],
                    "constitutional_concept": "Article 17 abolishes untouchability and Article 15 prohibits discrimination on grounds of caste in public places."
                },
                {
                    "id": "vote-pressure",
                    "title": "The Election Day",
                    "setting": "Your neighbourhood during local elections",
                    "character": "🗳️",
                    "description": "It is election day. You overhear adults in your neighbourhood saying everyone must vote for a particular candidate or face consequences.",
                    "situation": "Your parent seems worried about voting freely. What should you tell them?",
                    "options": [
                        {
                            "text": "Tell them to just vote for who others say to avoid trouble",
                            "consequence": "Your parent's free vote is suppressed by peer pressure and threats.",
                            "isCorrect": False,
                            "explanation": "Voting under pressure is a violation of the secret ballot principle that protects free choice.",
                            "xpGain": 0
                        },
                        {
                            "text": "Tell them the vote is secret and they can vote freely for who they believe in",
                            "consequence": "Your parent feels confident and votes independently according to their conscience.",
                            "isCorrect": True,
                            "explanation": "The right to vote freely without coercion is protected. Article 326 grants universal adult suffrage and the ballot is secret.",
                            "xpGain": 15
                        }
                    ],
                    "constitutional_concept": "Article 326 grants universal adult suffrage and every citizen has the right to vote freely by secret ballot."
                }
            ],
            "teen": [
                {
                    "id": "free-speech-limits",
                    "title": "The School Newspaper Dilemma",
                    "setting": "Your school editorial office",
                    "character": "📰",
                    "description": "You're the editor of your school newspaper. A student wants to publish an article criticizing the administration, but some content includes personal attacks on teachers.",
                    "situation": "The principal warns you not to publish. The article has valid concerns but also harmful personal attacks. What do you do?",
                    "options": [
                        {
                            "text": "Publish the article exactly as written to support free speech",
                            "consequence": "The article causes disruption and students use it to disrespect teachers.",
                            "isCorrect": False,
                            "explanation": "While free speech is important, it comes with reasonable restrictions to prevent harm under Article 19(2).",
                            "xpGain": 0
                        },
                        {
                            "text": "Edit out personal attacks but publish the valid concerns",
                            "consequence": "The article sparks constructive debate and leads to positive changes in school.",
                            "isCorrect": True,
                            "explanation": "Article 19(1)(a) protects free speech, but Article 19(2) allows reasonable restrictions to maintain public order and protect dignity.",
                            "xpGain": 15
                        }
                    ],
                    "constitutional_concept": "Article 19(1)(a) guarantees freedom of speech but Article 19(2) allows reasonable restrictions on it."
                },
                {
                    "id": "online-hate-speech",
                    "title": "The Viral Post",
                    "setting": "Social media, your phone",
                    "character": "📱",
                    "description": "A post targeting students from a particular religion is going viral in your class group. Friends are sharing it and laughing.",
                    "situation": "You feel the post is wrong and hurtful. What do you do?",
                    "options": [
                        {
                            "text": "Share it anyway since everyone else is doing it",
                            "consequence": "The hateful content spreads further, hurting students and damaging communal harmony.",
                            "isCorrect": False,
                            "explanation": "Spreading hate speech violates constitutional values of fraternity and equality regardless of what others do.",
                            "xpGain": 0
                        },
                        {
                            "text": "Refuse to share it and report the post to a teacher or the platform",
                            "consequence": "The post is removed and your action encourages others to stand against hate online.",
                            "isCorrect": True,
                            "explanation": "The Preamble commits India to fraternity and dignity. Article 19 does not protect hate speech that promotes enmity between communities.",
                            "xpGain": 15
                        }
                    ],
                    "constitutional_concept": "The Preamble guarantees dignity and fraternity. Hate speech targeting religious communities is not protected under Article 19."
                },
                {
                    "id": "bonded-labour-teens",
                    "title": "The Factory Offer",
                    "setting": "A local factory near your school",
                    "character": "🏭",
                    "description": "A factory owner offers your friend's family money in advance and says your friend must work in the factory to repay the debt, missing school.",
                    "situation": "Your friend feels trapped and doesn't know this might be illegal. What do you tell them?",
                    "options": [
                        {
                            "text": "Tell them it's a family matter and not to complain",
                            "consequence": "Your friend is trapped in bonded labour and misses years of education.",
                            "isCorrect": False,
                            "explanation": "Staying silent allows a serious violation of constitutional rights to continue.",
                            "xpGain": 0
                        },
                        {
                            "text": "Explain that forced bonded labour is unconstitutional and help them contact a teacher or helpline",
                            "consequence": "Your friend gets legal support and is freed from the exploitative arrangement.",
                            "isCorrect": True,
                            "explanation": "Article 23 prohibits traffic in human beings and forced labour. Bonded labour is unconstitutional and a criminal offence.",
                            "xpGain": 15
                        }
                    ],
                    "constitutional_concept": "Article 23 prohibits forced labour and traffic in human beings. Bonded labour is unconstitutional and illegal in India."
                },
                {
                    "id": "rti-school",
                    "title": "The Missing Funds",
                    "setting": "Your school, student council meeting",
                    "character": "🏫",
                    "description": "Your school received government funds for a new computer lab but the lab hasn't been built. Teachers brush off questions about where the money went.",
                    "situation": "You and your classmates want to know what happened to the funds. What is the right step?",
                    "options": [
                        {
                            "text": "Assume the teachers know best and drop the matter",
                            "consequence": "The school funds remain unaccounted for and students lose their computer lab.",
                            "isCorrect": False,
                            "explanation": "Citizens have a constitutional right to seek information from the government and should use it.",
                            "xpGain": 0
                        },
                        {
                            "text": "Ask parents to file an RTI application to the school authority asking about the funds",
                            "consequence": "The RTI application forces the school authority to account for the funds transparently.",
                            "isCorrect": True,
                            "explanation": "Article 19(1)(a) includes the right to information. The RTI Act 2005 gives citizens the right to seek information from public authorities.",
                            "xpGain": 15
                        }
                    ],
                    "constitutional_concept": "The Right to Information Act 2005 flows from Article 19(1)(a) and gives citizens the right to access government information."
                },
                {
                    "id": "gender-sports",
                    "title": "Girls Can't Play",
                    "setting": "Your school sports ground",
                    "character": "⚽",
                    "description": "The school is forming a football team but the coach says girls cannot join because 'football is for boys only'.",
                    "situation": "Your talented female classmate is denied a chance to try out. What should be done?",
                    "options": [
                        {
                            "text": "Accept it since it's just a school tradition",
                            "consequence": "Talented girls continue to be excluded from sports opportunities.",
                            "isCorrect": False,
                            "explanation": "Accepting gender-based discrimination normalises unconstitutional behaviour even in small settings.",
                            "xpGain": 0
                        },
                        {
                            "text": "Raise the issue with the principal citing equal opportunity for all students",
                            "consequence": "The principal reviews the policy and opens the tryouts to students of all genders.",
                            "isCorrect": True,
                            "explanation": "Article 15 prohibits discrimination on the grounds of sex. Equal opportunity in public institutions is a constitutional guarantee.",
                            "xpGain": 15
                        }
                    ],
                    "constitutional_concept": "Article 15 prohibits discrimination on grounds of sex. Article 16 guarantees equality of opportunity in public employment and institutions."
                }
            ],
            "adult": [
                {
                    "id": "workplace-discrimination",
                    "title": "The Job Interview",
                    "setting": "A corporate office",
                    "character": "💼",
                    "description": "During an interview for your dream job, the interviewer asks about your plans to have children and your marital status, saying they prefer candidates without 'family distractions'.",
                    "situation": "You need the job but these questions feel wrong. How do you respond?",
                    "options": [
                        {
                            "text": "Answer all personal questions to improve your chances of getting hired",
                            "consequence": "You may get the job but the company continues discriminatory practices against other candidates.",
                            "isCorrect": False,
                            "explanation": "Answering discriminatory questions validates practices that violate Article 15 and workplace equality laws.",
                            "xpGain": 0
                        },
                        {
                            "text": "Politely explain that these questions are irrelevant to your professional qualifications",
                            "consequence": "You assert your rights professionally and steer the conversation back to your skills.",
                            "isCorrect": True,
                            "explanation": "Article 15 prohibits gender discrimination. The POSH Act and Equal Remuneration Act protect against discriminatory hiring practices.",
                            "xpGain": 15
                        }
                    ],
                    "constitutional_concept": "Article 15 prohibits discrimination on grounds of sex. Workplace gender discrimination also violates the POSH Act and Equal Remuneration Act."
                },
                {
                    "id": "rti-government",
                    "title": "The Delayed Project",
                    "setting": "Your municipality office",
                    "character": "🏛️",
                    "description": "A road in your neighbourhood has been under construction for 2 years with no progress. The municipality keeps saying 'funds are being processed' without any transparency.",
                    "situation": "Residents are frustrated. What is the most effective constitutional tool available to you?",
                    "options": [
                        {
                            "text": "Keep waiting and hope the government acts eventually",
                            "consequence": "The project remains stalled indefinitely with no accountability.",
                            "isCorrect": False,
                            "explanation": "Passive acceptance allows public funds to be misused without any accountability mechanism.",
                            "xpGain": 0
                        },
                        {
                            "text": "File an RTI application requesting details about project funds and timelines",
                            "consequence": "The municipality is compelled to provide information and the project gets reviewed by higher authorities.",
                            "isCorrect": True,
                            "explanation": "The RTI Act 2005 under Article 19(1)(a) gives every citizen the right to seek information from public authorities within 30 days.",
                            "xpGain": 15
                        }
                    ],
                    "constitutional_concept": "The RTI Act 2005 flows from Article 19(1)(a) and empowers citizens to demand transparency and accountability from the government."
                },
                {
                    "id": "police-arrest",
                    "title": "The Midnight Arrest",
                    "setting": "Your home, late at night",
                    "character": "👮",
                    "description": "Police officers arrive at midnight and want to arrest your neighbour without showing any warrant or explaining the reason for arrest.",
                    "situation": "Your neighbour is scared and doesn't know their rights. What do you advise?",
                    "options": [
                        {
                            "text": "Tell them to go quietly to avoid making things worse",
                            "consequence": "Your neighbour is detained without knowing the charges, potentially held illegally.",
                            "isCorrect": False,
                            "explanation": "Surrendering rights without question allows arbitrary arrest and illegal detention.",
                            "xpGain": 0
                        },
                        {
                            "text": "Advise them to ask for the arrest warrant, know the reason for arrest, and contact a lawyer immediately",
                            "consequence": "Your neighbour asserts their constitutional rights and the police follow due procedure.",
                            "isCorrect": True,
                            "explanation": "Article 22 protects against arbitrary arrest. Every arrested person has the right to know the reason, consult a lawyer, and be produced before a magistrate within 24 hours.",
                            "xpGain": 15
                        }
                    ],
                    "constitutional_concept": "Article 22 protects against arbitrary arrest and gives every arrested person the right to be informed of charges, consult a lawyer, and appear before a magistrate within 24 hours."
                },
                {
                    "id": "consumer-rights",
                    "title": "The Defective Product",
                    "setting": "An electronics shop",
                    "character": "📺",
                    "description": "You bought a television that stopped working within a week. The shop owner refuses to replace or repair it, saying 'no return policy after purchase'.",
                    "situation": "You paid a large amount for a defective product. What is your strongest course of action?",
                    "options": [
                        {
                            "text": "Accept the loss since the shop has a no-return policy",
                            "consequence": "You lose your money and the shop continues unfair trade practices.",
                            "isCorrect": False,
                            "explanation": "A shop's internal policy cannot override your statutory consumer rights under law.",
                            "xpGain": 0
                        },
                        {
                            "text": "File a complaint in the Consumer Disputes Redressal Forum",
                            "consequence": "The Forum rules in your favour and orders the shop to replace the product or refund you.",
                            "isCorrect": True,
                            "explanation": "The Consumer Protection Act 2019 gives every consumer the right to redress against defective goods. The right to seek justice flows from Article 32 and the right to equality.",
                            "xpGain": 15
                        }
                    ],
                    "constitutional_concept": "The Consumer Protection Act 2019 gives citizens the right to redress for defective goods. The right to approach courts for justice is protected under Article 32."
                },
                {
                    "id": "pil-environment",
                    "title": "The Polluted River",
                    "setting": "A river in your town",
                    "character": "🏭",
                    "description": "A factory is illegally dumping waste into the river that your community depends on for drinking water. Local authorities are unresponsive despite multiple complaints.",
                    "situation": "The pollution is making people sick but official channels have failed. What can be done?",
                    "options": [
                        {
                            "text": "Give up since the authorities aren't listening",
                            "consequence": "Pollution continues, health deteriorates, and the factory faces no accountability.",
                            "isCorrect": False,
                            "explanation": "Giving up allows environmental rights violations to continue harming the entire community.",
                            "xpGain": 0
                        },
                        {
                            "text": "File a Public Interest Litigation (PIL) in the High Court or Supreme Court",
                            "consequence": "The court takes cognisance, orders an investigation, and directs the factory to stop polluting.",
                            "isCorrect": True,
                            "explanation": "Article 21 includes the right to a clean environment. Any citizen can file a PIL under Articles 32 or 226 when fundamental rights are violated by the state or industry.",
                            "xpGain": 15
                        }
                    ],
                    "constitutional_concept": "Article 21 includes the right to a clean environment. PIL under Article 32 or 226 allows any citizen to approach the Supreme Court or High Court to enforce fundamental rights."
                }
            ]
        }
        scenarios = fallbacks.get(age_group, fallbacks["teen"])

    # Save to database to build up the pool
    await save_ai_scenarios(scenarios, age_group)

    return {"scenarios": scenarios, "age_group": age_group}