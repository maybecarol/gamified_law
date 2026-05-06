import React, { createContext, useContext, useReducer, useEffect, useState } from 'react';

const UserContext = createContext();

const API = process.env.REACT_APP_API_URL;

const initialState = {
  user: {
    isLoggedIn: false,
    name: '',
    email: '',
    token: '',
    ageGroup: null,
    currentLevel: 1,
    totalXP: 0,
    completedLevels: [],
    achievements: [],
    streakDays: 0,
    lastLoginDate: null,
  },
  gameProgress: {
    quiz: { level: 1, score: 0, totalPlayed: 0, bestScore: 0 },
    spinWheel: { level: 1, score: 0, totalPlayed: 0, bestScore: 0 },
    modules: {},
  },
  settings: {
    soundEnabled: true,
    animationsEnabled: true,
    difficulty: 'medium',
  }
};

const getInitialState = () => {
  try {
    const saved = localStorage.getItem('gameOfLawUserData');
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        ...initialState,
        user: { ...initialState.user, ...(parsed.user || {}) },
        gameProgress: { ...initialState.gameProgress, ...(parsed.gameProgress || {}) },
        settings: { ...initialState.settings, ...(parsed.settings || {}) }
      };
    }
  } catch (e) {
    console.error('Failed to parse localStorage initial state', e);
  }
  return initialState;
};

function userReducer(state, action) {
  switch (action.type) {

    // Atomically sets all auth fields after a successful API login/signup
    case 'LOGIN':
      return {
        ...state,
        user: {
          ...state.user,
          isLoggedIn: true,
          token: action.payload.token,
          email: action.payload.email,
          name: action.payload.username || state.user.name,
          ageGroup: action.payload.ageGroup || state.user.ageGroup,
          totalXP: action.payload.totalXP || 0,
          currentLevel: action.payload.currentLevel || 1,
        }
      };

    case 'SET_USER_PROFILE':
      return {
        ...state,
        user: { ...state.user, ...action.payload }
      };

    case 'ADD_XP': {
      const newXP = state.user.totalXP + action.payload;
      return {
        ...state,
        user: {
          ...state.user,
          totalXP: newXP,
          currentLevel: Math.floor(newXP / 100) + 1
        }
      };
    }

    // ✅ Prevent overwriting higher XP
    case 'SYNC_XP_FROM_SERVER': {
      if (action.payload.xp < state.user.totalXP) return state;

      return {
        ...state,
        user: {
          ...state.user,
          totalXP: action.payload.xp,
          currentLevel: action.payload.level
        }
      };
    }


    case 'UPDATE_GAME_PROGRESS':
      return {
        ...state,
        gameProgress: {
          ...state.gameProgress,
          [action.payload.game]: {
            ...state.gameProgress[action.payload.game],
            ...action.payload.data
          }
        }
      };

    case 'UPDATE_MODULE_PROGRESS':
      return {
        ...state,
        gameProgress: {
          ...state.gameProgress,
          modules: {
            ...state.gameProgress.modules,
            [action.payload.moduleId]: {
              ...state.gameProgress.modules[action.payload.moduleId],
              ...action.payload.data
            }
          }
        }
      };

    case 'COMPLETE_LEVEL':
      return {
        ...state,
        user: {
          ...state.user,
          completedLevels: [...state.user.completedLevels, action.payload]
        }
      };

    case 'ADD_ACHIEVEMENT':
      if (!state.user.achievements.includes(action.payload)) {
        return {
          ...state,
          user: {
            ...state.user,
            achievements: [...state.user.achievements, action.payload]
          }
        };
      }
      return state;

    case 'LOGOUT':
      return initialState;

    default:
      return state;
  }
}

