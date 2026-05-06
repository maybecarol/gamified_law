import { useState } from "react";

const API_BASE = process.env.REACT_APP_API_URL;

const LEVELS = [
  {
    key: "beginner",
    label: "Beginner",
    emoji: "🌱",
    desc: "Basic definitions & articles",
    color: "#16a34a",
    bg: "#f0fdf4",
    border: "#86efac",
  },
  {
    key: "intermediate",
    label: "Intermediate",
    emoji: "⚡",
    desc: "Amendments, cases & provisions",
    color: "#d97706",
    bg: "#fffbeb",
    border: "#fcd34d",
  },
  {
    key: "pro",
    label: "Pro",
    emoji: "🔥",
    desc: "Doctrine, jurisprudence & nuance",
    color: "#dc2626",
    bg: "#fff5f5",
    border: "#fca5a5",
  },
];

const FALLBACK = {
  beginner: [
    { question: "Which article guarantees the Right to Equality?", options: ["Article 12", "Article 14", "Article 19", "Article 21"], correct: 1, explanation: "Article 14 guarantees equality before law and equal protection of laws." },
    { question: "What does the Preamble describe India as?", options: ["Federal Republic", "Sovereign Socialist Secular Democratic Republic", "Democratic Monarchy", "Union of States"], correct: 1, explanation: "The Preamble (amended by 42nd Amendment) describes India as a Sovereign Socialist Secular Democratic Republic." },
    { question: "Which article protects the Right to Life?", options: ["Article 19", "Article 21", "Article 32", "Article 14"], correct: 1, explanation: "Article 21 states no person shall be deprived of life or personal liberty except by procedure established by law." },
    { question: "How many Fundamental Rights are there?", options: ["5", "6", "7", "8"], correct: 1, explanation: "There are 6 Fundamental Rights under Part III of the Constitution (Articles 12-35)." },
    { question: "Which article is called the 'Heart and Soul' of the Constitution?", options: ["Article 14", "Article 19", "Article 21", "Article 32"], correct: 3, explanation: "Dr. B.R. Ambedkar called Article 32 (Right to Constitutional Remedies) the heart and soul of the Constitution." },
  ],
  intermediate: [
    { question: "The 42nd Amendment added which words to the Preamble?", options: ["Sovereign, Democratic", "Socialist, Secular", "Federal, Republic", "Unity, Integrity"], correct: 1, explanation: "The 42nd Amendment (1976) added 'Socialist' and 'Secular' to the Preamble." },
    { question: "Kesavananda Bharati case established which doctrine?", options: ["Doctrine of Severability", "Basic Structure Doctrine", "Doctrine of Eclipse", "Colourable Legislation"], correct: 1, explanation: "The 1973 Kesavananda Bharati judgment established that Parliament cannot amend the basic structure of the Constitution." },
    { question: "Which writ is used against illegal detention?", options: ["Mandamus", "Certiorari", "Habeas Corpus", "Quo Warranto"], correct: 2, explanation: "Habeas Corpus is a writ to produce a detained person before the court." },
    { question: "The 73rd Amendment relates to which institution?", options: ["Parliament", "State Legislature", "Panchayati Raj", "Judiciary"], correct: 2, explanation: "The 73rd Amendment (1992) gave constitutional status to Panchayati Raj institutions under Part IX." },
    { question: "DPSPs are contained in which Part of the Constitution?", options: ["Part II", "Part III", "Part IV", "Part V"], correct: 2, explanation: "Directive Principles of State Policy are in Part IV (Articles 36-51)." },
  ],
  pro: [
    { question: "Which case held that Fundamental Rights cannot be amended by Parliament?", options: ["Kesavananda Bharati", "Golak Nath", "Maneka Gandhi", "Minerva Mills"], correct: 1, explanation: "Golak Nath v. State of Punjab (1967) held that Fundamental Rights are beyond Parliament's amending power." },
    { question: "Maneka Gandhi case expanded which article's scope?", options: ["Article 14", "Article 19", "Article 21", "Article 32"], correct: 2, explanation: "Maneka Gandhi (1978) linked Article 21 with Articles 14 and 19, requiring procedure to be fair, just, and reasonable." },
    { question: "Which doctrine prevents colourable legislation?", options: ["Pith and Substance", "Harmonious Construction", "Colourable Legislation", "Occupied Field"], correct: 2, explanation: "The Doctrine of Colourable Legislation prevents legislatures from doing indirectly what they cannot do directly." },
    { question: "SR Bommai case is significant for which provision?", options: ["Article 356", "Article 370", "Article 352", "Article 360"], correct: 0, explanation: "SR Bommai v. Union of India (1994) laid down conditions for imposing President's Rule under Article 356." },
    { question: "Basic Structure Doctrine was definitively established in which case?", options: ["Shankari Prasad", "Sajjan Singh", "Golak Nath", "Kesavananda Bharati"], correct: 3, explanation: "The Basic Structure Doctrine was established in Kesavananda Bharati v. State of Kerala (1973) by a 13-judge bench." },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// API CALL — now goes through main.py at POST /ai/quiz-questions
// ─────────────────────────────────────────────────────────────────────────────
async function fetchQuestions(levelKey) {
  const response = await fetch(`${API_BASE}/ai/quiz-questions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ level: levelKey }),
  });
  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Backend error ${response.status}: ${err}`);
  }
  const data = await response.json();
  if (!Array.isArray(data.questions) || data.questions.length === 0) {
    throw new Error("Invalid response from backend");
  }
  return data.questions;
}

// ─────────────────────────────────────────────────────────────────────────────
// SUB-COMPONENTS
// ─────────────────────────────────────────────────────────────────────────────
function LevelCard({ level, onSelect }) {
  return (
    <button
      onClick={() => onSelect(level.key)}
      style={{
        flex: "1 1 220px",
        background: level.bg,
        border: `2px solid ${level.border}`,
        borderRadius: 16,
        padding: "24px 20px",
        cursor: "pointer",
        textAlign: "left",
        transition: "all 0.18s",
      }}
      onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-3px)"; e.currentTarget.style.boxShadow = `0 8px 24px ${level.color}33`; }}
      onMouseLeave={(e) => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.boxShadow = "none"; }}
    >
      <div style={{ fontSize: "2rem", marginBottom: 8 }}>{level.emoji}</div>
      <div style={{ fontWeight: 800, fontSize: "1.1rem", color: level.color, marginBottom: 4 }}>{level.label}</div>
      <div style={{ fontSize: "0.78rem", color: "#6b7280", marginBottom: 14 }}>{level.desc}</div>
      <div style={{ display: "inline-block", background: level.color, color: "white", fontSize: "0.65rem", fontWeight: 700, padding: "3px 10px", borderRadius: 999, letterSpacing: "0.08em", textTransform: "uppercase" }}>
        5 Questions
      </div>
    </button>
  );
}

