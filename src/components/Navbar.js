import React, { useState, useRef, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Scale, User, Trophy, Gamepad2, BookOpen, Home, FileText, Menu, X, LogOut, ChevronDown, Sparkles, GraduationCap, Sword } from "lucide-react";
import { useUser } from "../contexts/UserContext";
import { motion, AnimatePresence } from "framer-motion";

export default function Navbar() {
  const { user, logout } = useUser();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState(null);
  const dropdownRef = useRef(null);
  const timeoutRef = useRef(null);

  const handleMouseEnter = (id) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setActiveDropdown(id);
  };

  const handleMouseLeave = () => {
    timeoutRef.current = setTimeout(() => {
      setActiveDropdown(null);
    }, 200); // Small delay to prevent flickering
  };

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const menuGroups = [
    {
      id: "learn",
      label: "Learn",
      icon: GraduationCap,
      items: [
        { path: "/modules",   label: "Modules",      icon: BookOpen, desc: "Step-by-step masterclass" },
        { path: "/pdf-learn", label: "AI Scanner",   icon: FileText, desc: "Summarize your PDFs" },
      ]
    },
    {
      id: "play",
      label: "Play",
      icon: Sword,
      items: [
        { path: "/games",       label: "Games",      icon: Gamepad2, desc: "Fun legal challenges" },
        { path: "/leaderboard", label: "Rankings",   icon: Trophy,   desc: "See the top players" },
      ]
    }
  ];

  const isActive = (path) => location.pathname === path;

  return (
    <nav className="bg-[#7c3a00] border-b border-white/10 sticky top-0 z-[100] text-white shadow-2xl">
      <div className="max-w-7xl mx-auto px-6 py-3">
        <div className="flex justify-between items-center h-12">

          {/* 🏛️ Logo */}
          <Link to="/" className="flex items-center gap-3 group shrink-0">
            <div className="w-11 h-11 bg-gradient-to-br from-amber-400 to-amber-600 rounded-2xl flex items-center justify-center shadow-lg transform group-hover:rotate-6 transition-transform">
              <Scale className="w-6 h-6 text-[#7c3a00]" strokeWidth={2.5} />
            </div>
            <div className="hidden lg:block">
              <h1 className="font-black text-xl leading-none tracking-tight uppercase">Game of <span className="text-amber-400">Law</span></h1>
            </div>
          </Link>

          {/* 🧭 Desktop Navigation */}
          <div className="hidden md:flex items-center gap-2">
            <Link to="/" className={`px-4 py-2 rounded-xl font-bold transition-all ${isActive("/") ? "bg-white/10 text-amber-400" : "hover:bg-white/5"}`}>
              Home
            </Link>

            {menuGroups.map((group) => (
              <div 
                key={group.id} 
                className="relative h-full flex items-center"
                onMouseEnter={() => handleMouseEnter(group.id)}
                onMouseLeave={handleMouseLeave}
              >
                <button 
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all ${activeDropdown === group.id ? "bg-white/10 text-amber-400" : "hover:bg-white/5"}`}
                >
                  {group.label}
                  <ChevronDown size={14} className={`transition-transform duration-300 ${activeDropdown === group.id ? "rotate-180" : ""}`} />
                </button>

                <AnimatePresence>
                  {activeDropdown === group.id && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      className="absolute top-full left-0 mt-0 pt-2 w-60 z-50"
                    >
                      <div className="bg-[#1a1a2e] border border-white/10 rounded-2xl shadow-2xl p-2 overflow-hidden">
                        {group.items.map((item) => (
                          <Link 
                            key={item.path} 
                            to={item.path}
                            onClick={() => setActiveDropdown(null)}
                            className="flex items-center gap-3 p-3 rounded-xl hover:bg-white/5 transition-colors group/item"
                          >
                            <div className="w-9 h-9 bg-white/5 rounded-lg flex items-center justify-center group-hover/item:bg-amber-500/20 group-hover/item:text-amber-400 transition-colors">
                              <item.icon size={18} />
                            </div>
                            <div>
                              <div className="font-bold text-sm">{item.label}</div>
                              <div className="text-[10px] opacity-40 font-medium">{item.desc}</div>
                            </div>
                          </Link>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>

          {/* 👤 User & Profile Dropdown */}
          <div className="flex items-center gap-4">
            {/* XP & Level Pills */}
            <div className="hidden sm:flex items-center gap-2">
              <div className="bg-amber-500/10 border border-amber-500/20 px-3 py-1.5 rounded-full flex items-center gap-2">
                <Sparkles size={14} className="text-amber-400" />
                <span className="text-xs font-black text-amber-400 uppercase tracking-tighter">{user.totalXP} XP</span>
              </div>
            </div>

            {/* Profile Dropdown Trigger */}
            <div 
              className="relative h-full flex items-center"
              onMouseEnter={() => handleMouseEnter('profile')}
              onMouseLeave={handleMouseLeave}
            >
              <button 
                className="w-11 h-11 bg-white/5 border border-white/10 rounded-full flex items-center justify-center hover:bg-white/10 transition-all overflow-hidden"
              >
                {user.avatar ? (
                  <img src={user.avatar} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                  <User size={20} className="text-white/70" />
                )}
              </button>

              <AnimatePresence>
                {activeDropdown === 'profile' && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    className="absolute top-full right-0 mt-0 pt-2 w-52 z-50"
                  >
                    <div className="bg-[#1a1a2e] border border-white/10 rounded-2xl shadow-2xl p-2 overflow-hidden">
                      <div className="px-4 py-3 border-b border-white/5 mb-1">
                        <div className="font-black text-sm truncate text-amber-400 uppercase tracking-tight">{user.name || user.username}</div>
                        <div className="text-[9px] opacity-40 font-bold uppercase mt-0.5 tracking-widest">Level {user.currentLevel} Citizen</div>
                      </div>

                      <Link to="/dashboard" onClick={() => setActiveDropdown(null)} className="flex items-center gap-3 p-3 rounded-xl hover:bg-white/5 transition-colors group">
                        <Home size={18} className="opacity-50 group-hover:opacity-100 group-hover:text-amber-400" />
                        <span className="text-sm font-bold">Dashboard</span>
                      </Link>

                      <button 
                        onClick={handleLogout}
                        className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-red-500/10 text-red-400 transition-colors group"
                      >
                        <LogOut size={18} />
                        <span className="text-sm font-bold">Sign Out</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* 📱 Mobile Toggle */}
            <button 
              className="md:hidden w-11 h-11 bg-white/5 rounded-xl flex items-center justify-center transition-all active:scale-95"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>

        {/* 📱 Mobile Menu Expansion */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="md:hidden overflow-hidden mt-4 pb-4"
            >
              <div className="flex flex-col gap-2">
                 <Link to="/" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 p-4 bg-white/5 rounded-2xl font-bold">
                    <Home size={20} className="text-amber-400" />
                    Home
                 </Link>
                 
                 {menuGroups.map(group => (
                   <div key={group.id} className="bg-white/5 rounded-2xl p-4">
                     <div className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-white/40 mb-3 ml-1">
                        <group.icon size={14} />
                        {group.label}
                     </div>
                     <div className="flex flex-col gap-1">
                        {group.items.map(item => (
                          <Link key={item.path} to={item.path} onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 p-3 rounded-xl hover:bg-white/5 transition-colors font-bold text-sm">
                            <item.icon size={18} className="opacity-70" />
                            {item.label}
                          </Link>
                        ))}
                     </div>
                   </div>
                 ))}

                 <button 
                   onClick={handleLogout}
                   className="flex items-center gap-3 p-4 bg-red-500/10 text-red-400 rounded-2xl font-bold mt-4"
                 >
                   <LogOut size={20} />
                   Sign Out
                 </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </nav>
  );
}