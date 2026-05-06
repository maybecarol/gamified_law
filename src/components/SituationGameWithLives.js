import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle,
  XCircle,
  ArrowRight,
  RotateCcw,
  Star,
  BookOpen,
  Award,
  ChevronLeft,
  Heart,
  HeartCrack,
  Trophy,
  Home,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { useUser } from '../contexts/UserContext';

const API_BASE = process.env.REACT_APP_API_URL;

const FALLBACK_SCENARIOS = {
  child: [
    {
      id: 'school-discrimination',
      title: 'The New Student',
      setting: 'Your school playground',
      character: '🧒',
      description: "A new student, Priya, joins your class. She speaks a different language and follows a different religion. Some students say she can't play with them.",
      situation: "You see Priya sitting alone during lunch break. What do you do?",
      options: [
        { text: 'Ignore her like everyone else', consequence: 'Priya feels sad and excluded from the group.', isCorrect: false, explanation: 'The Constitution says everyone deserves equal treatment regardless of religion or language.', xpGain: 0 },
        { text: 'Go sit with her and be her friend', consequence: 'Priya smiles and you both learn about each other\'s cultures!', isCorrect: true, explanation: 'You showed Unity in Diversity — a core value of the Indian Constitution.', xpGain: 15 },
      ],
      constitutional_concept: 'Article 14 guarantees the right to equality to every person regardless of religion, caste, or language.',
    },
    {
      id: 'child-labour',
      title: 'The Working Child',
      setting: 'A local tea stall near school',
      character: '☕',
      description: 'You notice a young boy, about your age, working at a tea stall instead of going to school.',
      situation: 'You realize this child should be in school. What should you do?',
      options: [
        { text: "It's not your business, just buy your tea", consequence: 'The child continues to miss education and his rights are violated.', isCorrect: false, explanation: 'Ignoring child labour allows a violation of constitutional rights to continue.', xpGain: 0 },
        { text: 'Tell a trusted adult like a teacher or parent to report it', consequence: 'Authorities are informed and the child gets support to go to school.', isCorrect: true, explanation: 'Article 21A guarantees free and compulsory education to all children aged 6-14. Child labour violates this right.', xpGain: 15 },
      ],
      constitutional_concept: 'Article 21A guarantees free and compulsory education to every child between 6 and 14 years of age.',
    },
    {
      id: 'library-access',
      title: 'Library for Everyone',
      setting: 'Your school library',
      character: '📚',
      description: 'The school librarian tells you that only students from certain sections can borrow books from the new shelf.',
      situation: 'Your friend from another section is not allowed to access the new books. What do you do?',
      options: [
        { text: 'Say nothing and enjoy the books yourself', consequence: 'The unfair rule continues and many students miss out.', isCorrect: false, explanation: 'Staying silent about unfair rules goes against the constitutional value of equality.', xpGain: 0 },
        { text: 'Speak to the teacher about the unfair rule', consequence: 'The teacher reviews the rule and opens the library to all students equally.', isCorrect: true, explanation: 'Article 14 guarantees equal treatment to all. Speaking up against discrimination upholds this right.', xpGain: 15 },
      ],
      constitutional_concept: 'Article 14 guarantees every person the right to equality before law and equal protection of laws.',
    },
  ],
  teen: [
    {
      id: 'free-speech-limits',
      title: 'The School Newspaper Dilemma',
      setting: 'Your school editorial office',
      character: '📰',
      description: "You're the editor of your school newspaper. A student wants to publish an article criticizing the administration, but some content includes personal attacks on teachers.",
      situation: 'The principal warns you not to publish. The article has valid concerns but also harmful personal attacks. What do you do?',
      options: [
        { text: 'Publish the article exactly as written to support free speech', consequence: 'The article causes disruption and students use it to disrespect teachers.', isCorrect: false, explanation: 'While free speech is important, it comes with reasonable restrictions to prevent harm under Article 19(2).', xpGain: 0 },
        { text: 'Edit out personal attacks but publish the valid concerns', consequence: 'The article sparks constructive debate and leads to positive changes in school.', isCorrect: true, explanation: 'Article 19(1)(a) protects free speech, but Article 19(2) allows reasonable restrictions to protect dignity.', xpGain: 15 },
      ],
      constitutional_concept: 'Article 19(1)(a) guarantees freedom of speech but Article 19(2) allows reasonable restrictions on it.',
    },
    {
      id: 'online-hate-speech',
      title: 'The Viral Post',
      setting: 'Social media, your phone',
      character: '📱',
      description: 'A post targeting students from a particular religion is going viral in your class group. Friends are sharing it and laughing.',
      situation: 'You feel the post is wrong and hurtful. What do you do?',
      options: [
        { text: "Share it anyway since everyone else is doing it", consequence: 'The hateful content spreads further, hurting students and damaging communal harmony.', isCorrect: false, explanation: 'Spreading hate speech violates constitutional values of fraternity and equality.', xpGain: 0 },
        { text: 'Refuse to share it and report the post to a teacher or the platform', consequence: 'The post is removed and your action encourages others to stand against hate online.', isCorrect: true, explanation: 'The Preamble commits India to fraternity and dignity. Hate speech that promotes enmity is not protected under Article 19.', xpGain: 15 },
      ],
      constitutional_concept: 'The Preamble guarantees dignity and fraternity. Hate speech targeting communities is not protected under Article 19.',
    },
    {
      id: 'gender-sports',
      title: "Girls Can't Play",
      setting: 'Your school sports ground',
      character: '⚽',
      description: "The school is forming a football team but the coach says girls cannot join because 'football is for boys only'.",
      situation: 'Your talented female classmate is denied a chance to try out. What should be done?',
      options: [
        { text: "Accept it since it's just a school tradition", consequence: 'Talented girls continue to be excluded from sports opportunities.', isCorrect: false, explanation: 'Accepting gender-based discrimination normalises unconstitutional behaviour.', xpGain: 0 },
        { text: 'Raise the issue with the principal citing equal opportunity for all students', consequence: 'The principal reviews the policy and opens tryouts to students of all genders.', isCorrect: true, explanation: 'Article 15 prohibits discrimination on grounds of sex. Equal opportunity is a constitutional guarantee.', xpGain: 15 },
      ],
      constitutional_concept: 'Article 15 prohibits discrimination on grounds of sex. Article 16 guarantees equality of opportunity in public institutions.',
    },
  ],
  adult: [
    {
      id: 'workplace-discrimination',
      title: 'The Job Interview',
      setting: 'A corporate office',
      character: '💼',
      description: "During a job interview, the interviewer asks about your marital status and plans to have children, saying they prefer candidates without 'family distractions'.",
      situation: 'You need the job but these questions feel wrong. How do you respond?',
      options: [
        { text: 'Answer all personal questions to improve your chances', consequence: 'You may get the job but the company continues discriminatory practices against others.', isCorrect: false, explanation: 'Answering discriminatory questions validates practices that violate Article 15.', xpGain: 0 },
        { text: 'Politely explain that these questions are irrelevant to your professional qualifications', consequence: 'You assert your rights professionally and steer the interview back to your skills.', isCorrect: true, explanation: 'Article 15 prohibits gender discrimination. POSH Act and Equal Remuneration Act protect against discriminatory hiring.', xpGain: 15 },
      ],
      constitutional_concept: 'Article 15 prohibits discrimination on grounds of sex. Workplace gender discrimination also violates the POSH Act and Equal Remuneration Act.',
    },
    {
      id: 'police-arrest',
      title: 'The Midnight Arrest',
      setting: 'Your home, late at night',
      character: '👮',
      description: 'Police officers arrive at midnight and want to arrest your neighbour without showing any warrant or explaining the reason for arrest.',
      situation: "Your neighbour is scared and doesn't know their rights. What do you advise?",
      options: [
        { text: 'Tell them to go quietly to avoid making things worse', consequence: 'Your neighbour is detained without knowing the charges, potentially held illegally.', isCorrect: false, explanation: 'Surrendering rights without question allows arbitrary arrest and illegal detention.', xpGain: 0 },
        { text: 'Advise them to ask for the arrest warrant, know the reason, and contact a lawyer immediately', consequence: 'Your neighbour asserts their constitutional rights and the police follow due procedure.', isCorrect: true, explanation: 'Article 22 protects against arbitrary arrest. Every arrested person has the right to know the reason, consult a lawyer, and appear before a magistrate within 24 hours.', xpGain: 15 },
      ],
      constitutional_concept: 'Article 22 protects against arbitrary arrest and gives every arrested person the right to know charges, consult a lawyer, and appear before a magistrate within 24 hours.',
    },
    {
      id: 'pil-environment',
      title: 'The Polluted River',
      setting: 'A river in your town',
      character: '🏭',
      description: 'A factory is illegally dumping waste into the river your community depends on for drinking water. Local authorities are unresponsive despite multiple complaints.',
      situation: 'The pollution is making people sick. Official channels have failed. What can be done?',
      options: [
        { text: "Give up since the authorities aren't listening", consequence: 'Pollution continues, health deteriorates, and the factory faces no accountability.', isCorrect: false, explanation: 'Giving up allows environmental rights violations to continue harming the entire community.', xpGain: 0 },
        { text: 'File a Public Interest Litigation (PIL) in the High Court or Supreme Court', consequence: 'The court orders an investigation and directs the factory to stop polluting immediately.', isCorrect: true, explanation: 'Article 21 includes the right to a clean environment. Any citizen can file a PIL under Articles 32 or 226 to enforce fundamental rights.', xpGain: 15 },
      ],
      constitutional_concept: 'Article 21 includes the right to a clean environment. PIL under Article 32 or 226 allows any citizen to approach courts to enforce fundamental rights.',
    },
  ],
};