export function UserProvider({ children }) {
  // Use getInitialState directly so the first render has the logged in user
  const [state, dispatch] = useReducer(userReducer, undefined, getInitialState);
  const [xpSynced, setXpSynced] = useState(false);

  // ✅ Save only necessary data
  useEffect(() => {
    localStorage.setItem(
      'gameOfLawUserData',
      JSON.stringify({
        user: state.user,
        gameProgress: state.gameProgress
      })
    );
  }, [state.user, state.gameProgress]);

  // ✅ Fetch XP ONCE after login
  useEffect(() => {
    if (state.user.isLoggedIn && state.user.token && !xpSynced) {
      fetchXPFromServer(state.user.token);
      setXpSynced(true);
    }
  }, [state.user.isLoggedIn, state.user.token]);

  const fetchXPFromServer = async (token) => {
    try {
      const res = await fetch(`${API}/user-stats`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.ok) {
        const data = await res.json();

        dispatch({
          type: 'SYNC_XP_FROM_SERVER',
          payload: {
            xp: data.total_xp || 0,
            level: data.level || 1
          }
        });

        if (data.streak_count !== undefined) {
          dispatch({
            type: 'SET_USER_PROFILE',
            payload: { streakDays: data.streak_count }
          });
        }

        if (data.game_stats) {
          // Map backend stats to frontend gameProgress structure
          if (data.game_stats.quiz) {
            dispatch({
              type: 'UPDATE_GAME_PROGRESS',
              payload: { 
                game: 'quiz', 
                data: {
                  totalPlayed: data.game_stats.quiz.total_played,
                  bestScore: data.game_stats.quiz.best_score
                } 
              }
            });
          }
          if (data.game_stats.spin_wheel) {
            dispatch({
              type: 'UPDATE_GAME_PROGRESS',
              payload: { 
                game: 'spinWheel', 
                data: {
                  totalPlayed: data.game_stats.spin_wheel.total_played,
                  bestScore: data.game_stats.spin_wheel.best_score
                } 
              }
            });
          }
        }
      }
    } catch (e) {
      console.error('XP fetch failed:', e);
    }
  };

  // ✅ FINAL FIXED XP FUNCTION
  const addXP = async (amount, action = 'completed_lesson') => {

    // optimistic update
    dispatch({ type: 'ADD_XP', payload: amount });

    if (state.user.isLoggedIn && state.user.token) {
      try {
        const res = await fetch(`${API}/log-activity`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${state.user.token}`
          },
          body: JSON.stringify({
            action,
            details: { xp_added: amount }
          })
        });

        if (res.ok) {
          const data = await res.json();

          dispatch({
            type: 'SYNC_XP_FROM_SERVER',
            payload: {
              xp: data.new_xp,
              level: Math.floor(data.new_xp / 100) + 1
            }
          });
        }
      } catch (e) {
        console.error('XP sync error:', e);
      }
    }
  };

  const setUserProfile = (data) =>
    dispatch({ type: 'SET_USER_PROFILE', payload: data });

  // Called by Login component after a successful API authentication.
  // UserPublic shape from backend: { id, email, username, ageGroup, level, xp, ... }
  const login = (token, userPublic) => {
    dispatch({
      type: 'LOGIN',
      payload: {
        token,
        email: userPublic.email,
        username: userPublic.username,
        ageGroup: userPublic.ageGroup || null,
        totalXP: userPublic.totalXP || 0,
        currentLevel: userPublic.currentLevel || 1,
      }
    });
  };

  const updateGameProgress = (game, data) =>
    dispatch({ type: 'UPDATE_GAME_PROGRESS', payload: { game, data } });

  const addAchievement = (id) =>
    dispatch({ type: 'ADD_ACHIEVEMENT', payload: id });

  const logout = () => {
    localStorage.removeItem('gameOfLawUserData');
    dispatch({ type: 'LOGOUT' });
  };

  return (
    <UserContext.Provider value={{
      ...state,
      setUserProfile,
      login,
      addXP,
      updateGameProgress,
      addAchievement,
      logout
    }}>
      {children}
    </UserContext.Provider>
  );
}

export const useUser = () => {
  const ctx = useContext(UserContext);
  if (!ctx) throw new Error('useUser must be used within UserProvider');
  return ctx;
};