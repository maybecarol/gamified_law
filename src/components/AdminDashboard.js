import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck, LogOut, Brain, BookOpen, Users,
  Plus, Pencil, Trash2, ChevronDown, ChevronUp,
  AlertCircle, CheckCircle, X, Loader, Search,
  BarChart2, Flame, Star,
} from 'lucide-react';
import { useUser } from '../contexts/UserContext';

const API = process.env.REACT_APP_API_URL;

// ── Reusable helpers ──────────────────────────────────────────────────────────

function Toast({ message, type, onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3500);
    return () => clearTimeout(t);
  }, []);
  const colors = type === 'success'
    ? 'bg-green-900/80 border-green-700 text-green-300'
    : 'bg-red-900/80 border-red-700 text-red-300';
  return (
    <motion.div
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -16 }}
      className={`fixed top-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-xl border text-sm shadow-xl ${colors}`}
    >
      {type === 'success' ? <CheckCircle className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
      <span>{message}</span>
      <button onClick={onClose}><X className="w-4 h-4 opacity-60 hover:opacity-100" /></button>
    </motion.div>
  );
}

function ConfirmModal({ message, onConfirm, onCancel }) {
  return (
    <div className="fixed inset-0 z-40 bg-black/60 flex items-center justify-center px-4">
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-stone-800 border border-stone-700 rounded-2xl p-6 max-w-sm w-full shadow-2xl"
      >
        <p className="text-white text-sm mb-6">{message}</p>
        <div className="flex gap-3">
          <button onClick={onCancel} className="flex-1 py-2 rounded-lg border border-stone-600 text-stone-300 text-sm hover:bg-stone-700 transition">Cancel</button>
          <button onClick={onConfirm} className="flex-1 py-2 rounded-lg bg-red-700 hover:bg-red-600 text-white text-sm font-semibold transition">Delete</button>
        </div>
      </motion.div>
    </div>
  );
}

// ── Tab: Quiz Questions ───────────────────────────────────────────────────────

const CATEGORIES = [
  'Constitution Basics',
  'Preamble',
  'Fundamental Rights',
  'DPSP',
  'Parliament',
  'Judiciary',
  'Amendments',
  'Emergency',
  'Citizenship'
];

const emptyQuestion = () => ({
  question: '', category: CATEGORIES[0],
  options: ['', '', '', ''], correct: 0,
});