function shuffleArray(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function fetchScenarios(ageGroup) {
  const response = await fetch(`${API_BASE}/ai/scenarios`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ age_group: ageGroup }),
  });
  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Backend error ${response.status}: ${err}`);
  }
  const data = await response.json();
  if (!Array.isArray(data.scenarios) || data.scenarios.length === 0) {
    throw new Error('Invalid response from backend');
  }
  return data.scenarios;
}

function LoadingScreen({ message }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-4 bg-amber-50">
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <div style={{ fontSize: '3rem', marginBottom: 16, animation: 'spin 1.2s linear infinite' }}>⚖️</div>
      <p className="mt-2 text-lg font-semibold text-amber-800">{message}</p>
      <p className="mt-1 text-sm text-amber-600">Generating constitutional scenarios </p>
    </div>
  );
}

function HeartsDisplay({ lives, max = 3 }) {
  return (
    <div className="flex items-center">
      {[...Array(lives)].map((_, i) => (
        <Heart key={`full-${i}`} className="w-6 h-6 mr-1 text-red-500" fill="#ef4444" />
      ))}
      {[...Array(max - lives)].map((_, i) => (
        <HeartCrack key={`empty-${i}`} className="w-6 h-6 mr-1 text-gray-400" />
      ))}
    </div>
  );
}

const SituationGameWithLives = () => {
  const { user, addXP, updateGameProgress, addAchievement } = useUser();
  const ageGroup = user?.ageGroup || 'teen';

  // Game state
  const [currentScenarioIndex, setCurrentScenarioIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [showExplanation, setShowExplanation] = useState(false);
  const [score, setScore] = useState(0);
  const [gameScenarios, setGameScenarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMessage, setLoadingMessage] = useState('Consulting the Constitution…');
  const [gameOver, setGameOver] = useState(false);
  const [error, setError] = useState(null);
  const [aiGenerated, setAiGenerated] = useState(false);

  // Lives
  const [lives, setLives] = useState(3);

  // Stats
  const [correctAnswers, setCorrectAnswers] = useState(0);
  const [totalQuestions, setTotalQuestions] = useState(0);

  // ── Load scenarios from backend ───────────────────────────────────────────
  const loadScenarios = async (group) => {
    setLoading(true);
    setError(null);
    setAiGenerated(false);

    const msgs = ['Consulting the Constitution…', 'Crafting your scenarios…', 'Almost ready…'];
    let mi = 0;
    setLoadingMessage(msgs[0]);
    const iv = setInterval(() => {
      mi = (mi + 1) % msgs.length;
      setLoadingMessage(msgs[mi]);
    }, 1300);

    try {
      const scenarios = await fetchScenarios(group);
      clearInterval(iv);
      const shuffled = shuffleArray(scenarios).slice(0, 10);
      setGameScenarios(shuffled);
      setTotalQuestions(shuffled.length);
      setAiGenerated(true);
    } catch (err) {
      clearInterval(iv);
      console.warn('Backend unavailable, using fallback:', err.message);
      const fallback = shuffleArray([...(FALLBACK_SCENARIOS[group] || FALLBACK_SCENARIOS.teen)]).slice(0, 10);
      setGameScenarios(fallback);
      setTotalQuestions(fallback.length);
      setError('Backend unavailable — using built-in constitutional scenarios.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadScenarios(ageGroup);
  }, [ageGroup]);

  // ── Handle option selection ───────────────────────────────────────────────
  const handleOptionClick = (option) => {
    if (selectedOption) return;
    setSelectedOption(option);
    setShowExplanation(true);

    if (option.isCorrect) {
      const xp = option.xpGain || 15;
      setScore((s) => s + xp);
      setCorrectAnswers((c) => c + 1);
    } else {
      const newLives = lives - 1;
      setLives(newLives);
      if (newLives <= 0) {
        setTimeout(() => handleGameOver(true), 1500);
      }
    }
  };

  // ── Next scenario ─────────────────────────────────────────────────────────
  const nextScenario = () => {
    setSelectedOption(null);
    setShowExplanation(false);
    if (currentScenarioIndex >= gameScenarios.length - 1) {
      handleGameOver(false);
    } else {
      setCurrentScenarioIndex((i) => i + 1);
    }
  };

  // ── Game over ─────────────────────────────────────────────────────────────
  const handleGameOver = (ranOutOfLives = false) => {
    const finalScore = Math.round((correctAnswers / totalQuestions) * 100);
    updateGameProgress?.('situationGame', { score: finalScore, correctAnswers, totalQuestions, xpGained: score });
    addXP?.(score);
    if (finalScore === 100) addAchievement?.('constitutional-expert');
    else if (finalScore >= 80) addAchievement?.('rights-defender');
    setGameOver(true);
  };

  // ── Restart ───────────────────────────────────────────────────────────────
  const restartGame = () => {
    setCurrentScenarioIndex(0);
    setSelectedOption(null);
    setShowExplanation(false);
    setScore(0);
    setLives(3);
    setCorrectAnswers(0);
    setGameOver(false);
    loadScenarios(ageGroup);
  };

  if (loading) return <LoadingScreen message={loadingMessage} />;

  if (gameOver) {
    const finalScore = totalQuestions > 0 ? Math.round((correctAnswers / totalQuestions) * 100) : 0;
    const { msg, color } =
      finalScore === 100 ? { msg: 'Constitutional Expert! Perfect score! 🏆', color: 'text-yellow-700' } :
        finalScore >= 80 ? { msg: 'Rights Defender! Great understanding of constitutional principles! 🌟', color: 'text-blue-700' } :
          finalScore >= 60 ? { msg: "Legal Learner! You're on your way to understanding the Constitution! 👍", color: 'text-green-700' } :
            { msg: 'Constitution Novice. Keep learning about your rights! 📚', color: 'text-amber-700' };

    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="flex flex-col items-center justify-center min-h-screen p-4 bg-amber-50"
      >
        <div className="w-full max-w-2xl p-6 bg-white rounded-xl shadow-lg">
          <h1 className="flex items-center justify-center mb-2 text-3xl font-bold text-amber-800">
            <Trophy className="mr-2 text-amber-600" />
            Game Complete!
          </h1>
          <p className={`text-center mb-6 ${color} font-medium`}>{msg}</p>

          {/* AI Badge */}
          {aiGenerated && (
            <div className="flex items-center justify-center gap-2 mb-4 px-4 py-2 bg-amber-50 border border-amber-200 rounded-full w-fit mx-auto">
              <Sparkles className="w-4 h-4 text-amber-600" />
              <span className="text-xs font-semibold text-amber-700">AI-Generated Scenarios</span>
            </div>
          )}

          <div className="p-4 mb-6 bg-amber-100 rounded-lg">
            <h2 className="mb-4 text-xl font-semibold text-center text-amber-800">Constitutional Challenge Results</h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col items-center p-3 bg-white rounded-lg">
                <p className="text-sm text-amber-600">Final Score</p>
                <p className="text-3xl font-bold text-amber-800">{finalScore}%</p>
              </div>
              <div className="flex flex-col items-center p-3 bg-white rounded-lg">
                <p className="text-sm text-amber-600">XP Earned</p>
                <p className="text-3xl font-bold text-amber-800">{score}</p>
              </div>
              <div className="flex flex-col items-center p-3 bg-white rounded-lg">
                <p className="text-sm text-amber-600">Correct Answers</p>
                <p className="text-3xl font-bold text-amber-800">{correctAnswers}/{totalQuestions}</p>
              </div>
              <div className="flex flex-col items-center p-3 bg-white rounded-lg">
                <p className="text-sm text-amber-600">Hearts Remaining</p>
                <HeartsDisplay lives={lives} />
              </div>
            </div>
            <div className="mt-4 p-3 bg-white rounded-lg">
              <p className="text-center text-amber-600 font-semibold">Constitutional Learning Progress</p>
              <div className="w-full bg-amber-200 rounded-full h-4 mt-2">
                <div className="bg-amber-600 h-4 rounded-full transition-all" style={{ width: `${finalScore}%` }} />
              </div>
            </div>
          </div>

          {finalScore === 100 && (
            <div className="p-4 mb-4 text-center bg-yellow-100 rounded-lg">
              <Award className="inline-block w-8 h-8 mb-2 text-yellow-600" />
              <h3 className="text-lg font-semibold text-yellow-800">Achievement Unlocked!</h3>
              <p className="text-yellow-700">Constitutional Expert</p>
            </div>
          )}
          {finalScore >= 80 && finalScore < 100 && (
            <div className="p-4 mb-4 text-center bg-blue-100 rounded-lg">
              <Award className="inline-block w-8 h-8 mb-2 text-blue-600" />
              <h3 className="text-lg font-semibold text-blue-800">Achievement Unlocked!</h3>
              <p className="text-blue-700">Rights Defender</p>
            </div>
          )}

          <div className="flex justify-center space-x-4 mt-4">
            <button onClick={restartGame} className="flex items-center px-6 py-2 text-white transition-colors rounded-lg bg-amber-600 hover:bg-amber-700">
              <RotateCcw className="w-5 h-5 mr-2" />
              Play Again (New AI Scenarios)
            </button>
            <button onClick={() => window.location.href = '/dashboard'} className="flex items-center px-6 py-2 text-white transition-colors rounded-lg bg-stone-600 hover:bg-stone-700">
              <Home className="w-5 h-5 mr-2" />
              Dashboard
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  const currentScenario = gameScenarios[currentScenarioIndex];
  if (!currentScenario) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-4 bg-amber-50">
        <div className="p-6 bg-white rounded-xl shadow-lg text-center">
          <AlertCircle className="w-16 h-16 mx-auto text-amber-600" />
          <h1 className="mt-4 text-2xl font-bold text-amber-800">No Scenarios Found</h1>
          <p className="mt-2 text-amber-600">We couldn't load scenarios. Please try again.</p>
          <button onClick={restartGame} className="mt-6 flex items-center mx-auto px-6 py-2 text-white rounded-lg bg-amber-600 hover:bg-amber-700">
            <RotateCcw className="w-5 h-5 mr-2" />
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex flex-col items-center justify-center min-h-screen p-4 bg-amber-50"
    >
      {/* Back button */}
      <div className="absolute top-4 left-4">
        <button
          onClick={() => window.location.href = '/games'}
          className="flex items-center px-3 py-1 text-white bg-stone-700 rounded-full hover:bg-stone-800"
        >
          <ChevronLeft className="w-5 h-5 mr-1" />
          Back
        </button>
      </div>

      {/* Top-right HUD */}
      <div className="absolute top-4 right-4 flex items-center gap-3">
        {aiGenerated && (
          <div className="flex items-center gap-1 px-2 py-1 bg-amber-100 border border-amber-300 rounded-full">
            <Sparkles className="w-3 h-3 text-amber-600" />
            <span className="text-xs font-semibold text-amber-700">AI</span>
          </div>
        )}
        <div className="px-3 py-1 flex items-center bg-amber-600 text-white rounded-full">
          <Trophy className="w-5 h-5 mr-1" />
          <span className="font-semibold">{score} pts</span>
        </div>
        <HeartsDisplay lives={lives} />
      </div>

      {/* Progress */}
      <div className="absolute top-14 right-4 flex items-center gap-2">
        <span className="px-3 py-1 text-sm text-white bg-amber-700 rounded-full">
          Scenario {currentScenarioIndex + 1}/{gameScenarios.length}
        </span>
        <span className="px-3 py-1 text-sm text-white bg-green-700 rounded-full">
          Correct: {correctAnswers}/{currentScenarioIndex + (selectedOption?.isCorrect ? 1 : 0)}
        </span>
      </div>

      {/* Error banner */}
      {error && (
        <div className="absolute top-24 right-4 max-w-xs px-3 py-2 bg-yellow-50 border border-yellow-300 rounded-lg text-xs text-yellow-800">
          ⚠️ {error}
        </div>
      )}

      {/* Progress bar */}
      <div className="absolute top-28 left-0 right-0 px-4">
        <div className="w-full bg-amber-200 rounded-full h-1.5 mt-1">
          <div
            className="bg-amber-600 h-1.5 rounded-full transition-all"
            style={{ width: `${((currentScenarioIndex) / gameScenarios.length) * 100}%` }}
          />
        </div>
      </div>

      {/* Main card */}
      <div className="w-full max-w-4xl p-6 mt-20 bg-white rounded-xl shadow-lg">
        <h2 className="mb-4 text-2xl font-bold text-center text-amber-800">
          {currentScenario.title}
        </h2>

        <div className="p-4 mb-6 bg-amber-50 rounded-lg">
          {/* Setting */}
          <p className="mb-2 text-sm text-amber-700">
            <span className="font-medium mr-2">Setting:</span>
            {typeof currentScenario.setting === 'string'
              ? currentScenario.setting
              : currentScenario.setting?.location || ''}
          </p>

          {/* Character + Description */}
          <div className="flex items-start mb-4">
            <div className="flex-shrink-0 mr-3 text-3xl">
              {typeof currentScenario.character === 'string'
                ? currentScenario.character
                : currentScenario.character?.avatar || '👤'}
            </div>
            <p className="text-amber-900 leading-relaxed">
              {currentScenario.story || currentScenario.description}
            </p>
          </div>

          {/* Situation */}
          <div className="p-3 bg-amber-100 rounded-lg mb-3">
            <p className="text-amber-800 font-medium">{currentScenario.situation}</p>
          </div>

          {/* Challenge if present */}
          {currentScenario.challenge && (
            <div className="p-3 bg-amber-200 rounded-lg">
              <p className="font-medium text-amber-900">{currentScenario.challenge}</p>
            </div>
          )}
        </div>

        {/* Options */}
        <div className="space-y-3">
          {(currentScenario.options || []).map((option, index) => (
            <motion.button
              key={index}
              onClick={() => !selectedOption && handleOptionClick(option)}
              className={`w-full p-4 text-left rounded-lg transition-colors border ${selectedOption === option
                  ? option.isCorrect
                    ? 'border-green-500 bg-green-50'
                    : 'border-red-500 bg-red-50'
                  : selectedOption
                    ? 'border-stone-300 bg-stone-50 opacity-70'
                    : 'border-amber-300 bg-amber-50 hover:bg-amber-100'
                }`}
              whileHover={!selectedOption ? { scale: 1.01 } : {}}
              whileTap={!selectedOption ? { scale: 0.99 } : {}}
              disabled={!!selectedOption}
            >
              <div className="flex items-start">
                <div className="flex-shrink-0 mr-3 mt-0.5">
                  {selectedOption === option && (
                    option.isCorrect
                      ? <CheckCircle className="w-6 h-6 text-green-600" />
                      : <XCircle className="w-6 h-6 text-red-600" />
                  )}
                  {!selectedOption && (
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-200 text-amber-800 font-bold text-sm">
                      {String.fromCharCode(65 + index)}
                    </span>
                  )}
                </div>
                <p className="font-medium">{option.text}</p>
              </div>
            </motion.button>
          ))}
        </div>

        {/* Explanation panel */}
        <AnimatePresence>
          {showExplanation && selectedOption && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.3 }}
              className={`mt-6 p-4 rounded-lg ${selectedOption.isCorrect ? 'bg-green-100' : 'bg-red-100'}`}
            >
              <div className="flex items-start">
                <div className="flex-shrink-0 mr-3">
                  {selectedOption.isCorrect
                    ? <CheckCircle className="w-6 h-6 text-green-600" />
                    : <XCircle className="w-6 h-6 text-red-600" />}
                </div>
                <div className="flex-1">
                  <p className={`font-medium ${selectedOption.isCorrect ? 'text-green-800' : 'text-red-800'}`}>
                    {selectedOption.consequence}
                  </p>
                  <p className={`mt-2 ${selectedOption.isCorrect ? 'text-green-700' : 'text-red-700'}`}>
                    {selectedOption.explanation}
                  </p>
                  {selectedOption.isCorrect && (
                    <div className="flex items-center mt-2 text-amber-700">
                      <Star className="w-5 h-5 mr-1 text-yellow-500" />
                      <span>+{selectedOption.xpGain || 15} XP gained!</span>
                    </div>
                  )}

                  {/* Constitutional concept */}
                  {currentScenario.constitutional_concept && selectedOption.isCorrect && (
                    <div className="flex items-start mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                      <BookOpen className="w-5 h-5 mr-2 text-blue-700 mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-blue-800 font-semibold text-sm">Constitutional Learning:</p>
                        <p className="text-blue-700 text-sm mt-0.5">{currentScenario.constitutional_concept}</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end mt-4">
                <button
                  onClick={nextScenario}
                  className="flex items-center px-4 py-2 text-white transition-colors rounded-md bg-amber-600 hover:bg-amber-700"
                >
                  {currentScenarioIndex >= gameScenarios.length - 1 ? 'See Results' : 'Next Scenario'}
                  <ArrowRight className="w-5 h-5 ml-2" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
};

export default SituationGameWithLives;