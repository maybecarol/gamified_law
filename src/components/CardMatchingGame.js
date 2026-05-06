import { useState, useEffect, useRef } from "react";
import { useUser } from "../contexts/UserContext";

// ─────────────────────────────────────────────────────────────────────────────
// BACKEND BASE URL — matches all other frontend files (LearningModules, etc.)
// ─────────────────────────────────────────────────────────────────────────────
const API_BASE = process.env.REACT_APP_API_URL;

// ─────────────────────────────────────────────────────────────────────────────
// LEVEL CONFIGS (visual only — prompts now live in main.py)
// ─────────────────────────────────────────────────────────────────────────────
const AGE_CONFIGS = {
  child: {
    label: "Junior Citizen",
    emoji: "🌱",
    color: "#16a34a",
    bg: "#f0fdf4",
    border: "#86efac",
    desc: "Fundamental rights & Preamble",
  },
  teen: {
    label: "Citizen Scholar",
    emoji: "⚡",
    color: "#d97706",
    bg: "#fffbeb",
    border: "#fcd34d",
    desc: "Articles, amendments & writs",
  },
  adult: {
    label: "Constitutional Expert",
    emoji: "🔥",
    color: "#dc2626",
    bg: "#fff5f5",
    border: "#fca5a5",
    desc: "Landmark SC cases & doctrines",
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// FALLBACK PAIRS — used if backend is unreachable
// ─────────────────────────────────────────────────────────────────────────────
const FALLBACK = {
  child: [
    { id: 1, term: "Right to Education", definition: "Every child must go to school" },
    { id: 2, term: "Right to Equality", definition: "Everyone is treated the same" },
    { id: 3, term: "Freedom of Speech", definition: "You can say what you think" },
    { id: 4, term: "India is a Republic", definition: "People choose their leaders" },
    { id: 5, term: "The Preamble", definition: "Opening statement of the Constitution" },
    { id: 6, term: "Fundamental Rights", definition: "Basic rights all citizens have" },
  ],
  teen: [
    { id: 1, term: "Article 14", definition: "Right to Equality" },
    { id: 2, term: "Article 19", definition: "Freedom of Speech and Expression" },
    { id: 3, term: "Article 21", definition: "Right to Life and Personal Liberty" },
    { id: 4, term: "Article 32", definition: "Right to Constitutional Remedies" },
    { id: 5, term: "42nd Amendment", definition: "Added Socialist, Secular to Preamble" },
    { id: 6, term: "Habeas Corpus", definition: "Writ against illegal detention" },
  ],
  adult: [
    { id: 1, term: "Kesavananda Bharati Case", definition: "Established Basic Structure Doctrine" },
    { id: 2, term: "Maneka Gandhi Case", definition: "Expanded interpretation of Article 21" },
    { id: 3, term: "Minerva Mills Case", definition: "Balanced Fundamental Rights and DPSP" },
    { id: 4, term: "SR Bommai Case", definition: "Conditions for imposing President's Rule" },
    { id: 5, term: "Vishaka Case", definition: "Guidelines against workplace harassment" },
    { id: 6, term: "Golak Nath Case", definition: "Parliament cannot amend Fundamental Rights" },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// API CALL — now goes through main.py at POST /ai/card-pairs
// ─────────────────────────────────────────────────────────────────────────────
async function fetchCardPairs(ageGroup) {
  const response = await fetch(`${API_BASE}/ai/card-pairs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ age_group: ageGroup }),
  });
  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Backend error ${response.status}: ${err}`);
  }
  const data = await response.json();
  if (!Array.isArray(data.pairs) || data.pairs.length === 0) {
    throw new Error("Invalid response from backend");
  }
  return data.pairs;
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────
function shuffle(arr) {
  return [...arr].sort(() => Math.random() - 0.5);
}

function formatTime(s) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function buildCards(pairs) {
  const cards = [];
  pairs.forEach((p) => {
    cards.push({ uid: `${p.id}-t`, content: p.term, pairId: p.id, type: "term" });
    cards.push({ uid: `${p.id}-d`, content: p.definition, pairId: p.id, type: "def" });
  });
  return shuffle(cards).map((c) => ({ ...c, flipped: false, matched: false }));
}

// ─────────────────────────────────────────────────────────────────────────────
// CARD COMPONENT
// ─────────────────────────────────────────────────────────────────────────────
function Card({ card, onClick, levelColor }) {
  const faceDown = !card.flipped && !card.matched;
  return (
    <div
      onClick={onClick}
      style={{
        aspectRatio: "1 / 1",
        perspective: "900px",
        cursor: card.matched || card.flipped ? "default" : "pointer",
      }}
    >
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          transformStyle: "preserve-3d",
          transition: "transform 0.55s cubic-bezier(0.4,0,0.2,1)",
          transform: faceDown ? "rotateY(0deg)" : "rotateY(180deg)",
        }}
      >
        {/* Back */}
        <div
          style={{
            position: "absolute", inset: 0, backfaceVisibility: "hidden",
            borderRadius: 14,
            background: "linear-gradient(135deg, #7c3a00, #b45309)",
            display: "flex", alignItems: "center", justifyContent: "center",
            boxShadow: "0 4px 14px rgba(124,58,0,0.25)",
            border: "2px solid #92400e",
          }}
        >
          <span style={{ fontSize: "1.8rem", opacity: 0.9 }}>⚖️</span>
        </div>
        {/* Front */}
        <div
          style={{
            position: "absolute", inset: 0, backfaceVisibility: "hidden",
            transform: "rotateY(180deg)",
            borderRadius: 14,
            background: card.matched
              ? `linear-gradient(135deg, ${levelColor}22, ${levelColor}44)`
              : "white",
            border: card.matched
              ? `2px solid ${levelColor}`
              : "2px solid #e8d5b8",
            display: "flex", alignItems: "center", justifyContent: "center",
            padding: "10px",
            boxShadow: card.matched
              ? `0 4px 14px ${levelColor}33`
              : "0 4px 14px rgba(0,0,0,0.08)",
          }}
        >
          <div
            style={{
              textAlign: "center",
              fontSize: "0.75rem",
              fontWeight: 700,
              color: card.matched ? levelColor : "#1f2937",
              lineHeight: 1.4,
              fontFamily: "'Segoe UI', sans-serif",
            }}
          >
            {card.matched && <div style={{ fontSize: "1rem", marginBottom: 4 }}>✅</div>}
            <span
              style={{
                display: "block",
                background: card.type === "term" ? "#fdf8f0" : "#f0f9ff",
                border: `1px solid ${card.type === "term" ? "#e8d5b8" : "#bae6fd"}`,
                borderRadius: 6, padding: "2px 6px",
                fontSize: "0.58rem", fontWeight: 800,
                letterSpacing: "0.06em", textTransform: "uppercase",
                color: card.type === "term" ? "#7c3a00" : "#0369a1",
                marginBottom: 5,
              }}
            >
              {card.type === "term" ? "Article / Case" : "Meaning"}
            </span>
            {card.content}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────────────────────────────────────
const CardMatchingGame = () => {
  const { addXP, addAchievement } = useUser();

  const [phase, setPhase] = useState("select");
  const [ageGroup, setAgeGroup] = useState("teen");
  const [cards, setCards] = useState([]);
  const [flipped, setFlipped] = useState([]);
  const [matched, setMatched] = useState([]);
  const [moves, setMoves] = useState(0);
  const [time, setTime] = useState(0);
  const [score, setScore] = useState(0);
  const [error, setError] = useState(null);
  const [loadMsg, setLoadMsg] = useState("");
  const [pairData, setPairData] = useState([]);
  const [locked, setLocked] = useState(false);
  const timerRef = useRef(null);

  const config = AGE_CONFIGS[ageGroup];

  // Timer
  useEffect(() => {
    if (phase === "game") {
      timerRef.current = setInterval(() => setTime((t) => t + 1), 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [phase]);

  // Win detection
  useEffect(() => {
    if (phase !== "game" || cards.length === 0) return;
    const totalPairs = cards.length / 2;
    if (matched.length === totalPairs) {
      clearInterval(timerRef.current);
      const base = 1000;
      const timeBonus = Math.max(0, 300 - time);
      const moveBonus = Math.max(0, 200 - moves * 10);
      const final = base + timeBonus + moveBonus;
      setScore(final);
      addXP?.(Math.round(final / 10));
      if (moves <= totalPairs + 2) addAchievement?.("perfect-match");
      setTimeout(() => setPhase("results"), 600);
    }
  }, [matched]);

  // ── Start Game ─────────────────────────────────────────────────────────────
  const startGame = async (group) => {
    setAgeGroup(group);
    setPhase("loading");
    setError(null);
    setTime(0); setMoves(0); setScore(0); setMatched([]); setFlipped([]);

    const msgs = ["Consulting the Constitution…", "Generating your pairs…", "Almost ready…"];
    let mi = 0;
    setLoadMsg(msgs[0]);
    const iv = setInterval(() => {
      mi = (mi + 1) % msgs.length;
      setLoadMsg(msgs[mi]);
    }, 1300);

    try {
      const pairs = await fetchCardPairs(group);
      clearInterval(iv);
      setPairData(pairs);
      setCards(buildCards(pairs));
      setPhase("game");
    } catch (err) {
      clearInterval(iv);
      console.warn("Backend call failed, using fallback:", err.message);
      setPairData(FALLBACK[group]);
      setCards(buildCards(FALLBACK[group]));
      setError("Backend unavailable — using built-in constitutional pairs.");
      setPhase("game");
    }
  };

  // ── Card Click ─────────────────────────────────────────────────────────────
  const handleCardClick = (card) => {
    if (locked || card.matched || card.flipped || flipped.length === 2) return;

    const newFlipped = [...flipped, card.uid];
    setCards((prev) =>
      prev.map((c) => (c.uid === card.uid ? { ...c, flipped: true } : c))
    );
    setFlipped(newFlipped);

    if (newFlipped.length === 2) {
      setMoves((m) => m + 1);
      setLocked(true);
      const [uid1] = newFlipped;
      const c1 = cards.find((c) => c.uid === uid1);
      const isMatch = c1 && c1.pairId === card.pairId && c1.uid !== card.uid;

      setTimeout(() => {
        if (isMatch) {
          setCards((prev) =>
            prev.map((c) =>
              c.pairId === card.pairId ? { ...c, flipped: true, matched: true } : c
            )
          );
          setMatched((m) => [...m, card.pairId]);
        } else {
          setCards((prev) =>
            prev.map((c) =>
              newFlipped.includes(c.uid) ? { ...c, flipped: false } : c
            )
          );
        }
        setFlipped([]);
        setLocked(false);
      }, isMatch ? 600 : 1400);
    }
  };

  const resetAll = () => {
    setPhase("select");
    setCards([]); setFlipped([]); setMatched([]);
    setMoves(0); setTime(0); setScore(0); setError(null);
  };

  const totalPairs = cards.length / 2;

  // ─────────────────── SELECT SCREEN ───────────────────
  if (phase === "select") {
    return (
      <div style={{ minHeight: "100vh", background: "linear-gradient(135deg, #fdf8f0 0%, #fef3e2 100%)", padding: "32px 16px", fontFamily: "'Segoe UI', sans-serif" }}>
        <div style={{ maxWidth: 780, margin: "0 auto" }}>
          <div style={{ background: "linear-gradient(135deg, #7c3a00, #92400e)", borderRadius: "20px 20px 0 0", padding: "32px", textAlign: "center" }}>
            <div style={{ fontSize: "2.5rem", marginBottom: 10 }}>⚖️</div>
            <div style={{ display: "inline-block", background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.25)", borderRadius: 999, padding: "4px 14px", fontSize: "0.67rem", color: "rgba(255,255,255,0.8)", letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 10 }}>
              Constitutional Learning
            </div>
            <h1 style={{ margin: "0 0 8px", color: "white", fontSize: "1.9rem", fontWeight: 900 }}>Legal Memory Match</h1>
            <p style={{ margin: 0, color: "rgba(255,255,255,0.7)", fontSize: "0.86rem" }}>
              Match constitutional terms with their meanings · Powered by AI
            </p>
          </div>

          <div style={{ background: "white", borderRadius: "0 0 20px 20px", border: "1.5px solid #e8d5b8", borderTop: "none", padding: "32px 28px" }}>
            <div style={{ display: "flex", gap: 14, marginBottom: 32, flexWrap: "wrap" }}>
              {[
                { icon: "🔄", title: "Flip Cards", desc: "Click any card to reveal it" },
                { icon: "🎯", title: "Find the Pair", desc: "Match term ↔ constitutional meaning" },
                { icon: "⭐", title: "Earn XP", desc: "Fewer moves = higher score" },
              ].map((s) => (
                <div key={s.title} style={{ flex: "1 1 160px", background: "#fdf8f0", border: "1.5px solid #e8d5b8", borderRadius: 14, padding: "18px 14px", textAlign: "center" }}>
                  <div style={{ fontSize: "1.6rem", marginBottom: 6 }}>{s.icon}</div>
                  <div style={{ fontWeight: 800, color: "#7c3a00", fontSize: "0.88rem", marginBottom: 4 }}>{s.title}</div>
                  <div style={{ color: "#b8a090", fontSize: "0.75rem" }}>{s.desc}</div>
                </div>
              ))}
            </div>

            <p style={{ textAlign: "center", fontWeight: 700, color: "#374151", marginBottom: 16, fontSize: "0.95rem" }}>
              Choose your difficulty
            </p>
            <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
              {Object.entries(AGE_CONFIGS).map(([key, cfg]) => (
                <button
                  key={key}
                  onClick={() => startGame(key)}
                  style={{ flex: "1 1 180px", background: cfg.bg, border: `2px solid ${cfg.border}`, borderRadius: 16, padding: "22px 16px", cursor: "pointer", textAlign: "left", transition: "all 0.18s" }}
                  onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-3px)"; e.currentTarget.style.boxShadow = `0 8px 24px ${cfg.color}33`; }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.boxShadow = "none"; }}
                >
                  <div style={{ fontSize: "1.8rem", marginBottom: 8 }}>{cfg.emoji}</div>
                  <div style={{ fontWeight: 800, color: cfg.color, fontSize: "1rem", marginBottom: 4 }}>{cfg.label}</div>
                  <div style={{ fontSize: "0.72rem", color: "#6b7280", marginBottom: 12 }}>{cfg.desc}</div>
                  <div style={{ display: "inline-block", background: cfg.color, color: "white", fontSize: "0.62rem", fontWeight: 700, padding: "3px 10px", borderRadius: 999, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                    6 AI Pairs
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ─────────────────── LOADING SCREEN ───────────────────
  if (phase === "loading") {
    return (
      <div style={{ minHeight: "100vh", background: "linear-gradient(135deg, #fdf8f0 0%, #fef3e2 100%)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Segoe UI', sans-serif" }}>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } } @keyframes bar { from { width: 15%; } to { width: 90%; } }`}</style>
        <div style={{ textAlign: "center", padding: 40 }}>
          <div style={{ fontSize: "3rem", marginBottom: 16, display: "inline-block", animation: "spin 1.4s linear infinite" }}>⚖️</div>
          <p style={{ fontWeight: 700, color: "#7c3a00", fontSize: "1.1rem", marginBottom: 6 }}>{loadMsg}</p>
          <p style={{ color: "#b8a090", fontSize: "0.78rem" }}>Generating constitutional pairs via backend…</p>
          <div style={{ marginTop: 20, background: "#e8d5b8", borderRadius: 999, height: 6, width: 220, overflow: "hidden", margin: "20px auto 0" }}>
            <div style={{ height: "100%", borderRadius: 999, background: config.color, animation: "bar 1.8s ease-in-out infinite alternate" }} />
          </div>
        </div>
      </div>
    );
  }

  // ─────────────────── RESULTS SCREEN ───────────────────
  if (phase === "results") {
    const grade = score >= 1200 ? "Perfect! 🏆" : score >= 1000 ? "Excellent! 🌟" : score >= 700 ? "Good! 👍" : "Keep Practicing 📚";
    return (
      <div style={{ minHeight: "100vh", background: "linear-gradient(135deg, #fdf8f0 0%, #fef3e2 100%)", padding: "32px 16px", fontFamily: "'Segoe UI', sans-serif" }}>
        <div style={{ maxWidth: 680, margin: "0 auto" }}>
          <div style={{ background: "linear-gradient(135deg, #7c3a00, #92400e)", borderRadius: "20px 20px 0 0", padding: "32px", textAlign: "center" }}>
            <div style={{ fontSize: "3rem", marginBottom: 8 }}>🏆</div>
            <h1 style={{ margin: "0 0 6px", color: "white", fontSize: "1.7rem", fontWeight: 900 }}>All Pairs Matched!</h1>
            <p style={{ margin: 0, color: "rgba(255,255,255,0.7)", fontSize: "0.85rem" }}>{grade}</p>
          </div>

          <div style={{ background: "white", borderRadius: "0 0 20px 20px", border: "1.5px solid #e8d5b8", borderTop: "none", padding: "28px" }}>
            <div style={{ textAlign: "center", background: config.bg, border: `2px solid ${config.border}`, borderRadius: 16, padding: "24px", marginBottom: 24 }}>
              <div style={{ fontSize: "3rem", fontWeight: 900, color: config.color, lineHeight: 1 }}>{score.toLocaleString()}</div>
              <div style={{ color: "#6b7280", fontSize: "0.8rem", marginTop: 4 }}>Final Score</div>
              <div style={{ display: "flex", justifyContent: "center", gap: 20, marginTop: 16 }}>
                {[
                  { icon: "⏱️", val: formatTime(time), label: "Time" },
                  { icon: "🎯", val: moves, label: "Moves" },
                  { icon: "⭐", val: Math.round(score / 10), label: "XP Earned" },
                ].map((s) => (
                  <div key={s.label} style={{ textAlign: "center" }}>
                    <div style={{ fontSize: "1.1rem" }}>{s.icon}</div>
                    <div style={{ fontWeight: 800, color: "#1f2937", fontSize: "1rem" }}>{s.val}</div>
                    <div style={{ color: "#9ca3af", fontSize: "0.68rem" }}>{s.label}</div>
                  </div>
                ))}
              </div>
            </div>

            <p style={{ fontWeight: 700, color: "#7c3a00", fontSize: "0.8rem", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 12 }}>
              What you learned
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 24 }}>
              {pairData.map((p) => (
                <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 12, background: "#fdf8f0", border: "1.5px solid #e8d5b8", borderRadius: 10, padding: "10px 14px" }}>
                  <span style={{ background: "#7c3a00", color: "white", fontWeight: 800, fontSize: "0.65rem", padding: "2px 8px", borderRadius: 999, flexShrink: 0 }}>TERM</span>
                  <span style={{ fontWeight: 700, color: "#1f2937", fontSize: "0.82rem", flex: 1 }}>{p.term}</span>
                  <span style={{ color: "#b8a090", fontSize: "0.9rem" }}>↔</span>
                  <span style={{ background: "#0369a1", color: "white", fontWeight: 800, fontSize: "0.65rem", padding: "2px 8px", borderRadius: 999, flexShrink: 0 }}>MEANING</span>
                  <span style={{ fontWeight: 600, color: "#374151", fontSize: "0.82rem", flex: 1 }}>{p.definition}</span>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
              <button onClick={() => startGame(ageGroup)} style={{ background: "linear-gradient(135deg, #7c3a00, #92400e)", color: "white", border: "none", padding: "12px 28px", borderRadius: 999, fontWeight: 800, fontSize: "0.88rem", cursor: "pointer", boxShadow: "0 4px 16px rgba(124,58,0,0.3)" }}>
                🔄 New AI Pairs
              </button>
              <button onClick={resetAll} style={{ background: "white", color: "#7c3a00", border: "2px solid #e8d5b8", padding: "12px 28px", borderRadius: 999, fontWeight: 700, fontSize: "0.88rem", cursor: "pointer" }}>
                🏠 Change Level
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ─────────────────── GAME BOARD ───────────────────
  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(135deg, #fdf8f0 0%, #fef3e2 100%)", padding: "20px 16px", fontFamily: "'Segoe UI', sans-serif" }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <div style={{ maxWidth: 820, margin: "0 auto" }}>

        {/* HUD */}
        <div style={{ background: "white", border: "1.5px solid #e8d5b8", borderRadius: 16, padding: "14px 22px", marginBottom: 18, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: "1.2rem" }}>{config.emoji}</span>
            <span style={{ fontWeight: 800, color: "#7c3a00", fontSize: "0.95rem" }}>{config.label}</span>
          </div>
          <div style={{ display: "flex", gap: 18 }}>
            {[
              { icon: "⏱️", val: formatTime(time), label: "Time" },
              { icon: "🎯", val: moves, label: "Moves" },
              { icon: "✅", val: `${matched.length}/${totalPairs}`, label: "Matched" },
            ].map((s) => (
              <div key={s.label} style={{ textAlign: "center" }}>
                <div style={{ fontSize: "0.65rem", color: "#b8a090", textTransform: "uppercase", letterSpacing: "0.06em" }}>{s.icon} {s.label}</div>
                <div style={{ fontWeight: 800, color: "#1f2937", fontSize: "0.95rem" }}>{s.val}</div>
              </div>
            ))}
          </div>
          <button onClick={resetAll} style={{ background: "#fdf8f0", border: "1.5px solid #e8d5b8", color: "#7c3a00", padding: "6px 14px", borderRadius: 999, fontWeight: 700, fontSize: "0.75rem", cursor: "pointer" }}>
            ✕ Quit
          </button>
        </div>

        {/* Error banner */}
        {error && (
          <div style={{ background: "#fffbeb", border: "1.5px solid #fcd34d", borderRadius: 10, padding: "8px 16px", marginBottom: 14, color: "#92400e", fontSize: "0.78rem", textAlign: "center" }}>
            ⚠️ {error}
          </div>
        )}

        {/* Progress bar */}
        <div style={{ background: "#e8d5b8", borderRadius: 999, height: 6, marginBottom: 18, overflow: "hidden" }}>
          <div style={{ height: "100%", borderRadius: 999, background: config.color, width: `${totalPairs > 0 ? (matched.length / totalPairs) * 100 : 0}%`, transition: "width 0.5s ease" }} />
        </div>

        {/* Card grid */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
          {cards.map((card) => (
            <Card key={card.uid} card={card} onClick={() => handleCardClick(card)} levelColor={config.color} />
          ))}
        </div>

        {/* Legend */}
        <div style={{ display: "flex", gap: 12, justifyContent: "center", marginTop: 18 }}>
          {[{ color: "#7c3a00", label: "Article / Case" }, { color: "#0369a1", label: "Meaning" }].map((l) => (
            <div key={l.label} style={{ display: "flex", alignItems: "center", gap: 6, background: "white", border: "1.5px solid #e8d5b8", borderRadius: 999, padding: "5px 14px" }}>
              <div style={{ width: 8, height: 8, borderRadius: "50%", background: l.color }} />
              <span style={{ fontSize: "0.7rem", fontWeight: 600, color: "#7c3a00" }}>{l.label}</span>
            </div>
          ))}
        </div>

        <p style={{ textAlign: "center", color: "#c4a882", fontSize: "0.67rem", marginTop: 14 }}>
          Card pairs are AI-generated fresh each session · Constitutional content only
        </p>
      </div>
    </div>
  );
};

export default CardMatchingGame;