function QuizTab({ token, showToast }) {
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('All');
  const [form, setForm] = useState(emptyQuestion());
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [saving, setSaving] = useState(false);

  const fetchQuestions = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/admin/questions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) setQuestions(await res.json());
    } catch { showToast('Failed to load questions.', 'error'); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchQuestions(); }, []);

  const filtered = questions.filter(q => {
    const matchCat = filterCat === 'All' || q.category === filterCat;
    const matchSearch = q.question.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const openAdd = () => { setForm(emptyQuestion()); setEditingId(null); setShowForm(true); };
  const openEdit = (q) => {
    setForm({ question: q.question, category: q.category, options: [...q.options], correct: q.correct });
    setEditingId(q.id);
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.question.trim() || form.options.some(o => !o.trim())) {
      showToast('Fill in the question and all 4 options.', 'error'); return;
    }
    setSaving(true);
    try {
      const method = editingId ? 'PUT' : 'POST';
      const url = editingId ? `${API}/admin/questions/${editingId}` : `${API}/admin/questions`;
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error();
      showToast(editingId ? 'Question updated.' : 'Question added.', 'success');
      setShowForm(false);
      fetchQuestions();
    } catch { showToast('Failed to save question.', 'error'); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id) => {
    try {
      const res = await fetch(`${API}/admin/questions/${id}`, {
        method: 'DELETE', headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error();
      showToast('Question deleted.', 'success');
      setQuestions(prev => prev.filter(q => q.id !== id));
    } catch { showToast('Failed to delete question.', 'error'); }
    finally { setDeleteTarget(null); }
  };

  return (
    <div>
      {deleteTarget && (
        <ConfirmModal
          message="Are you sure you want to delete this question? This cannot be undone."
          onConfirm={() => handleDelete(deleteTarget)}
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      {/* Toolbar */}
      <div className="flex flex-wrap gap-3 mb-6">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-500" />
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search questions…"
            className="w-full bg-stone-700 border border-stone-600 text-white text-sm rounded-lg pl-9 pr-3 py-2 focus:ring-amber-500 focus:border-amber-500 placeholder-stone-500"
          />
        </div>
        <select
          value={filterCat} onChange={e => setFilterCat(e.target.value)}
          className="bg-stone-700 border border-stone-600 text-white text-sm rounded-lg px-3 py-2 focus:ring-amber-500 focus:border-amber-500"
        >
          <option>All</option>
          {CATEGORIES.map(c => <option key={c}>{c}</option>)}
        </select>
        <button
          onClick={openAdd}
          className="flex items-center gap-2 bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold px-4 py-2 rounded-lg transition"
        >
          <Plus className="w-4 h-4" /> Add Question
        </button>
      </div>

      {/* Form */}
      <AnimatePresence>
        {showForm && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="bg-stone-700 border border-stone-600 rounded-xl p-5 mb-6">
              <h3 className="text-white font-semibold mb-4">{editingId ? 'Edit Question' : 'New Question'}</h3>
              <div className="space-y-3">
                <textarea
                  rows={2}
                  value={form.question}
                  onChange={e => setForm(f => ({ ...f, question: e.target.value }))}
                  placeholder="Question text…"
                  className="w-full bg-stone-800 border border-stone-600 text-white text-sm rounded-lg p-3 resize-none focus:ring-amber-500 focus:border-amber-500 placeholder-stone-500"
                />
                <select
                  value={form.category}
                  onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                  className="bg-stone-800 border border-stone-600 text-white text-sm rounded-lg px-3 py-2 w-full focus:ring-amber-500 focus:border-amber-500"
                >
                  {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                </select>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {form.options.map((opt, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="correct"
                        checked={form.correct === i}
                        onChange={() => setForm(f => ({ ...f, correct: i }))}
                        className="accent-amber-500"
                        title="Mark as correct answer"
                      />
                      <input
                        value={opt}
                        onChange={e => {
                          const opts = [...form.options];
                          opts[i] = e.target.value;
                          setForm(f => ({ ...f, options: opts }));
                        }}
                        placeholder={`Option ${String.fromCharCode(65 + i)}`}
                        className="flex-1 bg-stone-800 border border-stone-600 text-white text-sm rounded-lg px-3 py-2 focus:ring-amber-500 focus:border-amber-500 placeholder-stone-500"
                      />
                    </div>
                  ))}
                </div>
                <p className="text-stone-400 text-xs">Select the radio button next to the correct answer.</p>
                <div className="flex gap-3 pt-1">
                  <button onClick={handleSave} disabled={saving}
                    className="flex items-center gap-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-sm font-semibold px-4 py-2 rounded-lg transition">
                    {saving ? <Loader className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                    {editingId ? 'Save Changes' : 'Add Question'}
                  </button>
                  <button onClick={() => setShowForm(false)} className="text-stone-400 text-sm hover:text-white transition px-2">Cancel</button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* List */}
      {loading ? (
        <div className="flex justify-center py-16"><Loader className="w-6 h-6 text-amber-500 animate-spin" /></div>
      ) : filtered.length === 0 ? (
        <p className="text-center text-stone-500 py-16 text-sm">No questions found.</p>
      ) : (
        <div className="space-y-3">
          {filtered.map((q, idx) => (
            <motion.div key={q.id || idx} layout
              className="bg-stone-700 border border-stone-600 rounded-xl px-4 py-3 flex items-start gap-4"
            >
              <div className="flex-1 min-w-0">
                <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded mb-1">{q.category}</span>
                <p className="text-white text-sm leading-snug">{q.question}</p>
                <p className="text-stone-400 text-xs mt-1">
                  Correct: <span className="text-green-400 font-medium">{q.options?.[q.correct]}</span>
                </p>
              </div>
              <div className="flex gap-2 shrink-0 pt-1">
                <button onClick={() => openEdit(q)} className="text-stone-400 hover:text-amber-400 transition" title="Edit">
                  <Pencil className="w-4 h-4" />
                </button>
                <button onClick={() => setDeleteTarget(q.id)} className="text-stone-400 hover:text-red-400 transition" title="Delete">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Tab: Modules (Chapters) ───────────────────────────────────────────────────

const emptyModule = () => ({ title: '', description: '', order: 1, content: '' });

function ModulesTab({ token, showToast }) {
  const [modules, setModules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyModule());
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [saving, setSaving] = useState(false);

  const fetchModules = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/admin/modules`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) setModules(await res.json());
    } catch { showToast('Failed to load modules.', 'error'); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchModules(); }, []);

  const openAdd = () => { setForm(emptyModule()); setEditingId(null); setShowForm(true); };
  const openEdit = (m) => {
    setForm({ title: m.title, description: m.description, order: m.order, content: m.content || '' });
    setEditingId(m.id);
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.title.trim()) { showToast('Module title is required.', 'error'); return; }
    setSaving(true);
    try {
      const method = editingId ? 'PUT' : 'POST';
      const url = editingId ? `${API}/admin/modules/${editingId}` : `${API}/admin/modules`;
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error();
      showToast(editingId ? 'Module updated.' : 'Module added.', 'success');
      setShowForm(false);
      fetchModules();
    } catch { showToast('Failed to save module.', 'error'); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id) => {
    try {
      const res = await fetch(`${API}/admin/modules/${id}`, {
        method: 'DELETE', headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error();
      showToast('Module deleted.', 'success');
      setModules(prev => prev.filter(m => m.id !== id));
    } catch { showToast('Failed to delete module.', 'error'); }
    finally { setDeleteTarget(null); }
  };

  return (
    <div>
      {deleteTarget && (
        <ConfirmModal
          message="Delete this module? All associated content will be removed."
          onConfirm={() => handleDelete(deleteTarget)}
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      <div className="flex justify-end mb-6">
        <button onClick={openAdd}
          className="flex items-center gap-2 bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold px-4 py-2 rounded-lg transition">
          <Plus className="w-4 h-4" /> Add Module
        </button>
      </div>

      {/* Form */}
      <AnimatePresence>
        {showForm && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="bg-stone-700 border border-stone-600 rounded-xl p-5 mb-6">
              <h3 className="text-white font-semibold mb-4">{editingId ? 'Edit Module' : 'New Module'}</h3>
              <div className="space-y-3">
                <input
                  value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                  placeholder="Module title (e.g. Fundamental Rights)"
                  className="w-full bg-stone-800 border border-stone-600 text-white text-sm rounded-lg px-3 py-2 focus:ring-amber-500 focus:border-amber-500 placeholder-stone-500"
                />
                <input
                  value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                  placeholder="Short description shown on the modules page"
                  className="w-full bg-stone-800 border border-stone-600 text-white text-sm rounded-lg px-3 py-2 focus:ring-amber-500 focus:border-amber-500 placeholder-stone-500"
                />
                <div className="flex items-center gap-3">
                  <label className="text-stone-300 text-sm">Order</label>
                  <input
                    type="number" min={1} value={form.order}
                    onChange={e => setForm(f => ({ ...f, order: Number(e.target.value) }))}
                    className="w-20 bg-stone-800 border border-stone-600 text-white text-sm rounded-lg px-3 py-2 focus:ring-amber-500 focus:border-amber-500"
                  />
                </div>
                <textarea
                  rows={5} value={form.content}
                  onChange={e => setForm(f => ({ ...f, content: e.target.value }))}
                  placeholder="Module content / lesson notes (markdown supported)…"
                  className="w-full bg-stone-800 border border-stone-600 text-white text-sm rounded-lg p-3 resize-y focus:ring-amber-500 focus:border-amber-500 placeholder-stone-500"
                />
                <div className="flex gap-3 pt-1">
                  <button onClick={handleSave} disabled={saving}
                    className="flex items-center gap-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-sm font-semibold px-4 py-2 rounded-lg transition">
                    {saving ? <Loader className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                    {editingId ? 'Save Changes' : 'Add Module'}
                  </button>
                  <button onClick={() => setShowForm(false)} className="text-stone-400 text-sm hover:text-white transition px-2">Cancel</button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* List */}
      {loading ? (
        <div className="flex justify-center py-16"><Loader className="w-6 h-6 text-amber-500 animate-spin" /></div>
      ) : modules.length === 0 ? (
        <p className="text-center text-stone-500 py-16 text-sm">No modules yet. Add your first one!</p>
      ) : (
        <div className="space-y-3">
          {modules.sort((a, b) => a.order - b.order).map((m, idx) => (
            <motion.div key={m.id || idx} layout className="bg-stone-700 border border-stone-600 rounded-xl overflow-hidden">
              <div className="flex items-center gap-3 px-4 py-3">
                <span className="w-7 h-7 rounded-full bg-amber-600/20 text-amber-400 text-xs font-bold flex items-center justify-center shrink-0">
                  {m.order}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-white text-sm font-semibold truncate">{m.title}</p>
                  <p className="text-stone-400 text-xs truncate">{m.description}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button onClick={() => setExpandedId(expandedId === m.id ? null : m.id)}
                    className="text-stone-400 hover:text-white transition" title="Preview content">
                    {expandedId === m.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  <button onClick={() => openEdit(m)} className="text-stone-400 hover:text-amber-400 transition" title="Edit">
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button onClick={() => setDeleteTarget(m.id)} className="text-stone-400 hover:text-red-400 transition" title="Delete">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <AnimatePresence>
                {expandedId === m.id && m.content && (
                  <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                    <pre className="px-5 pb-4 text-stone-300 text-xs whitespace-pre-wrap font-mono border-t border-stone-600 pt-3">
                      {m.content}
                    </pre>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Tab: User Stats ───────────────────────────────────────────────────────────

function UserStatsTab({ token, showToast }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const fetch_ = async () => {
      setLoading(true);
      try {
        const res = await fetch(`${API}/admin/users`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) setUsers(await res.json());
      } catch { showToast('Failed to load user stats.', 'error'); }
      finally { setLoading(false); }
    };
    fetch_();
  }, []);

  const filtered = users.filter(u =>
    u.name?.toLowerCase().includes(search.toLowerCase()) ||
    u.email?.toLowerCase().includes(search.toLowerCase())
  );

  const totalXP = users.reduce((s, u) => s + (u.total_xp || 0), 0);
  const avgXP = users.length ? Math.round(totalXP / users.length) : 0;
  const topStreak = users.reduce((max, u) => Math.max(max, u.streak_count || 0), 0);

  return (
    <div>
      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: 'Total users', value: users.length, icon: Users, color: 'text-amber-400' },
          { label: 'Total XP', value: totalXP, icon: Star, color: 'text-yellow-400' },
          { label: 'Avg XP / user', value: avgXP, icon: BarChart2, color: 'text-orange-400' },
          { label: 'Top streak', value: topStreak, icon: Flame, color: 'text-red-400' },
        ].map((s, i) => (
          <div key={i} className="bg-stone-700 border border-stone-600 rounded-xl p-4">
            <s.icon className={`w-5 h-5 ${s.color} mb-2`} />
            <p className="text-white text-xl font-black">{s.value.toLocaleString()}</p>
            <p className="text-stone-400 text-xs mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-500" />
        <input
          value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search by name or email…"
          className="w-full bg-stone-700 border border-stone-600 text-white text-sm rounded-lg pl-9 pr-3 py-2 focus:ring-amber-500 focus:border-amber-500 placeholder-stone-500"
        />
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex justify-center py-16"><Loader className="w-6 h-6 text-amber-500 animate-spin" /></div>
      ) : filtered.length === 0 ? (
        <p className="text-center text-stone-500 py-16 text-sm">No users found.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-stone-600">
          <table className="w-full text-sm text-left">
            <thead className="bg-stone-700 text-stone-400 text-xs uppercase tracking-wider">
              <tr>
                {['Name', 'Email', 'Level', 'Total XP', 'Streak', 'Joined'].map(h => (
                  <th key={h} className="px-4 py-3 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-700">
              {filtered.map((u, i) => (
                <tr key={u.id || i} className="bg-stone-800 hover:bg-stone-750 transition">
                  <td className="px-4 py-3 text-white font-medium">{u.name || '—'}</td>
                  <td className="px-4 py-3 text-stone-400">{u.email}</td>
                  <td className="px-4 py-3 text-amber-400 font-bold">{u.level || 1}</td>
                  <td className="px-4 py-3 text-white">{(u.total_xp || 0).toLocaleString()}</td>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-1 text-red-400">
                      <Flame className="w-3 h-3" />{u.streak_count || 0}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-stone-400 text-xs">
                    {u.created_at ? new Date(u.created_at).toLocaleDateString('en-IN') : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Main Dashboard ────────────────────────────────────────────────────────────

const TABS = [
  { id: 'quiz', label: 'Quiz Questions', icon: Brain },
  { id: 'modules', label: 'Modules', icon: BookOpen },
  { id: 'users', label: 'User Stats', icon: Users },
];

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('quiz');
  const [toast, setToast] = useState(null);
  const { user, logout } = useUser();
  const navigate = useNavigate();

  const showToast = (message, type = 'success') => setToast({ message, type });

  const handleLogout = () => {
    logout();
    navigate('/admin/login');
  };

  return (
    <div className="min-h-screen bg-stone-900 font-sans">
      <AnimatePresence>
        {toast && <Toast key="toast" message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      </AnimatePresence>

      {/* Top nav */}
      <div className="bg-stone-800 border-b border-stone-700 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-amber-500 to-amber-700 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="text-white font-bold text-sm leading-none">Admin Dashboard</p>
            <p className="text-stone-400 text-xs mt-0.5">Game of Law</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-stone-400 text-sm hidden sm:block">{user.email}</span>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 text-stone-400 hover:text-white text-sm transition"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        {/* Page title */}
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <h1 className="text-2xl font-black text-white">Content Manager</h1>
          <p className="text-stone-400 text-sm mt-1">Add, edit, or remove quiz questions, modules, and view user progress.</p>
        </motion.div>

        {/* Tabs */}
        <div className="flex gap-2 mb-8 bg-stone-800 border border-stone-700 rounded-xl p-1 w-fit">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition
                ${activeTab === tab.id
                  ? 'bg-amber-600 text-white shadow'
                  : 'text-stone-400 hover:text-white'}`}
            >
              <tab.icon className="w-4 h-4" />
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Tab content */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === 'quiz' && <QuizTab token={user.token} showToast={showToast} />}
            {activeTab === 'modules' && <ModulesTab token={user.token} showToast={showToast} />}
            {activeTab === 'users' && <UserStatsTab token={user.token} showToast={showToast} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}