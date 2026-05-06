# app/admin.py
# ─────────────────────────────────────────────────────────────────────────────
# Admin router — mounts at /admin/*
# Public router — mounts at /modules/* (no auth)
#
# Wire up in main.py:
#
#   from app.admin import admin_router, public_router
#   app.include_router(admin_router)
#   app.include_router(public_router)
#
# MongoDB collections used:
#   users           — existing, read-only from admin side
#   quiz_questions  — new, managed by admin
#   modules         — new, managed by admin
#   admin_users     — new, stores admin accounts
# ─────────────────────────────────────────────────────────────────────────────

from datetime import datetime, timedelta
from typing import List, Optional, Dict, Any

from bson import ObjectId
from pydantic import BaseModel, EmailStr

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer

from app.db import get_database
from app.auth import create_access_token, verify_password
import bcrypt

def get_password_hash(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

# ─── Routers ──────────────────────────────────────────────────────────────────
admin_router  = APIRouter(prefix="/admin",   tags=["Admin"])
public_router = APIRouter(prefix="/modules", tags=["Modules"])  # no auth needed

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/admin/login")


# ═══════════════════════════════════════════════════════════════════════════════
# ── Schemas ───────────────────────────────────────────────────────────────────
# ═══════════════════════════════════════════════════════════════════════════════

class AdminLoginRequest(BaseModel):
    email: EmailStr
    password: str

class AdminLoginResponse(BaseModel):
    token: str
    name: str
    email: str

class QuizQuestionCreate(BaseModel):
    question: str
    options: List[str]
    correct: int
    category: str

class QuizQuestionUpdate(BaseModel):
    question: Optional[str] = None
    options: Optional[List[str]] = None
    correct: Optional[int] = None
    category: Optional[str] = None

class QuizQuestionOut(BaseModel):
    id: str
    question: str
    options: List[str]
    correct: int
    category: str
    created_at: datetime

class ModuleCreate(BaseModel):
    title: str
    description: Optional[str] = ""
    order: int = 1
    content: Optional[str] = ""

class ModuleUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    order: Optional[int] = None
    content: Optional[str] = None

class ModuleOut(BaseModel):
    id: str
    title: str
    description: str
    order: int
    content: str
    created_at: datetime


# ═══════════════════════════════════════════════════════════════════════════════
# ── Helpers ───────────────────────────────────────────────────────────────────
# ═══════════════════════════════════════════════════════════════════════════════

def object_id_str(doc: dict, key: str = "_id") -> str:
    return str(doc.get(key, ""))


async def get_current_admin(token: str = Depends(oauth2_scheme), db=Depends(get_database)):
    from jose import jwt, JWTError
    from app.config import settings
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        email: str = payload.get("sub")
        role: str  = payload.get("role")
        if not email or role != "admin":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired admin token")

    admin = await db.admin_users.find_one({"email": email})
    if not admin or admin.get("role") != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin account not found")
    return admin


# ═══════════════════════════════════════════════════════════════════════════════
# ── Seed ──────────────────────────────────────────────────────────────────────
# ═══════════════════════════════════════════════════════════════════════════════

@admin_router.post("/seed", include_in_schema=False)
async def seed_admin(db=Depends(get_database)):
    existing = await db.admin_users.find_one({"email": "admin@gameoflaw.in"})
    if existing:
        return {"message": "Admin already exists. Use /admin/login to sign in."}
    await db.admin_users.insert_one({
        "email":           "admin@gameoflaw.in",
        "name":            "Super Admin",
        "hashed_password": get_password_hash("Admin@1234"),
        "role":            "admin",
        "created_at":      datetime.utcnow(),
    })
    return {"message": "Admin created successfully.", "email": "admin@gameoflaw.in", "password": "Admin@1234",
            "warning": "Change this password and remove this endpoint before going to production."}


# ═══════════════════════════════════════════════════════════════════════════════
# ── Auth ──────────────────────────────────────────────────────────────────────
# ═══════════════════════════════════════════════════════════════════════════════

@admin_router.post("/login", response_model=AdminLoginResponse)
async def admin_login(body: AdminLoginRequest, db=Depends(get_database)):
    admin = await db.admin_users.find_one({"email": body.email})
    if not admin or not verify_password(body.password, admin["hashed_password"]):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid admin credentials")
    if admin.get("role") != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This account does not have admin privileges")
    token = create_access_token({"sub": admin["email"], "role": "admin"})
    return AdminLoginResponse(token=token, name=admin.get("name", "Admin"), email=admin["email"])


# ═══════════════════════════════════════════════════════════════════════════════
# ── Quiz Questions CRUD ───────────────────────────────────────────────────────
# ═══════════════════════════════════════════════════════════════════════════════

@admin_router.get("/questions", response_model=List[QuizQuestionOut])
async def list_questions(admin=Depends(get_current_admin), db=Depends(get_database)):
    cursor = db.quiz_questions.find().sort("created_at", -1)
    docs = await cursor.to_list(length=1000)
    return [QuizQuestionOut(id=object_id_str(d), question=d["question"], options=d["options"],
            correct=d["correct"], category=d.get("category", "General"),
            created_at=d.get("created_at", datetime.utcnow())) for d in docs]


@admin_router.post("/questions", response_model=QuizQuestionOut, status_code=201)
async def create_question(body: QuizQuestionCreate, admin=Depends(get_current_admin), db=Depends(get_database)):
    if len(body.options) != 4:
        raise HTTPException(status_code=400, detail="Exactly 4 options required.")
    if body.correct not in range(4):
        raise HTTPException(status_code=400, detail="'correct' must be 0, 1, 2, or 3.")
    doc = {"question": body.question, "options": body.options, "correct": body.correct,
           "category": body.category, "created_at": datetime.utcnow(), "created_by": admin["email"]}
    result = await db.quiz_questions.insert_one(doc)
    return QuizQuestionOut(id=str(result.inserted_id), question=doc["question"], options=doc["options"],
                           correct=doc["correct"], category=doc["category"], created_at=doc["created_at"])


@admin_router.put("/questions/{question_id}", response_model=QuizQuestionOut)
async def update_question(question_id: str, body: QuizQuestionUpdate, admin=Depends(get_current_admin), db=Depends(get_database)):
    try:
        oid = ObjectId(question_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid question ID.")
    existing = await db.quiz_questions.find_one({"_id": oid})
    if not existing:
        raise HTTPException(status_code=404, detail="Question not found.")
    updates = {k: v for k, v in body.dict().items() if v is not None}
    updates["updated_at"] = datetime.utcnow()
    updates["updated_by"] = admin["email"]
    await db.quiz_questions.update_one({"_id": oid}, {"$set": updates})
    updated = await db.quiz_questions.find_one({"_id": oid})
    return QuizQuestionOut(id=question_id, question=updated["question"], options=updated["options"],
                           correct=updated["correct"], category=updated.get("category", "General"),
                           created_at=updated.get("created_at", datetime.utcnow()))


@admin_router.delete("/questions/{question_id}", status_code=204)
async def delete_question(question_id: str, admin=Depends(get_current_admin), db=Depends(get_database)):
    try:
        oid = ObjectId(question_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid question ID.")
    result = await db.quiz_questions.delete_one({"_id": oid})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Question not found.")


# ═══════════════════════════════════════════════════════════════════════════════
# ── Modules CRUD (admin) ──────────────────────────────────────────────────────
# ═══════════════════════════════════════════════════════════════════════════════

@admin_router.get("/modules", response_model=List[ModuleOut])
async def list_modules(admin=Depends(get_current_admin), db=Depends(get_database)):
    cursor = db.modules.find().sort("order", 1)
    docs = await cursor.to_list(length=500)
    return [ModuleOut(id=object_id_str(d), title=d["title"], description=d.get("description", ""),
            order=d.get("order", 1), content=d.get("content", ""),
            created_at=d.get("created_at", datetime.utcnow())) for d in docs]


@admin_router.post("/modules", response_model=ModuleOut, status_code=201)
async def create_module(body: ModuleCreate, admin=Depends(get_current_admin), db=Depends(get_database)):
    doc = {"title": body.title, "description": body.description or "", "order": body.order,
           "content": body.content or "", "created_at": datetime.utcnow(), "created_by": admin["email"]}
    result = await db.modules.insert_one(doc)
    return ModuleOut(id=str(result.inserted_id), title=doc["title"], description=doc["description"],
                     order=doc["order"], content=doc["content"], created_at=doc["created_at"])


@admin_router.put("/modules/{module_id}", response_model=ModuleOut)
async def update_module(module_id: str, body: ModuleUpdate, admin=Depends(get_current_admin), db=Depends(get_database)):
    try:
        oid = ObjectId(module_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid module ID.")
    existing = await db.modules.find_one({"_id": oid})
    if not existing:
        raise HTTPException(status_code=404, detail="Module not found.")
    updates = {k: v for k, v in body.dict().items() if v is not None}
    updates["updated_at"] = datetime.utcnow()
    updates["updated_by"] = admin["email"]
    await db.modules.update_one({"_id": oid}, {"$set": updates})
    updated = await db.modules.find_one({"_id": oid})
    return ModuleOut(id=module_id, title=updated["title"], description=updated.get("description", ""),
                     order=updated.get("order", 1), content=updated.get("content", ""),
                     created_at=updated.get("created_at", datetime.utcnow()))


@admin_router.delete("/modules/{module_id}", status_code=204)
async def delete_module(module_id: str, admin=Depends(get_current_admin), db=Depends(get_database)):
    try:
        oid = ObjectId(module_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid module ID.")
    result = await db.modules.delete_one({"_id": oid})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Module not found.")


# ═══════════════════════════════════════════════════════════════════════════════
# ── User Stats (read-only) ────────────────────────────────────────────────────
# ═══════════════════════════════════════════════════════════════════════════════

@admin_router.get("/users")
async def list_users(admin=Depends(get_current_admin), db=Depends(get_database)):
    cursor = db.users.find({}, {"hashed_password": 0}).sort("xp", -1)
    docs = await cursor.to_list(length=2000)

    user_ids = [str(d["_id"]) for d in docs]
    activity_cursor = db.user_activity.find({"user_id": {"$in": user_ids}})
    activity_docs = await activity_cursor.to_list(length=2000)
    activity_map: Dict[str, Any] = {a["user_id"]: a for a in activity_docs}

    result = []
    for d in docs:
        uid = str(d["_id"])
        activity = activity_map.get(uid, {})
        streak = 0
        seen_dates = set()
        for act in activity.get("activities", []):
            ts = act.get("timestamp")
            if isinstance(ts, datetime):
                seen_dates.add(ts.date())
        check = datetime.utcnow().date()
        while check in seen_dates:
            streak += 1
            check -= timedelta(days=1)

        result.append({
            "id":           uid,
            "name":         d.get("username", ""),
            "email":        d.get("email", ""),
            "level":        d.get("level", 1),
            "total_xp":     d.get("xp", 0),
            "streak_count": streak,
            "age_group":    d.get("ageGroup", ""),
            "created_at":   d.get("created_at", None),
        })
    return result


# ═══════════════════════════════════════════════════════════════════════════════
# ── Public Endpoints — no auth required ───────────────────────────────────────
# ═══════════════════════════════════════════════════════════════════════════════

@public_router.get("/public")
async def get_public_modules(db=Depends(get_database)):
    """
    Called by Modules.jsx to show admin-added modules to all users.
    No token required — public read endpoint.
    """
    cursor = db.modules.find().sort("order", 1)
    docs = await cursor.to_list(length=500)
    return [
        {
            "id":          str(d["_id"]),
            "title":       d["title"],
            "description": d.get("description", ""),
            "order":       d.get("order", 1),
            "content":     d.get("content", ""),
            "created_at":  d.get("created_at", None),
        }
        for d in docs
    ]