import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { User, Lock, Mail, ShieldCheck, LogIn, UserPlus, X, AlertCircle } from 'lucide-react';

export default function AuthModal({ isOpen, onClose, onAuthSuccess }) {
  const { login, register, authError, setAuthError } = useAuth();
  const [mode, setMode] = useState('LOGIN'); // 'LOGIN' | 'REGISTER'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    setAuthError(null);
    setIsSubmitting(true);

    try {
      if (mode === 'LOGIN') {
        const res = await login(email, password);
        if (res.success) {
          onClose();
          if (onAuthSuccess) onAuthSuccess();
        } else {
          setLocalError(res.error || 'Invalid credentials');
        }
      } else {
        if (!name.trim()) {
          setLocalError('Please enter your full name');
          setIsSubmitting(false);
          return;
        }
        const res = await register(name, email, password);
        if (res.success) {
          onClose();
          if (onAuthSuccess) onAuthSuccess();
        } else {
          setLocalError(res.error || 'Registration failed');
        }
      }
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickLogin = async (userEmail, userPwd) => {
    setEmail(userEmail);
    setPassword(userPwd);
    setLocalError('');
    setAuthError(null);
    setIsSubmitting(true);
    const res = await login(userEmail, userPwd);
    setIsSubmitting(false);
    if (res.success) {
      onClose();
      if (onAuthSuccess) onAuthSuccess();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fade-in">
      <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl relative">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-800 bg-gray-950/60">
          <div className="flex items-center gap-2">
            <ShieldCheck className="text-orange-500" size={20} />
            <h2 className="font-bold text-white text-base tracking-wide">
              {mode === 'LOGIN' ? 'Operator Sign In' : 'Create Paper Trading Account'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab Selector */}
        <div className="grid grid-cols-2 p-1 bg-gray-950 border-b border-gray-800 text-xs font-semibold">
          <button
            onClick={() => { setMode('LOGIN'); setLocalError(''); }}
            className={`py-2 rounded-lg transition flex items-center justify-center gap-1.5 ${
              mode === 'LOGIN' ? 'bg-orange-500 text-white shadow' : 'text-gray-400 hover:text-white'
            }`}
          >
            <LogIn size={14} />
            <span>Sign In</span>
          </button>
          <button
            onClick={() => { setMode('REGISTER'); setLocalError(''); }}
            className={`py-2 rounded-lg transition flex items-center justify-center gap-1.5 ${
              mode === 'REGISTER' ? 'bg-orange-500 text-white shadow' : 'text-gray-400 hover:text-white'
            }`}
          >
            <UserPlus size={14} />
            <span>Register Account</span>
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {(localError || authError) && (
            <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl flex items-center gap-2 text-xs text-red-300">
              <AlertCircle size={16} className="text-red-400 shrink-0" />
              <span>{localError || authError}</span>
            </div>
          )}

          {mode === 'REGISTER' && (
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1">Full Name</label>
              <div className="relative">
                <User size={16} className="absolute left-3 top-3 text-gray-500" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Trader Harish"
                  className="w-full bg-gray-950 border border-gray-800 rounded-xl py-2.5 pl-9 pr-3 text-white text-xs focus:outline-none focus:border-orange-500 transition"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1">Email Address</label>
            <div className="relative">
              <Mail size={16} className="absolute left-3 top-3 text-gray-500" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full bg-gray-950 border border-gray-800 rounded-xl py-2.5 pl-9 pr-3 text-white text-xs focus:outline-none focus:border-orange-500 transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1">Password</label>
            <div className="relative">
              <Lock size={16} className="absolute left-3 top-3 text-gray-500" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 8 characters (Uppercase + Number)"
                className="w-full bg-gray-950 border border-gray-800 rounded-xl py-2.5 pl-9 pr-3 text-white text-xs focus:outline-none focus:border-orange-500 transition"
              />
            </div>
            {mode === 'REGISTER' && (
              <p className="text-[10px] text-gray-500 mt-1">
                Must contain at least 8 characters, 1 uppercase, 1 lowercase, and 1 numeric digit.
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-lg shadow-orange-500/20 transition flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <span>Authenticating...</span>
            ) : mode === 'LOGIN' ? (
              <>
                <LogIn size={15} />
                <span>Sign In to Paper Account</span>
              </>
            ) : (
              <>
                <UserPlus size={15} />
                <span>Create Isolated Paper Account (₹1,00,000)</span>
              </>
            )}
          </button>
        </form>

        {/* Security & Sandbox Info */}
        <div className="p-4 bg-gray-950 border-t border-gray-800 text-[11px] text-gray-400 space-y-1">
          <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
            <ShieldCheck size={14} />
            <span>Isolated Paper Trading Sandbox Only</span>
          </div>
          <p className="text-[10px] text-gray-500 leading-tight">
            Every registered user receives a strictly isolated paper trading account with ₹1,00,000 virtual balance. Live broker execution is disabled.
          </p>
        </div>
      </div>
    </div>
  );
}
