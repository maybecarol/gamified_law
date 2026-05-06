import React, { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import {
  Clock, Star, CheckCircle, XCircle, ArrowRight, RotateCcw,
  Trophy, Lightbulb, Target, Award, ChevronLeft, Loader2, Zap,
} from "lucide-react";
import { useUser } from "../contexts/UserContext";
import { difficultyLevels } from "../data/contentData";

const API = process.env.REACT_APP_API_URL;
const MAX_QUESTIONS = 10;

function normalizeBackendQuestion(q) {
  return {
    id: q._id || null,
    question: q.question,
    options: q.options,
    correct: q.correct,
    explanation: q.explanation || "",
    category: "constitutional-law",
    xp: 20,
  };
}

export default function Quiz() {
  const { user, gameProgress, updateGameProgress, addXP, addAchievement } = useUser();

  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [accuracy, setAccuracy] = useState(0.5);

  const prevActionRef = useRef(null);
  const seenIdsRef = useRef([]);

  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [showResults, setShowResults] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [gameStarted, setGameStarted] = useState(false);
  const [gameComplete, setGameComplete] = useState(false);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [loadingQuestion, setLoadingQuestion] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [rlInfo, setRlInfo] = useState(null);

  // Always use medium time limit since difficulty is now RL-controlled
  const TIME_LIMIT = difficultyLevels["medium"]?.timeLimit ?? 30;
  const HINTS_ALLOWED = difficultyLevels["medium"]?.hintsAllowed ?? 2;
  const XP_MULTIPLIER = difficultyLevels["medium"]?.xpMultiplier ?? 1;

  // ── Send RL feedback after every answer ───────────────────────────────
  const sendRLFeedback = (isCorrect, currentAccuracy) => {
    if (!prevActionRef.current) return;
    fetch(`${API}/ai/rl-feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        accuracy: currentAccuracy,
        answered_correctly: isCorrect,
        prev_action: prevActionRef.current,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        console.log(
          `[RL] state=${d.state} action=${d.action} ` +
          `correct=${isCorrect} reward=${d.reward?.toFixed(2)} ` +
          `Q=${JSON.stringify(d.q_table?.[d.state])}`
        );
      })
      .catch(() => { });
  };

  // ── Fetch ONE adaptive question ────────────────────────────────────────
  const fetchNextQuestion = async (acc = 0.5) => {
    setLoadingQuestion(true);
    setLoadError("");
    try {
      const res = await fetch(`${API}/ai/adaptive-question`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accuracy: acc,
          exclude_ids: seenIdsRef.current,
        }),
      });
      if (!res.ok) throw new Error(`Backend ${res.status}`);

      const data = await res.json();

      if (data.rl) {
        setRlInfo(data.rl);
        prevActionRef.current = data.rl.action;
      }

      const q = normalizeBackendQuestion(data.question || {});
      if (q.id) seenIdsRef.current = [...seenIdsRef.current, q.id];

      return q;
    } catch (err) {
      console.warn("[Quiz] fetchNextQuestion failed:", err.message);
      setLoadError("Could not load question. Please check your connection.");
      return null;
    } finally {
      setLoadingQuestion(false);
    }
  };

  // ── Timer ──────────────────────────────────────────────────────────────
  useEffect(() => {
    let timer;
    if (gameStarted && timeLeft > 0 && !showResults) {
      timer = setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    } else if (timeLeft === 0 && gameStarted && !showResults && currentQuestion) {
      handleTimeout();
    }
    return () => clearTimeout(timer);
  }, [timeLeft, gameStarted, showResults, currentQuestion]);

  // ── Start game — always begins at accuracy 0.5 (medium) ───────────────
  const startGame = async () => {
    prevActionRef.current = null;
    seenIdsRef.current = [];

    const q = await fetchNextQuestion(0.5);
    if (!q) return;

    setCurrentQuestion(q);
    setQuestionIndex(0);
    setScore(0);
    setAccuracy(0.5);
    setStreak(0);
    setBestStreak(0);
    setHintsUsed(0);
    setShowHint(false);
    setSelectedAnswer(null);
    setShowResults(false);
    setGameStarted(true);
    setGameComplete(false);
    setTimeLeft(TIME_LIMIT);
  };

  // ── Timeout = wrong ────────────────────────────────────────────────────
  const handleTimeout = () => {
    sendRLFeedback(false, accuracy);
    setShowResults(true);
    setStreak(0);
    setTimeout(() => advanceQuestion(accuracy, score), 2000);
  };

  // ── Answer selection ───────────────────────────────────────────────────
  const handleAnswerSelect = (index) => {
    if (showResults) return;
    setSelectedAnswer(index);
    setShowResults(true);

    const isCorrect = index === currentQuestion.correct;
    let newScore = score;
    let newStreak = streak;

    if (isCorrect) {
      newScore = score + 1;
      setScore(newScore);
      newStreak = streak + 1;
      setStreak(newStreak);
      setBestStreak((p) => Math.max(p, newStreak));

      let xp = currentQuestion.xp || 20;
      xp *= XP_MULTIPLIER;
      if (newStreak >= 3) xp *= 1.2;
      addXP(Math.round(xp));
    } else {
      setStreak(0);
    }

    const newAccuracy = newScore / (questionIndex + 1);
    setAccuracy(newAccuracy);

    sendRLFeedback(isCorrect, newAccuracy);
    setTimeout(() => advanceQuestion(newAccuracy, newScore), 2500);
  };

  // ── Advance to next question ───────────────────────────────────────────
  const advanceQuestion = async (latestAccuracy, latestScore) => {
    if (questionIndex + 1 >= MAX_QUESTIONS) {
      endGame(latestScore);
      return;
    }

    setShowResults(false);
    setSelectedAnswer(null);
    setShowHint(false);

    const q = await fetchNextQuestion(latestAccuracy);
    if (!q) { endGame(latestScore); return; }

    setCurrentQuestion(q);
    setQuestionIndex((p) => p + 1);
    setTimeLeft(TIME_LIMIT);
  };

  // ── End game ───────────────────────────────────────────────────────────
  const endGame = (finalScoreOverride) => {
    setGameComplete(true);
    setGameStarted(false);

    const s = finalScoreOverride ?? score;
    const finalPct = Math.round((s / MAX_QUESTIONS) * 100);
    const best = gameProgress.quiz.bestScore || 0;

    updateGameProgress("quiz", {
      level: gameProgress.quiz.level,
      score: finalPct,
      totalPlayed: (gameProgress.quiz.totalPlayed || 0) + 1,
      bestScore: Math.max(best, finalPct),
    });
    addXP(0, "played_game", { game_name: "quiz", score: finalPct });
    if (s === MAX_QUESTIONS) addAchievement("perfect-score");
    if ((gameProgress.quiz.totalPlayed || 0) === 0) addAchievement("first-quiz");
  };

  const useHint = () => {
    if (hintsUsed < HINTS_ALLOWED && !showResults) {
      setShowHint(true);
      setHintsUsed((h) => h + 1);
    }
  };

  const getAnswerStyle = (index) => {
    if (!showResults) {
      return selectedAnswer === index
        ? "bg-amber-200 border-amber-400 scale-95"
        : "bg-white hover:bg-stone-50 border-stone-200 hover:border-stone-300 hover:scale-105";
    }
    if (index === currentQuestion.correct) return "bg-green-100 border-green-400 text-green-800";
    if (selectedAnswer === index) return "bg-red-100 border-red-400 text-red-800";
    return "bg-stone-100 border-stone-200 text-stone-600";
  };

  // ── RL badge — shows current difficulty level during game ──────────────
  const RLBadge = () => {
    if (!rlInfo) return null;
    const diffLabel = { easy: "Easy", medium: "Medium", hard: "Hard" }[rlInfo.action] || rlInfo.action;
    const diffColor = {
      easy: "bg-green-100 text-green-700",
      medium: "bg-amber-100 text-amber-700",
      hard: "bg-red-100 text-red-700",
    }[rlInfo.action] || "bg-stone-100 text-stone-600";
    return (
      <div className="flex items-center gap-2 text-xs mt-1">
        <span className={`px-2 py-0.5 rounded-full font-medium ${diffColor}`}>
          {diffLabel}
        </span>
        <span className="text-stone-400">
          {rlInfo.mode === "explore" ? "🎲 exploring" : "🎯 adapting"}
        </span>
      </div>
    );
  };

  // ── START SCREEN ───────────────────────────────────────────────────────
  if (!gameStarted && !gameComplete) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-white to-stone-50 p-6">
        <div className="max-w-4xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white rounded-3xl shadow-xl border border-stone-200 overflow-hidden"
          >
            <div className="bg-gradient-to-r from-blue-500 to-purple-600 p-8 text-white text-center">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.2 }}
                className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4"
              >
                <Target className="w-10 h-10" />
              </motion.div>
              <h1 className="text-3xl font-bold mb-2">Constitutional Quiz</h1>
              <p className="text-white/80">Test your knowledge about the Indian Constitution!</p>
              <p className="text-white/60 text-xs mt-1">
                Adaptive · Difficulty adjusts to your performance
              </p>
            </div>

            <div className="p-8">
              {loadError && (
                <div className="mb-4 px-4 py-2 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                  ⚠️ {loadError}
                </div>
              )}

              <div className="grid md:grid-cols-3 gap-6 mb-8">
                <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 flex items-center gap-4">
                  <div className="bg-amber-100 p-3 rounded-full">
                    <Clock className="w-6 h-6 text-amber-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold">Time Limit</h3>
                    <p className="text-sm text-stone-500">{TIME_LIMIT}s per question</p>
                  </div>
                </div>
                <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 flex items-center gap-4">
                  <div className="bg-purple-100 p-3 rounded-full">
                    <Zap className="w-6 h-6 text-purple-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold">Adaptive</h3>
                    <p className="text-sm text-stone-500">Questions adjust to you</p>
                  </div>
                </div>
                <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 flex items-center gap-4">
                  <div className="bg-green-100 p-3 rounded-full">
                    <Lightbulb className="w-6 h-6 text-green-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold">Hints</h3>
                    <p className="text-sm text-stone-500">Up to {HINTS_ALLOWED} available</p>
                  </div>
                </div>
              </div>

              {gameProgress.quiz.bestScore !== undefined && (
                <div className="mb-8 p-4 bg-gradient-to-r from-amber-50 to-amber-100 border border-amber-200 rounded-xl">
                  <div className="flex items-center gap-3 mb-2">
                    <Star className="w-5 h-5 text-amber-500 fill-amber-500" />
                    <h3 className="font-semibold text-stone-800">Your Best Score</h3>
                  </div>
                  <div className="text-2xl font-bold text-amber-700">
                    {gameProgress.quiz.bestScore}%
                  </div>
                  <p className="text-sm text-stone-600 mt-1">
                    You've played {gameProgress.quiz.totalPlayed || 0}{" "}
                    {gameProgress.quiz.totalPlayed === 1 ? "time" : "times"}.
                  </p>
                </div>
              )}

              <motion.button
                whileHover={!loadingQuestion ? { scale: 1.02 } : {}}
                whileTap={!loadingQuestion ? { scale: 0.98 } : {}}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-lg font-semibold rounded-xl shadow-lg shadow-blue-200 flex items-center justify-center gap-2 transition"
                onClick={startGame}
                disabled={loadingQuestion}
              >
                {loadingQuestion
                  ? <><Loader2 className="w-5 h-5 animate-spin" /> Loading Question…</>
                  : <>Start Quiz <ArrowRight className="w-5 h-5" /></>
                }
              </motion.button>

              <button
                className="mt-4 w-full py-2 border border-stone-200 text-stone-600 hover:bg-stone-50 rounded-xl flex items-center justify-center gap-2"
                onClick={() => window.history.back()}
              >
                <ChevronLeft className="w-4 h-4" /> Back to Games
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  // ── RESULTS SCREEN ─────────────────────────────────────────────────────
  if (gameComplete) {
    const finalPct = Math.round((score / MAX_QUESTIONS) * 100);
    return (
      <div className="min-h-screen bg-gradient-to-br from-white to-stone-50 p-6">
        <div className="max-w-4xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white rounded-3xl shadow-xl border border-stone-200 overflow-hidden"
          >
            <div className="bg-gradient-to-r from-green-500 to-emerald-600 p-8 text-white text-center">
              <motion.div
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: 0.3, type: "spring" }}
                className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4"
              >
                <Trophy className="w-10 h-10" />
              </motion.div>
              <h1 className="text-3xl font-bold mb-2">Quiz Complete!</h1>
              <p className="text-white/80">Here's how you did</p>
            </div>

            <div className="p-8">
              <div className="grid md:grid-cols-2 gap-6 mb-8">
                <div className="p-6 bg-gradient-to-br from-amber-50 to-amber-100 rounded-xl border border-amber-200 text-center">
                  <h3 className="text-lg text-stone-700 mb-2">Final Score</h3>
                  <div className="text-4xl font-bold text-amber-700">{finalPct}%</div>
                  <p className="mt-2 text-amber-800">{score} correct out of {MAX_QUESTIONS}</p>
                </div>

                <div className="p-6 bg-stone-50 rounded-xl border border-stone-200">
                  <h3 className="text-lg text-stone-700 mb-3">Statistics</h3>
                  <div className="space-y-3">
                    <div className="flex justify-between">
                      <span className="text-stone-600">Best Streak:</span>
                      <span className="font-semibold">{bestStreak} 🔥</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-600">Accuracy:</span>
                      <span className="font-semibold">{(accuracy * 100).toFixed(1)}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-600">Hints Used:</span>
                      <span className="font-semibold">{hintsUsed} of {HINTS_ALLOWED}</span>
                    </div>
                    {rlInfo && (
                      <div className="flex justify-between pt-2 border-t border-stone-200">
                        <span className="text-stone-600">Final difficulty:</span>
                        <span className="font-semibold capitalize">{rlInfo.action}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {score === MAX_QUESTIONS && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5 }}
                  className="mb-6 p-4 bg-gradient-to-r from-purple-50 to-purple-100 border border-purple-200 rounded-xl"
                >
                  <div className="flex items-center gap-3 mb-2">
                    <Award className="w-5 h-5 text-purple-500" />
                    <h3 className="font-semibold text-stone-800">Perfect Score!</h3>
                  </div>
                  <p className="text-sm text-stone-600">
                    You've answered every question correctly. Amazing!
                  </p>
                </motion.div>
              )}

              <div className="flex gap-4">
                <motion.button
                  whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                  className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl shadow-lg shadow-blue-200 flex items-center justify-center gap-2"
                  onClick={startGame}
                >
                  <RotateCcw className="w-5 h-5" /> Play Again
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                  className="flex-1 py-3 bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold rounded-xl border border-stone-300 flex items-center justify-center gap-2"
                  onClick={() => window.history.back()}
                >
                  <ChevronLeft className="w-5 h-5" /> Back to Games
                </motion.button>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  // ── GAME SCREEN ────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gradient-to-br from-white to-stone-50 p-6">
      <div className="max-w-4xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-3xl shadow-xl border border-stone-200 overflow-hidden"
        >
          {/* Progress bar */}
          <div className="h-2 bg-stone-100">
            <motion.div
              className="h-full bg-blue-500"
              animate={{ width: `${((questionIndex + 1) / MAX_QUESTIONS) * 100}%` }}
              transition={{ duration: 0.4 }}
            />
          </div>

          {/* Header */}
          <div className="p-6 border-b border-stone-200">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-xl font-semibold">
                  Question {questionIndex + 1} / {MAX_QUESTIONS}
                  {loadingQuestion && (
                    <Loader2 className="inline w-4 h-4 ml-2 animate-spin text-stone-400" />
                  )}
                </h2>
                <div className="text-sm text-stone-500">
                  {streak >= 3 && (
                    <span className="text-orange-500 font-semibold mr-2">
                      🔥 {streak} streak!
                    </span>
                  )}
                  <RLBadge />
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex gap-1 items-center">
                  <Star className="w-5 h-5 text-amber-500 fill-amber-500" />
                  <span className="font-semibold">{score}</span>
                </div>
                <div className="px-4 py-2 bg-stone-100 rounded-lg flex items-center gap-2">
                  <Clock className="w-5 h-5 text-stone-500" />
                  <span className={`font-mono font-medium ${timeLeft < 5 ? "text-red-600" : "text-stone-700"}`}>
                    {String(timeLeft).padStart(2, "0")}s
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Question */}
          <div className="p-6">
            <div className="mb-6">
              <h3 className="text-xl font-medium text-stone-800 mb-4">
                {currentQuestion?.question}
              </h3>

              {showHint && currentQuestion?.explanation && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg mb-4">
                  <div className="flex items-center gap-2 text-amber-700">
                    <Lightbulb className="w-4 h-4" />
                    <p className="text-sm">
                      Hint: {currentQuestion.explanation.split(".")[0]}.
                    </p>
                  </div>
                </div>
              )}

              {!showHint && !showResults && hintsUsed < HINTS_ALLOWED && (
                <button
                  onClick={useHint}
                  className="mb-4 text-sm text-amber-600 hover:text-amber-700 flex items-center gap-1"
                >
                  <Lightbulb className="w-4 h-4" />
                  Use a hint ({HINTS_ALLOWED - hintsUsed} left)
                </button>
              )}
            </div>

            {/* Options */}
            <div className="space-y-4">
              {currentQuestion?.options.map((option, index) => (
                <motion.button
                  key={index}
                  whileHover={!showResults ? { scale: 1.01 } : {}}
                  whileTap={!showResults ? { scale: 0.98 } : {}}
                  className={`w-full p-4 text-left rounded-xl border transition-all ${getAnswerStyle(index)}`}
                  onClick={() => handleAnswerSelect(index)}
                  disabled={showResults}
                >
                  <div className="flex items-center">
                    <span className="w-6 h-6 rounded-full bg-stone-100 border border-stone-300 flex items-center justify-center text-sm mr-3 shrink-0">
                      {String.fromCharCode(65 + index)}
                    </span>
                    <span>{option}</span>
                    {showResults && index === currentQuestion.correct && (
                      <CheckCircle className="w-5 h-5 text-green-500 ml-auto" />
                    )}
                    {showResults && selectedAnswer === index &&
                      index !== currentQuestion.correct && (
                        <XCircle className="w-5 h-5 text-red-500 ml-auto" />
                      )}
                  </div>
                </motion.button>
              ))}
            </div>

            {/* Explanation */}
            {showResults && currentQuestion?.explanation && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="mt-6 p-4 bg-stone-50 border border-stone-200 rounded-xl"
              >
                <h3 className="font-semibold text-stone-800 mb-2">Explanation:</h3>
                <p className="text-stone-700">{currentQuestion.explanation}</p>
              </motion.div>
            )}

            {/* Live accuracy */}
            {questionIndex > 0 && (
              <div className="mt-4 text-sm text-stone-400 text-right">
                Accuracy: {(accuracy * 100).toFixed(1)}%
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}