function ProgressBar({ current, total, color }) {
  return (
    <div style={{ background: "#e8d5b8", borderRadius: 999, height: 8, overflow: "hidden", margin: "16px 0" }}>
      <div
        style={{
          height: "100%", borderRadius: 999,
          background: color,
          width: `${(current / total) * 100}%`,
          transition: "width 0.4s ease",
        }}
      />
    </div>
  );
}

function ScoreBadge({ score, total, level }) {
  const pct = Math.round((score / total) * 100);
  const grade =
    pct === 100 ? "Perfect! 🏆" :
      pct >= 80 ? "Excellent! 🌟" :
        pct >= 60 ? "Good! 👍" :
          pct >= 40 ? "Keep Practicing 📚" : "Keep Going! 💪";
  return (
    <div style={{ textAlign: "center", padding: "28px 24px", background: level.bg, border: `2px solid ${level.border}`, borderRadius: 20 }}>
      <div style={{ fontSize: "3.5rem", fontWeight: 900, color: level.color, lineHeight: 1 }}>{pct}%</div>
      <div style={{ fontSize: "1rem", fontWeight: 700, color: "#374151", marginTop: 6 }}>{grade}</div>
      <div style={{ fontSize: "0.82rem", color: "#6b7280", marginTop: 4 }}>{score} out of {total} correct</div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────────────────────────────────────
export default function ConstitutionQuiz() {
  const [phase, setPhase] = useState("select");
  const [activeLevel, setActiveLevel] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [qIndex, setQIndex] = useState(0);
  const [selected, setSelected] = useState(null);
  const [showExp, setShowExp] = useState(false);
  const [score, setScore] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [error, setError] = useState(null);
  const [loadingMsg, setLoadingMsg] = useState("");

  const level = LEVELS.find((l) => l.key === activeLevel);

  // ── Start Quiz ─────────────────────────────────────────────────────────────
  const startQuiz = async (levelKey) => {
    setActiveLevel(levelKey);
    setPhase("loading");
    setError(null);

    const msgs = ["Consulting the Constitution…", "Crafting your questions…", "Almost ready…"];
    let i = 0;
    setLoadingMsg(msgs[0]);
    const interval = setInterval(() => { i = (i + 1) % msgs.length; setLoadingMsg(msgs[i]); }, 1400);

    try {
      const qs = await fetchQuestions(levelKey);
      clearInterval(interval);
      setQuestions(qs);
      setQIndex(0); setSelected(null); setShowExp(false); setScore(0); setAnswers([]);
      setPhase("quiz");
    } catch (err) {
      clearInterval(interval);
      console.warn("Backend call failed, using fallback:", err.message);
      setQuestions(FALLBACK[levelKey]);
      setQIndex(0); setSelected(null); setShowExp(false); setScore(0); setAnswers([]);
      setError("Backend unavailable — using built-in questions.");
      setPhase("quiz");
    }
  };

  const handleAnswer = (idx) => {
    if (selected !== null) return;
    setSelected(idx);
    setShowExp(true);
    if (idx === questions[qIndex].correct) setScore((s) => s + 1);
    setAnswers((a) => [...a, { selected: idx, correct: questions[qIndex].correct }]);
  };

  const next = () => {
    if (qIndex + 1 >= questions.length) {
      setPhase("results");
    } else {
      setQIndex((i) => i + 1);
      setSelected(null);
      setShowExp(false);
    }
  };

  const restart = () => {
    setPhase("select");
    setActiveLevel(null);
    setQuestions([]); setAnswers([]); setScore(0); setError(null);
  };

  const q = questions[qIndex];

  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(135deg, #fdf8f0 0%, #fef3e2 100%)", padding: "32px 16px", fontFamily: "'Segoe UI', sans-serif" }}>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } } @keyframes load { from { width: 20%; } to { width: 85%; } }`}</style>
      <div style={{ maxWidth: 780, margin: "0 auto" }}>

        {/* Header */}
        <div style={{ background: "linear-gradient(135deg, #7c3a00, #92400e)", borderRadius: "20px 20px 0 0", padding: "28px 32px", textAlign: "center" }}>
          <div style={{ display: "inline-block", background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.25)", borderRadius: 999, padding: "4px 14px", fontSize: "0.67rem", color: "rgba(255,255,255,0.8)", letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 10 }}>
            🎓 Gamified Constitutional Learning
          </div>
          <h1 style={{ margin: "0 0 6px", color: "white", fontSize: "1.85rem", fontWeight: 900 }}>
            ⚖️ Constitution Quiz
          </h1>
          <p style={{ margin: 0, color: "rgba(255,255,255,0.7)", fontSize: "0.86rem" }}>
            AI-generated questions · Choose your level · Master the Constitution
          </p>
          {phase === "quiz" && level && (
            <div style={{ marginTop: 14, display: "inline-flex", alignItems: "center", gap: 8, background: "rgba(255,255,255,0.14)", border: "1px solid rgba(255,255,255,0.22)", borderRadius: 999, padding: "6px 16px" }}>
              <span style={{ fontSize: "1rem" }}>{level.emoji}</span>
              <span style={{ color: "white", fontWeight: 700, fontSize: "0.85rem" }}>{level.label}</span>
              <span style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.75rem" }}>· Q{qIndex + 1}/{questions.length}</span>
            </div>
          )}
        </div>

        {/* Body */}
        <div style={{ background: "white", borderRadius: "0 0 20px 20px", border: "1.5px solid #e8d5b8", borderTop: "none", padding: "32px 28px" }}>

          {/* ── SELECT ── */}
          {phase === "select" && (
            <div>
              <p style={{ textAlign: "center", color: "#7c3a00", fontWeight: 700, fontSize: "1rem", marginBottom: 6 }}>Select your difficulty level</p>
              <p style={{ textAlign: "center", color: "#b8a090", fontSize: "0.78rem", marginBottom: 28 }}>The AI will generate 5 fresh questions just for you</p>
              <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                {LEVELS.map((l) => <LevelCard key={l.key} level={l} onSelect={startQuiz} />)}
              </div>
            </div>
          )}

          {/* ── LOADING ── */}
          {phase === "loading" && level && (
            <div style={{ textAlign: "center", padding: "48px 0" }}>
              <div style={{ fontSize: "3rem", marginBottom: 16, animation: "spin 1.5s linear infinite" }}>⚖️</div>
              <p style={{ fontWeight: 700, color: "#7c3a00", fontSize: "1.05rem", marginBottom: 6 }}>{loadingMsg}</p>
              <p style={{ color: "#b8a090", fontSize: "0.78rem" }}>Generating {level.label} level questions via backend…</p>
              <div style={{ marginTop: 24, background: "#e8d5b8", borderRadius: 999, height: 6, overflow: "hidden", maxWidth: 220, margin: "24px auto 0" }}>
                <div style={{ height: "100%", borderRadius: 999, background: level.color, animation: "load 2s ease-in-out infinite alternate", width: "60%" }} />
              </div>
            </div>
          )}

          {/* ── QUIZ ── */}
          {phase === "quiz" && q && level && (
            <div>
              {error && (
                <div style={{ background: "#fffbeb", border: "1.5px solid #fcd34d", borderRadius: 10, padding: "8px 16px", marginBottom: 14, color: "#92400e", fontSize: "0.78rem", textAlign: "center" }}>
                  ⚠️ {error}
                </div>
              )}
              <ProgressBar current={qIndex} total={questions.length} color={level.color} />

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                <span style={{ fontSize: "0.72rem", color: "#b8a090", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Question {qIndex + 1} of {questions.length}
                </span>
                <span style={{ background: "#fdf8f0", border: "1.5px solid #e8d5b8", borderRadius: 999, padding: "3px 12px", fontSize: "0.72rem", fontWeight: 700, color: "#7c3a00" }}>
                  Score: {score}/{qIndex + (selected !== null ? 1 : 0)}
                </span>
              </div>

              {/* Question */}
              <div style={{ background: "linear-gradient(135deg, #fdf8f0, #fef3e2)", border: "1.5px solid #e8d5b8", borderRadius: 14, padding: "20px 24px", marginBottom: 20 }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                  <span style={{ background: level.color, color: "white", fontWeight: 800, fontSize: "0.75rem", padding: "3px 10px", borderRadius: 999, whiteSpace: "nowrap", flexShrink: 0, marginTop: 2 }}>
                    {level.emoji} {level.label}
                  </span>
                  <p style={{ margin: 0, fontWeight: 700, color: "#1f2937", fontSize: "1rem", lineHeight: 1.6 }}>{q.question}</p>
                </div>
              </div>

              {/* Options */}
              <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 20 }}>
                {q.options.map((opt, i) => {
                  let bg = "white", border = "2px solid #e8d5b8", color = "#374151", cursor = "pointer";
                  if (selected !== null) {
                    if (i === q.correct) { bg = "#16a34a"; border = "2px solid #15803d"; color = "white"; cursor = "default"; }
                    else if (i === selected) { bg = "#dc2626"; border = "2px solid #b91c1c"; color = "white"; cursor = "default"; }
                    else { bg = "#f3f4f6"; border = "2px solid #e5e7eb"; color = "#9ca3af"; cursor = "default"; }
                  }
                  return (
                    <button key={i} onClick={() => handleAnswer(i)} disabled={selected !== null}
                      style={{ background: bg, border, color, cursor, padding: "12px 16px", borderRadius: 10, fontWeight: 600, fontSize: "0.88rem", textAlign: "left", transition: "all 0.15s", display: "flex", alignItems: "center", gap: 12 }}
                      onMouseEnter={(e) => { if (selected === null) { e.currentTarget.style.background = "#fff8f0"; e.currentTarget.style.borderColor = "#7c3a00"; } }}
                      onMouseLeave={(e) => { if (selected === null) { e.currentTarget.style.background = "white"; e.currentTarget.style.borderColor = "#e8d5b8"; } }}
                    >
                      <span style={{
                        width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontWeight: 800, fontSize: "0.72rem",
                        background: selected !== null
                          ? (i === q.correct ? "#15803d" : i === selected ? "#b91c1c" : "#e5e7eb")
                          : "#e8d5b8",
                        color: selected !== null && (i === q.correct || i === selected) ? "white" : "#7c3a00",
                      }}>
                        {String.fromCharCode(65 + i)}
                      </span>
                      {opt}
                    </button>
                  );
                })}
              </div>

              {/* Explanation */}
              {showExp && q.explanation && (
                <div style={{ background: "#fdf8f0", border: "1.5px solid #e8d5b8", borderRadius: 12, padding: "14px 18px", marginBottom: 20, display: "flex", gap: 10, alignItems: "flex-start" }}>
                  <span style={{ fontSize: "1.1rem", flexShrink: 0 }}>💡</span>
                  <p style={{ margin: 0, fontSize: "0.82rem", color: "#374151", lineHeight: 1.6 }}>
                    <strong style={{ color: "#7c3a00" }}>Explanation: </strong>{q.explanation}
                  </p>
                </div>
              )}

              {selected !== null && (
                <div style={{ textAlign: "center" }}>
                  <button onClick={next} style={{ background: "linear-gradient(135deg, #7c3a00, #92400e)", color: "white", border: "none", padding: "12px 36px", borderRadius: 999, fontWeight: 800, fontSize: "0.92rem", cursor: "pointer", boxShadow: "0 4px 16px rgba(124,58,0,0.35)", letterSpacing: "0.04em" }}>
                    {qIndex + 1 >= questions.length ? "See Results →" : "Next Question →"}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ── RESULTS ── */}
          {phase === "results" && level && (
            <div>
              <p style={{ textAlign: "center", fontWeight: 800, fontSize: "1.1rem", color: "#7c3a00", marginBottom: 20 }}>Quiz Complete!</p>
              <ScoreBadge score={score} total={questions.length} level={level} />

              <div style={{ marginTop: 24 }}>
                <p style={{ fontWeight: 700, color: "#374151", fontSize: "0.85rem", marginBottom: 12, textTransform: "uppercase", letterSpacing: "0.06em" }}>Review</p>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {questions.map((qs, i) => {
                    const a = answers[i];
                    const correct = a?.selected === a?.correct;
                    return (
                      <div key={i} style={{ background: correct ? "#f0fdf4" : "#fff5f5", border: `1.5px solid ${correct ? "#86efac" : "#fca5a5"}`, borderRadius: 12, padding: "12px 16px" }}>
                        <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                          <span style={{ fontSize: "1rem", flexShrink: 0 }}>{correct ? "✅" : "❌"}</span>
                          <div style={{ flex: 1 }}>
                            <p style={{ margin: "0 0 4px", fontWeight: 600, fontSize: "0.83rem", color: "#1f2937" }}>{qs.question}</p>
                            {!correct && (
                              <p style={{ margin: 0, fontSize: "0.75rem", color: "#6b7280" }}>
                                Your answer: <span style={{ color: "#dc2626", fontWeight: 700 }}>{qs.options[a?.selected]}</span>
                                {" · "}Correct: <span style={{ color: "#16a34a", fontWeight: 700 }}>{qs.options[qs.correct]}</span>
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: "flex", gap: 12, justifyContent: "center", marginTop: 28, flexWrap: "wrap" }}>
                <button onClick={() => startQuiz(activeLevel)} style={{ background: "linear-gradient(135deg, #7c3a00, #92400e)", color: "white", border: "none", padding: "12px 28px", borderRadius: 999, fontWeight: 800, fontSize: "0.88rem", cursor: "pointer", boxShadow: "0 4px 16px rgba(124,58,0,0.3)" }}>
                  🔄 Retry This Level
                </button>
                <button onClick={restart} style={{ background: "white", color: "#7c3a00", border: "2px solid #e8d5b8", padding: "12px 28px", borderRadius: 999, fontWeight: 700, fontSize: "0.88rem", cursor: "pointer" }}>
                  🏠 Change Level
                </button>
              </div>
            </div>
          )}
        </div>

        <p style={{ textAlign: "center", color: "#c4a882", fontSize: "0.68rem", marginTop: 14 }}>
          Questions are AI-generated fresh each session via backend · Constitutional content only
        </p>
      </div>
    </div>
  );
}