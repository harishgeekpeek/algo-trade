import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  TrendingUp,
  ShieldCheck,
  Lock,
  Mail,
  User,
  LogIn,
  UserPlus,
  AlertCircle,
  Award,
  Cpu,
  BarChart3,
  CheckCircle2,
} from 'lucide-react';

export default function LoginScreen() {
  const { login, register, authError, setAuthError } = useAuth();
  const [mode, setMode] = useState('LOGIN'); // 'LOGIN' | 'REGISTER'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    setAuthError(null);
    setIsSubmitting(true);

    try {
      if (mode === 'LOGIN') {
        const res = await login(email, password);
        if (!res.success) {
          setLocalError(res.error || 'Invalid email or password');
        }
      } else {
        if (!name.trim()) {
          setLocalError('Please enter your full name');
          setIsSubmitting(false);
          return;
        }
        const res = await register(name, email, password);
        if (!res.success) {
          setLocalError(res.error || 'Registration failed');
        }
      }
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setEmail('harish@example.com');
    setPassword('DemoTrader2026!');
    setLocalError('');
    setAuthError(null);
    setIsSubmitting(true);
    // Register if doesn't exist, or login
    const regRes = await register('Trader Harish', 'harish@example.com', 'DemoTrader2026!');
    if (!regRes.success) {
      // Try login if already registered
      await login('harish@example.com', 'DemoTrader2026!');
    }
    setIsSubmitting(false);
  };

  return (
    <div className="min-h-screen bg-[#070a12] bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(249,115,22,0.15),rgba(255,255,255,0))] text-white flex flex-col justify-center items-center p-4 sm:p-6 font-sans select-none">
      
      {/* Container */}
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        
        {/* Left Side: Brand & Feature Highlights */}
        <div className="lg:col-span-6 space-y-6 text-left">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-tr from-orange-500 to-amber-500 rounded-xl shadow-lg shadow-orange-500/25">
              <TrendingUp size={28} className="text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-wider font-mono flex items-center gap-2">
                ALGOTRADER <span className="text-[10px] bg-orange-500/20 text-orange-400 border border-orange-500/30 px-1.5 py-0.5 rounded font-mono">NSE</span>
              </h1>
              <p className="text-xs text-gray-400 font-mono">SC-1.0 Quantitative Algorithmic Trading Simulator</p>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-lg font-bold text-slate-200">
              Institutional-Grade Paper Trading & Real-Time Strategy Validation
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Sign in to access your isolated virtual account, monitor SC-1.0 trading signals, run backtests, and track paper trading performance across Indian equities.
            </p>
          </div>

          {/* Feature Badges */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
            <div className="p-3 bg-slate-900/80 border border-slate-800/90 rounded-xl space-y-1">
              <div className="flex items-center gap-2 text-orange-400 font-semibold text-xs font-mono">
                <Cpu size={15} />
                <span>SC-1.0 Strategy</span>
              </div>
              <p className="text-[11px] text-slate-400">EMA 20/50 + RSI 14 + MACD with next-candle open execution.</p>
            </div>

            <div className="p-3 bg-slate-900/80 border border-slate-800/90 rounded-xl space-y-1">
              <div className="flex items-center gap-2 text-emerald-400 font-semibold text-xs font-mono">
                <ShieldCheck size={15} />
                <span>₹1,00,000 Sandbox</span>
              </div>
              <p className="text-[11px] text-slate-400">Isolated paper capital per user with whole-share discrete sizing.</p>
            </div>

            <div className="p-3 bg-slate-900/80 border border-slate-800/90 rounded-xl space-y-1">
              <div className="flex items-center gap-2 text-blue-400 font-semibold text-xs font-mono">
                <BarChart3 size={15} />
                <span>MIS Cost Model</span>
              </div>
              <p className="text-[11px] text-slate-400">Realistic Indian equity fees, STT, turnover charges, and GST.</p>
            </div>

            <div className="p-3 bg-slate-900/80 border border-slate-800/90 rounded-xl space-y-1">
              <div className="flex items-center gap-2 text-purple-400 font-semibold text-xs font-mono">
                <Award size={15} />
                <span>10-Gate Validation</span>
              </div>
              <p className="text-[11px] text-slate-400">Continuous forward observation and health monitoring.</p>
            </div>
          </div>
        </div>

        {/* Right Side: Authentication Box */}
        <div className="lg:col-span-6">
          <div className="bg-[#0b101d] border border-slate-800/90 rounded-2xl shadow-2xl overflow-hidden backdrop-blur-xl">
            
            {/* Tabs */}
            <div className="grid grid-cols-2 p-1 bg-slate-950/80 border-b border-slate-800 text-xs font-bold font-mono">
              <button
                onClick={() => { setMode('LOGIN'); setLocalError(''); setAuthError(null); }}
                className={`py-3 rounded-xl transition flex items-center justify-center gap-2 ${
                  mode === 'LOGIN' ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/20' : 'text-slate-400 hover:text-white'
                }`}
              >
                <LogIn size={15} />
                <span>Sign In</span>
              </button>
              <button
                onClick={() => { setMode('REGISTER'); setLocalError(''); setAuthError(null); }}
                className={`py-3 rounded-xl transition flex items-center justify-center gap-2 ${
                  mode === 'REGISTER' ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/20' : 'text-slate-400 hover:text-white'
                }`}
              >
                <UserPlus size={15} />
                <span>Register</span>
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              
              {(localError || authError) && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl flex items-center gap-2.5 text-xs text-red-300">
                  <AlertCircle size={17} className="text-red-400 shrink-0" />
                  <span>{localError || authError}</span>
                </div>
              )}

              {mode === 'REGISTER' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1 font-mono">FULL NAME</label>
                  <div className="relative">
                    <User size={16} className="absolute left-3 top-3 text-slate-500" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Trader Harish"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-9 pr-3 text-white text-xs focus:outline-none focus:border-orange-500 transition font-mono"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1 font-mono">EMAIL ADDRESS</label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3 top-3 text-slate-500" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="operator@domain.com"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-9 pr-3 text-white text-xs focus:outline-none focus:border-orange-500 transition font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1 font-mono">PASSWORD</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3 top-3 text-slate-500" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min. 8 characters (Uppercase + Number)"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-9 pr-3 text-white text-xs focus:outline-none focus:border-orange-500 transition font-mono"
                  />
                </div>
                {mode === 'REGISTER' && (
                  <p className="text-[10px] text-slate-500 mt-1 font-mono">
                    Must contain ≥8 chars, 1 uppercase, 1 lowercase, 1 number.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-lg shadow-orange-500/25 transition flex items-center justify-center gap-2 font-mono uppercase tracking-wider"
              >
                {isSubmitting ? (
                  <span>Authenticating...</span>
                ) : mode === 'LOGIN' ? (
                  <>
                    <LogIn size={16} />
                    <span>Enter Trading Terminal</span>
                  </>
                ) : (
                  <>
                    <UserPlus size={16} />
                    <span>Create Isolated Account (₹1,00,000)</span>
                  </>
                )}
              </button>

              <div className="pt-2 border-t border-slate-800/80">
                <button
                  type="button"
                  onClick={handleDemoLogin}
                  disabled={isSubmitting}
                  className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700/70 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-2 font-mono"
                >
                  <CheckCircle2 size={14} className="text-emerald-400" />
                  <span>One-Click Demo Access (Trader Harish)</span>
                </button>
              </div>

            </form>

            {/* Footer Notice */}
            <div className="p-3.5 bg-slate-950 border-t border-slate-800/80 text-[11px] text-slate-400 flex items-center justify-between font-mono">
              <span className="flex items-center gap-1.5 text-emerald-400 font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                Paper Engine Active
              </span>
              <span className="text-slate-500">Live Broker Disabled</span>
            </div>

          </div>
        </div>

      </div>
    </div>
  );
}
