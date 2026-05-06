import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  LogIn, UserPlus, Mail, Lock, User, AlertCircle, ArrowRight, Loader2
} from 'lucide-react';
import { useUser } from '../contexts/UserContext';

const API = process.env.REACT_APP_API_URL;

// ── Shared field-level error display ────────────────────────────────────────
function FieldError({ message }) {
  if (!message) return null;
  return (
    <div className="flex items-center mt-1.5 text-red-500 text-xs gap-1">
      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

// ── Input wrapper ────────────────────────────────────────────────────────────
function InputField({ id, type = 'text', placeholder, value, onChange, icon: Icon, error }) {
  return (
    <div className="relative">
      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
        <Icon className="h-4 w-4 text-stone-400" />
      </div>
      <input
        id={id}
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        className={`bg-stone-50 border ${error ? 'border-red-400' : 'border-stone-300'} text-stone-900 text-sm rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 block w-full pl-9 p-3 transition`}
        autoComplete="off"
      />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sign In form
// ─────────────────────────────────────────────────────────────────────────────
function SignInForm({ onSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Please fill in all fields.');
      return;
    }

    setLoading(true);
    try {
      // FastAPI's OAuth2 endpoint expects application/x-www-form-urlencoded
      const tokenRes = await fetch(`${API}/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ username: email.trim(), password }),
      });

      if (!tokenRes.ok) {
        const err = await tokenRes.json().catch(() => ({ detail: 'Invalid credentials.' }));
        throw new Error(err.detail || 'Login failed.');
      }

      const { access_token } = await tokenRes.json();

      // Fetch the user's public profile
      const meRes = await fetch(`${API}/users/me`, {
        headers: { Authorization: `Bearer ${access_token}` },
      });

      if (!meRes.ok) {
        throw new Error('Failed to load user profile.');
      }

      const userPublic = await meRes.json();
      onSuccess(access_token, userPublic);
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      <div>
        <label className="block text-stone-700 mb-1.5 text-sm font-medium" htmlFor="signin-email">
          Email
        </label>
        <InputField
          id="signin-email"
          type="email"
          placeholder="your.email@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          icon={Mail}
        />
      </div>

      <div>
        <label className="block text-stone-700 mb-1.5 text-sm font-medium" htmlFor="signin-password">
          Password
        </label>
        <InputField
          id="signin-password"
          type="password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          icon={Lock}
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 disabled:opacity-60 text-white font-semibold py-3 px-4 rounded-lg transition flex items-center justify-center gap-2"
      >
        {loading ? (
          <><Loader2 className="w-4 h-4 animate-spin" /> Signing in…</>
        ) : (
          <><span>Sign In</span><ArrowRight className="w-4 h-4" /></>
        )}
      </button>
    </form>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sign Up form
// ─────────────────────────────────────────────────────────────────────────────
const AGE_GROUPS = [
  { value: 'child', label: 'Young Learner (8–12)' },
  { value: 'teen', label: 'Student Explorer (13–17)' },
  { value: 'adult', label: 'Legal Scholar (18+)' },
];

function SignUpForm({ onSuccess }) {
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [ageGroup, setAgeGroup] = useState('teen');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const validate = () => {
    const errs = {};
    if (!email.trim()) errs.email = 'Email is required.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = 'Enter a valid email.';
    if (!username.trim()) errs.username = 'Username is required.';
    if (!password) errs.password = 'Password is required.';
    else if (password.length < 8) errs.password = 'At least 8 characters required.';
    return errs;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const errs = validate();
    if (Object.keys(errs).length) { setFieldErrors(errs); return; }
    setFieldErrors({});

    setLoading(true);
    try {
      // 1. Register the user
      const regRes = await fetch(`${API}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          username: username.trim(),
          password,
          ageGroup,
        }),
      });

      if (!regRes.ok) {
        const err = await regRes.json().catch(() => ({ detail: 'Registration failed.' }));
        throw new Error(err.detail || 'Registration failed.');
      }

      // 2. Auto-sign in immediately after registration
      const tokenRes = await fetch(`${API}/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ username: email.trim(), password }),
      });

      if (!tokenRes.ok) throw new Error('Registered successfully, but sign-in failed. Please sign in manually.');

      const { access_token } = await tokenRes.json();

      // 3. Fetch the newly created profile
      const meRes = await fetch(`${API}/users/me`, {
        headers: { Authorization: `Bearer ${access_token}` },
      });
      if (!meRes.ok) throw new Error('Failed to load profile after registration.');

      const userPublic = await meRes.json();
      onSuccess(access_token, userPublic);
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      <div>
        <label className="block text-stone-700 mb-1.5 text-sm font-medium" htmlFor="signup-email">
          Email
        </label>
        <InputField
          id="signup-email"
          type="email"
          placeholder="your.email@example.com"
          value={email}
          onChange={(e) => { setEmail(e.target.value); setFieldErrors(p => ({ ...p, email: '' })); }}
          icon={Mail}
          error={fieldErrors.email}
        />
        <FieldError message={fieldErrors.email} />
      </div>

      <div>
        <label className="block text-stone-700 mb-1.5 text-sm font-medium" htmlFor="signup-username">
          Username
        </label>
        <InputField
          id="signup-username"
          placeholder="Your display name"
          value={username}
          onChange={(e) => { setUsername(e.target.value); setFieldErrors(p => ({ ...p, username: '' })); }}
          icon={User}
          error={fieldErrors.username}
        />
        <FieldError message={fieldErrors.username} />
      </div>

      <div>
        <label className="block text-stone-700 mb-1.5 text-sm font-medium" htmlFor="signup-password">
          Password
        </label>
        <InputField
          id="signup-password"
          type="password"
          placeholder="Min. 8 characters"
          value={password}
          onChange={(e) => { setPassword(e.target.value); setFieldErrors(p => ({ ...p, password: '' })); }}
          icon={Lock}
          error={fieldErrors.password}
        />
        <FieldError message={fieldErrors.password} />
      </div>

      <div>
        <label className="block text-stone-700 mb-1.5 text-sm font-medium">
          Age Group
        </label>
        <div className="grid grid-cols-1 gap-2">
          {AGE_GROUPS.map((g) => (
            <label
              key={g.value}
              className={`flex items-center gap-3 px-4 py-2.5 rounded-lg border cursor-pointer transition ${ageGroup === g.value
                  ? 'border-amber-500 bg-amber-50 text-amber-800'
                  : 'border-stone-300 bg-stone-50 text-stone-700 hover:border-amber-300'
                }`}
            >
              <input
                type="radio"
                name="ageGroup"
                value={g.value}
                checked={ageGroup === g.value}
                onChange={() => setAgeGroup(g.value)}
                className="accent-amber-600"
              />
              <span className="text-sm font-medium">{g.label}</span>
            </label>
          ))}
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 disabled:opacity-60 text-white font-semibold py-3 px-4 rounded-lg transition flex items-center justify-center gap-2"
      >
        {loading ? (
          <><Loader2 className="w-4 h-4 animate-spin" /> Creating account…</>
        ) : (
          <><span>Create Account</span><ArrowRight className="w-4 h-4" /></>
        )}
      </button>
    </form>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Login Page
// ─────────────────────────────────────────────────────────────────────────────
const Login = () => {
  const [tab, setTab] = useState('signin'); // 'signin' | 'signup'
  const { login, setUserProfile } = useUser();
  const navigate = useNavigate();

  const handleSuccess = (token, userPublic) => {
    // Persist auth state in context (and indirectly in localStorage via the effect)
    login(token, userPublic);

    if (userPublic.username) {
      setUserProfile({ name: userPublic.username });
    }

    // If the user already has an age group (from sign-up or previous selection),
    // they can go straight to the dashboard. Otherwise, they need to select one.
    if (!userPublic.ageGroup) {
      navigate('/age-selection');
    } else {
      navigate('/dashboard');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-50 to-stone-100 flex items-center justify-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-600 to-amber-800 px-8 py-8 text-center text-white">
          <div className="w-14 h-14 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-3">
            {tab === 'signin' ? (
              <LogIn className="w-7 h-7 text-white" />
            ) : (
              <UserPlus className="w-7 h-7 text-white" />
            )}
          </div>
          <h1 className="text-2xl font-bold">Game of Law</h1>
          <p className="text-amber-100 text-sm mt-1">
            {tab === 'signin' ? 'Sign in to continue your legal journey' : 'Join and start learning the Constitution'}
          </p>
        </div>

        {/* Tab switcher */}
        <div className="flex border-b border-stone-200">
          {[
            { key: 'signin', label: 'Sign In', Icon: LogIn },
            { key: 'signup', label: 'Sign Up', Icon: UserPlus },
          ].map(({ key, label, Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex-1 py-3 text-sm font-semibold flex items-center justify-center gap-2 transition border-b-2 ${tab === key
                  ? 'border-amber-600 text-amber-700'
                  : 'border-transparent text-stone-500 hover:text-stone-700'
                }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {/* Form area */}
        <div className="px-8 py-6">
          <AnimatePresence mode="wait">
            {tab === 'signin' ? (
              <motion.div
                key="signin"
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 12 }}
                transition={{ duration: 0.2 }}
              >
                <SignInForm onSuccess={handleSuccess} />
              </motion.div>
            ) : (
              <motion.div
                key="signup"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.2 }}
              >
                <SignUpForm onSuccess={handleSuccess} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer hint */}
        <div className="px-8 pb-6 text-center">
          <p className="text-stone-500 text-xs">
            {tab === 'signin' ? (
              <>Don't have an account?{' '}
                <button onClick={() => setTab('signup')} className="text-amber-700 font-semibold hover:underline">
                  Sign Up
                </button>
              </>
            ) : (
              <>Already have an account?{' '}
                <button onClick={() => setTab('signin')} className="text-amber-700 font-semibold hover:underline">
                  Sign In
                </button>
              </>
            )}
          </p>
        </div>
      </motion.div>
    </div>
  );
};

export default Login;