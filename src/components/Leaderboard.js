import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Trophy, Medal, Crown, User, Star, TrendingUp } from "lucide-react";
import { useUser } from "../contexts/UserContext";

const API = process.env.REACT_APP_API_URL || 'http://127.0.0.1:8000';

export default function Leaderboard() {
  const { user: currentUser } = useUser();
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLeaderboard = async () => {
      try {
        const res = await fetch(`${API}/leaderboard`);
        if (res.ok) {
          const data = await res.json();
          setLeaderboard(data);
        }
      } catch (err) {
        console.error("Leaderboard fetch failed:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchLeaderboard();
  }, []);

  const getRankColor = (rank) => {
    switch (rank) {
      case 1: return "from-yellow-300 via-yellow-500 to-yellow-600";
      case 2: return "from-slate-300 via-slate-400 to-slate-500";
      case 3: return "from-amber-600 via-amber-700 to-amber-800";
      default: return "from-stone-100 to-stone-200";
    }
  };

  const getMedalIcon = (rank) => {
    switch (rank) {
      case 1: return <Crown className="text-yellow-400" size={32} />;
      case 2: return <Medal className="text-slate-300" size={28} />;
      case 3: return <Medal className="text-amber-600" size={28} />;
      default: return null;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#fdf8f0]">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-amber-800"></div>
      </div>
    );
  }

  const topThree = leaderboard.slice(0, 3);
  const remaining = leaderboard.slice(3);

  return (
    <div className="min-h-screen bg-[#fdf8f0] pb-20 pt-10 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header Section */}
        <div className="text-center mb-20">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="inline-block p-4 bg-amber-100 rounded-full mb-4"
          >
            <Trophy className="text-amber-700" size={48} />
          </motion.div>
          <h1 className="text-4xl font-black text-stone-900 mb-2 italic uppercase tracking-tight">
            Hall of <span className="text-amber-600">Justice</span>
          </h1>
          <p className="text-stone-500 font-medium">The top legal scholars in the Game of Law</p>
        </div>

        {/* Podium Section */}
        <div className="flex flex-col md:flex-row items-end justify-center gap-4 mb-16 px-4">
          {/* Second Place */}
          {topThree[1] && (
            <motion.div 
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.2 }}
              className="order-2 md:order-1 flex-1 w-full"
            >
              <div className="bg-white rounded-t-[2.5rem] p-6 text-center border-t-4 border-slate-300 shadow-xl relative pt-12">
                <div className="absolute -top-10 left-1/2 -translate-x-1/2">
                  <div className="w-20 h-20 rounded-full bg-gradient-to-br from-slate-200 to-slate-400 p-1 shadow-lg">
                    <div className="w-full h-full rounded-full bg-white flex items-center justify-center overflow-hidden">
                       <User className="text-slate-400" size={40} />
                    </div>
                  </div>
                  <div className="absolute -bottom-2 -right-2 bg-slate-400 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold border-2 border-white">2</div>
                </div>
                <h3 className="font-bold text-stone-900 text-lg mb-1 truncate">{topThree[1].username}</h3>
                <div className="flex items-center justify-center gap-2 mb-3">
                  <span className="bg-slate-100 text-slate-600 text-[10px] font-black px-2 py-0.5 rounded-full uppercase">Level {topThree[1].level}</span>
                </div>
                <div className="text-2xl font-black text-slate-600">{topThree[1].xp.toLocaleString()} <span className="text-xs uppercase opacity-60">XP</span></div>
              </div>
            </motion.div>
          )}

          {/* First Place */}
          {topThree[0] && (
            <motion.div 
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              className="order-1 md:order-2 flex-1 w-full z-10"
            >
              <div className="bg-white rounded-t-[3rem] p-8 text-center border-t-8 border-yellow-400 shadow-[0_20px_50px_rgba(234,179,8,0.2)] relative pt-16 scale-100">
                <div className="absolute -top-14 left-1/2 -translate-x-1/2">
                  <div className="relative">
                    <Crown className="absolute -top-10 left-1/2 -translate-x-1/2 text-yellow-500 drop-shadow-lg" size={40} />
                    <div className="w-24 h-24 rounded-full bg-gradient-to-br from-yellow-300 via-yellow-500 to-yellow-600 p-1.5 shadow-xl">
                      <div className="w-full h-full rounded-full bg-white flex items-center justify-center overflow-hidden">
                        <User className="text-yellow-600" size={48} />
                      </div>
                    </div>
                  </div>
                  <div className="absolute -bottom-2 -right-2 bg-yellow-500 text-white w-10 h-10 rounded-full flex items-center justify-center font-black border-4 border-white shadow-lg">1</div>
                </div>
                <h3 className="font-black text-stone-900 text-xl mb-1 truncate">{topThree[0].username}</h3>
                <div className="flex items-center justify-center gap-2 mb-4">
                   <span className="bg-yellow-100 text-yellow-700 text-xs font-black px-3 py-1 rounded-full uppercase tracking-tighter">Grand Scholar</span>
                </div>
                <div className="text-3xl font-black text-amber-600">{topThree[0].xp.toLocaleString()} <span className="text-xs uppercase opacity-60">XP</span></div>
              </div>
            </motion.div>
          )}

          {/* Third Place */}
          {topThree[2] && (
            <motion.div 
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="order-3 flex-1 w-full"
            >
              <div className="bg-white rounded-t-[2.5rem] p-6 text-center border-t-4 border-amber-600 shadow-xl relative pt-12">
                <div className="absolute -top-10 left-1/2 -translate-x-1/2">
                  <div className="w-20 h-20 rounded-full bg-gradient-to-br from-amber-500 to-amber-800 p-1 shadow-lg">
                    <div className="w-full h-full rounded-full bg-white flex items-center justify-center overflow-hidden">
                       <User className="text-amber-800" size={40} />
                    </div>
                  </div>
                  <div className="absolute -bottom-2 -right-2 bg-amber-700 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold border-2 border-white">3</div>
                </div>
                <h3 className="font-bold text-stone-900 text-lg mb-1 truncate">{topThree[2].username}</h3>
                <div className="flex items-center justify-center gap-2 mb-3">
                  <span className="bg-amber-50 text-amber-700 text-[10px] font-black px-2 py-0.5 rounded-full uppercase">Level {topThree[2].level}</span>
                </div>
                <div className="text-2xl font-black text-amber-800">{topThree[2].xp.toLocaleString()} <span className="text-xs uppercase opacity-60">XP</span></div>
              </div>
            </motion.div>
          )}
        </div>

        {/* List Section */}
        <div className="bg-white rounded-[2.5rem] shadow-sm border border-stone-200 overflow-hidden">
          <div className="p-6 border-b border-stone-100 flex items-center justify-between bg-stone-50/50">
             <h2 className="font-bold text-stone-700 flex items-center gap-2">
               <TrendingUp size={18} className="text-amber-600" />
               Global Rankings
             </h2>
             <span className="text-xs font-bold text-stone-400 uppercase tracking-widest">{leaderboard.length} Citizens Enrolled</span>
          </div>
          
          <div className="divide-y divide-stone-100">
            {remaining.map((player) => (
              <motion.div 
                key={player.id}
                whileHover={{ backgroundColor: "rgba(253, 248, 240, 0.5)" }}
                className={`p-4 flex items-center gap-4 transition-colors ${player.username === currentUser?.username ? 'bg-amber-50/50' : ''}`}
              >
                <div className="w-10 text-center font-black text-stone-300 text-lg">{player.rank}</div>
                
                <div className="w-10 h-10 rounded-xl bg-stone-100 flex items-center justify-center flex-shrink-0">
                  <User className="text-stone-400" size={20} />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-stone-900 truncate">{player.username}</h4>
                    {player.username === currentUser?.username && (
                      <span className="bg-stone-900 text-amber-400 text-[8px] font-black px-1.5 py-0.5 rounded uppercase italic">You</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-stone-400 font-bold uppercase tracking-tighter">Level {player.level}</span>
                    <span className="w-1 h-1 bg-stone-200 rounded-full"></span>
                    <span className="text-[10px] text-stone-400 font-bold uppercase tracking-tighter">{player.ageGroup}</span>
                  </div>
                </div>

                <div className="text-right">
                  <div className="font-black text-stone-900 flex items-center gap-1 justify-end">
                    {player.xp.toLocaleString()}
                    <Star className="text-amber-500" size={12} fill="currentColor" />
                  </div>
                  <div className="text-[9px] font-black text-stone-400 uppercase">Points</div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Footer info */}
        <div className="mt-8 flex items-center justify-center gap-6">
           <div className="flex items-center gap-2 text-stone-400">
             <Trophy size={14} />
             <span className="text-[10px] font-bold uppercase tracking-widest">Rankings reset monthly</span>
           </div>
           <div className="flex items-center gap-2 text-stone-400">
             <Star size={14} />
             <span className="text-[10px] font-bold uppercase tracking-widest">Earn XP to climb</span>
           </div>
        </div>
      </div>
    </div>
  );
}
