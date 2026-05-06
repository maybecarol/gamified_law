# rl_engine.py
import random
import json
import os
import logging
from datetime import datetime

# ── Logging setup ────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [RL] %(message)s",
    handlers=[
        logging.FileHandler("rl_performance.log", encoding="utf-8"),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger("rl_engine")

# ── Persistence ──────────────────────────────────────────────────────────────
Q_TABLE_PATH = "q_table.json"
STATS_PATH   = "rl_stats.json"

DEFAULT_Q_TABLE = {
    "low":    {"easy": 1.0, "medium": 0.5, "hard": 0.2},
    "medium": {"easy": 0.3, "medium": 1.0, "hard": 0.6},
    "high":   {"easy": 0.1, "medium": 0.5, "hard": 1.2},
}

def load_q_table():
    if os.path.exists(Q_TABLE_PATH):
        with open(Q_TABLE_PATH) as f:
            logger.info("Loaded Q-table from disk")
            return json.load(f)
    logger.info("No Q-table found — using defaults")
    return {k: dict(v) for k, v in DEFAULT_Q_TABLE.items()}

def save_q_table():
    with open(Q_TABLE_PATH, "w") as f:
        json.dump(Q_TABLE, f, indent=2)

def load_stats():
    if os.path.exists(STATS_PATH):
        with open(STATS_PATH) as f:
            return json.load(f)
    return {
        "total_decisions": 0,
        "correct": 0,
        "wrong": 0,
        "explore_count": 0,
        "exploit_count": 0,
        "action_counts": {"easy": 0, "medium": 0, "hard": 0},
        "state_counts":  {"low": 0, "medium": 0, "high": 0},
        "accuracy_history": [],
        "q_table_snapshots": [],
    }

def save_stats():
    with open(STATS_PATH, "w") as f:
        json.dump(STATS, f, indent=2)

Q_TABLE = load_q_table()
STATS   = load_stats()

# ── Hyperparameters ──────────────────────────────────────────────────────────
ALPHA   = 0.1
GAMMA   = 0.9
EPSILON = 0.2

# ── Core RL functions ────────────────────────────────────────────────────────
def get_state(accuracy: float) -> str:
    # Tighter boundaries so players actually move between states
    if accuracy < 0.5:
        return "low"
    elif accuracy < 0.75:
        return "medium"
    return "high"

def choose_action(state: str) -> tuple[str, str]:
    if random.random() < EPSILON:
        return random.choice(["easy", "medium", "hard"]), "explore"
    return max(Q_TABLE[state], key=Q_TABLE[state].get), "exploit"

def compute_reward(answered_correctly: bool, action: str, state: str) -> float:
    if answered_correctly:
        return {"easy": 0.3, "medium": 0.7, "hard": 1.0}[action]
    else:
        return {"easy": -0.2, "medium": -0.5, "hard": -1.0}[action]

def update_q_table(state: str, action: str, reward: float, next_state: str):
    old      = Q_TABLE[state][action]
    next_max = max(Q_TABLE[next_state].values())
    Q_TABLE[state][action] = old + ALPHA * (reward + GAMMA * next_max - old)
    save_q_table()
    logger.info(
        f"Q-UPDATE | state={state} action={action} reward={reward:+.2f} "
        f"next_state={next_state} | "
        f"Q[{state}][{action}]: {old:.4f} -> {Q_TABLE[state][action]:.4f}"
    )

def record_feedback(accuracy: float, answered_correctly: bool, prev_action: str) -> float:
    """
    Called after every single answer (from /ai/rl-feedback).
    Updates Q-table and stats. Returns the reward.
    """
    state  = get_state(accuracy)
    reward = compute_reward(answered_correctly, prev_action, state)
    update_q_table(state, prev_action, reward, state)

    STATS["correct" if answered_correctly else "wrong"] += 1
    STATS["accuracy_history"].append({
        "ts":       datetime.utcnow().isoformat(),
        "accuracy": round(accuracy, 4),
        "action":   prev_action,
        "correct":  answered_correctly,
        "reward":   round(reward, 4),
        "state":    state,
    })
    STATS["accuracy_history"] = STATS["accuracy_history"][-200:]
    save_stats()

    logger.info(
        f"FEEDBACK | accuracy={accuracy:.2f} state={state} "
        f"action={prev_action} correct={answered_correctly} reward={reward:+.2f}"
    )
    return reward

def get_next_difficulty(accuracy: float) -> dict:
    """
    Picks next difficulty via RL. Does NOT update Q-table —
    that's handled separately by record_feedback() on every answer.
    """
    state        = get_state(accuracy)
    action, mode = choose_action(state)

    STATS["total_decisions"]       += 1
    STATS["action_counts"][action] += 1
    STATS["state_counts"][state]   += 1
    STATS[f"{mode}_count"]         += 1

    # Snapshot Q-table every 20 decisions
    if STATS["total_decisions"] % 20 == 0:
        STATS["q_table_snapshots"].append({
            "ts":       datetime.utcnow().isoformat(),
            "decision": STATS["total_decisions"],
            "q_table":  {k: dict(v) for k, v in Q_TABLE.items()},
        })
        STATS["q_table_snapshots"] = STATS["q_table_snapshots"][-10:]

    save_stats()

    mapping = {"easy": "beginner", "medium": "intermediate", "hard": "pro"}
    level   = mapping[action]

    logger.info(
        f"DECISION | accuracy={accuracy:.2f} state={state} "
        f"-> action={action} ({mode}) level={level} "
        f"| Q-values={json.dumps(Q_TABLE[state])}"
    )

    return {"action": action, "level": level, "state": state, "mode": mode}

def get_summary() -> dict:
    total    = STATS["total_decisions"] or 1
    correct  = STATS["correct"]
    wrong    = STATS["wrong"]
    answered = correct + wrong or 1
    return {
        "total_decisions":     STATS["total_decisions"],
        "correct_answers":     correct,
        "wrong_answers":       wrong,
        "overall_accuracy":    round(correct / answered, 4),
        "explore_rate":        round(STATS["explore_count"] / total, 4),
        "exploit_rate":        round(STATS["exploit_count"] / total, 4),
        "action_distribution": {k: round(v / total, 4) for k, v in STATS["action_counts"].items()},
        "state_distribution":  {k: round(v / total, 4) for k, v in STATS["state_counts"].items()},
        "current_q_table":     {k: dict(v) for k, v in Q_TABLE.items()},
        "recent_history":      STATS["accuracy_history"][-10:],
        "q_table_snapshots":   STATS["q_table_snapshots"],
    }