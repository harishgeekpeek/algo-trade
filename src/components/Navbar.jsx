import React, { useState, useEffect, useRef } from 'react';
import {
  TrendingUp,
  RotateCcw,
  BookOpen,
  Play,
  Bot,
  User,
  Search,
  Check,
  Loader2,
  FlaskConical,
  TestTube,
  Briefcase,
  ShieldCheck,
  Eye,
  Award,
  LogIn,
} from 'lucide-react';
import { fetchSearchSuggestions } from '../services/marketData';

export default function Navbar({
  selectedAsset,
  setSelectedAsset,
  selectedTimeframe,
  setSelectedTimeframe,
  currentPrice,
  priceChange24h,
  isLiveConnection,
  onOpenBacktest,
  onOpenResearch,
  onOpenPaper,
  onOpenExperiment,
  onOpenPortfolio,
  onOpenValidation,
  onOpenObservation,
  onOpenPaperCenter,
  onOpenGuide,
  onOpenAccountModal,
  onOpenAuthModal,
  onResetWallet,
  autoBotEnabled,
  setAutoBotEnabled,
  account,
}) {
  const [searchInput, setSearchInput] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [isLoadingSearch, setIsLoadingSearch] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef(null);

  // Debounced search suggestion handler
  useEffect(() => {
    if (!searchInput || searchInput.trim().length < 2) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsLoadingSearch(true);
      const results = await fetchSearchSuggestions(searchInput);
      setSuggestions(results);
      setIsLoadingSearch(false);
      setShowDropdown(true);
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput]);

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectAsset = (symbol) => {
    setSelectedAsset(symbol.toUpperCase());
    setSearchInput('');
    setShowDropdown(false);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchInput.trim()) {
      setSelectedAsset(searchInput.trim().toUpperCase());
      setSearchInput('');
      setShowDropdown(false);
    }
  };

  return (
    <header className="border-b border-slate-800/80 bg-[#090d16]/95 backdrop-blur-md sticky top-0 z-40 w-full shadow-lg">
      
      {/* ROW 1: TOP MAIN BAR (Brand, Live Price, Account & Bot Toggle) */}
      <div className="w-full max-w-7xl mx-auto px-4 py-2 flex items-center justify-between gap-4">

        {/* Brand Logo & Connection Indicator */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-gradient-to-tr from-orange-500 to-amber-500 rounded-lg shadow-md shadow-orange-500/20">
              <TrendingUp size={18} className="text-white" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-wider text-white font-mono flex items-center gap-1.5 leading-none">
                ALGOTRADER
                <span className="text-[9px] bg-orange-500/20 text-orange-400 border border-orange-500/30 px-1 py-0.2 rounded font-mono">
                  NSE
                </span>
              </h1>
              <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono mt-0.5">
                <span className="flex items-center gap-1">
                  <span className={`w-1.5 h-1.5 rounded-full ${isLiveConnection ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`}></span>
                  {isLiveConnection ? 'NSE 1s Stream' : 'Delayed'}
                </span>
              </div>
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative" ref={dropdownRef}>
            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <input
                type="text"
                placeholder="Search Stock (e.g. Reliance, Zomato, Tata)..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onFocus={() => setShowDropdown(true)}
                className="bg-slate-900/90 text-white text-xs font-semibold border border-slate-700/80 rounded-lg pl-7 pr-7 py-1.5 w-52 sm:w-64 focus:outline-none focus:border-orange-500 placeholder-slate-500 transition font-mono"
              />
              <Search size={13} className="absolute left-2.5 text-slate-400 pointer-events-none" />
              {isLoadingSearch && (
                <Loader2 size={13} className="absolute right-2.5 text-orange-400 animate-spin" />
              )}
            </form>

            {/* Instant Suggestions Dropdown */}
            {showDropdown && suggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden z-50 max-h-72 overflow-y-auto w-64">
                <div className="px-3 py-1 bg-slate-800 text-[9px] text-slate-400 font-semibold uppercase tracking-wider flex items-center justify-between">
                  <span>Yahoo Finance Results</span>
                  <span>{suggestions.length} Found</span>
                </div>
                {suggestions.map((item) => {
                  const isSelected = item.symbol.toUpperCase() === selectedAsset.toUpperCase();
                  return (
                    <button
                      key={item.symbol}
                      onClick={() => handleSelectAsset(item.symbol)}
                      className={`w-full text-left px-3 py-1.5 hover:bg-slate-800/80 transition flex items-center justify-between border-b border-slate-800/50 text-xs ${isSelected ? 'bg-orange-500/10 text-orange-400' : 'text-slate-200'
                        }`}
                    >
                      <div className="flex items-center gap-1.5 overflow-hidden pr-2">
                        {isSelected && <Check size={13} className="text-orange-400 shrink-0" />}
                        <span className="font-bold font-mono text-orange-400 shrink-0 text-xs">{item.symbol}</span>
                        <span className="text-[10px] text-slate-300 truncate">{item.name}</span>
                      </div>
                      <span className="badge badge-blue text-[8px] uppercase shrink-0">{item.category || 'NSE'}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Live Asset Ticker (Center) */}
        <div className="hidden md:flex items-center gap-2 px-3 py-1 bg-slate-900/90 rounded-lg border border-slate-800 font-mono">
          <span className="text-xs text-orange-400 font-bold">{selectedAsset}:</span>
          <span className="text-xs font-bold text-white">
            ₹{currentPrice ? currentPrice.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '---'}
          </span>
          {priceChange24h !== null && (
            <span className={`text-[11px] font-semibold ${priceChange24h >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {priceChange24h >= 0 ? '+' : ''}{priceChange24h.toFixed(2)}%
            </span>
          )}
        </div>

        {/* Account Balance & Bot Controls (Right) */}
        <div className="flex items-center gap-2 shrink-0">

          {/* Account Profile & Auth Switch */}
          <button
            onClick={onOpenAccountModal}
            className="px-3 py-1 bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 hover:border-orange-500 rounded-lg text-xs transition flex items-center gap-2 text-white shadow-sm"
            title="Account Profile & Ledger Transactions"
          >
            <User size={13} className="text-orange-400" />
            <div className="text-left font-mono">
              <span className="text-[11px] font-bold text-emerald-400">
                {account ? account.tokenBalance.toLocaleString('en-IN', { maximumFractionDigits: 0 }) : '1,00,000'} TOKENS
              </span>
            </div>
          </button>

          {/* User Sign In / Register Trigger */}
          {onOpenAuthModal && (
            <button
              onClick={onOpenAuthModal}
              className="px-2.5 py-1 bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/30 hover:border-orange-500 rounded-lg text-xs font-semibold text-orange-400 transition flex items-center gap-1.5 shadow-sm"
              title="Sign In / Register / Switch User Account"
            >
              <LogIn size={13} />
              <span className="hidden sm:inline">Auth</span>
            </button>
          )}

          {/* Bot Auto-Trade Toggle */}
          <button
            onClick={() => setAutoBotEnabled(!autoBotEnabled)}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${autoBotEnabled
              ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-500/20 border border-emerald-400/40 animate-pulse-slow'
              : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
              }`}
          >
            <Bot size={14} />
            <span className="text-xs font-mono">{autoBotEnabled ? 'BOT AUTO ON 🤖' : 'BOT OFF'}</span>
          </button>

          {/* Reset Wallet */}
          <button
            onClick={onResetWallet}
            className="p-1.5 text-slate-400 hover:text-white bg-slate-900 border border-slate-800 rounded-lg hover:bg-slate-800 transition"
            title="Reset Virtual Token Wallet"
          >
            <RotateCcw size={14} />
          </button>
        </div>

      </div>

      {/* ROW 2: SUB-HEADER NAVIGATION BAR (Timeframes, Presets, and Studio Hub Toggles) */}
      <div className="w-full border-t border-slate-800/60 bg-[#070a12]/80 px-4 py-1.5">
        <div className="w-full max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs font-sans">

          {/* Timeframe & Popular Stock Presets */}
          <div className="flex items-center gap-2">
            {/* Timeframe Selector */}
            <div className="flex bg-slate-900/90 rounded-lg p-0.5 border border-slate-800">
              {['1m', '5m', '15m', '1h', '1d'].map((tf) => (
                <button
                  key={tf}
                  onClick={() => setSelectedTimeframe(tf)}
                  className={`px-2 py-0.5 text-[11px] font-mono rounded transition ${selectedTimeframe === tf
                    ? 'bg-orange-500 text-white font-bold shadow'
                    : 'text-slate-400 hover:text-white'
                    }`}
                >
                  {tf}
                </button>
              ))}
            </div>

            {/* Popular Presets */}
            <div className="hidden sm:flex items-center gap-1">
              {['RELIANCE', 'TCS', 'INFY', 'HDFCBANK', 'NIFTY50'].map((preset) => (
                <button
                  key={preset}
                  onClick={() => setSelectedAsset(preset)}
                  className={`px-2 py-0.5 text-[10px] font-mono rounded border transition ${selectedAsset === preset
                    ? 'bg-orange-500/20 text-orange-400 border-orange-500/50 font-bold'
                    : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:text-white'
                    }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Studio Navigation Hub Buttons */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={onOpenBacktest}
              className="px-2.5 py-1 bg-slate-900/90 hover:bg-slate-800 border border-slate-800 hover:border-blue-500/50 rounded-lg text-xs font-semibold text-slate-300 hover:text-white transition flex items-center gap-1.5"
              title="Test strategy on historical market data"
            >
              <Play size={13} className="text-blue-400" />
              <span>Backtest</span>
            </button>

            <button
              onClick={onOpenResearch}
              className="px-2.5 py-1 bg-slate-900/90 hover:bg-slate-800 border border-slate-800 hover:border-purple-500/50 rounded-lg text-xs font-semibold text-slate-300 hover:text-white transition flex items-center gap-1.5"
              title="Research Studio & Parameter Grid Optimization"
            >
              <FlaskConical size={13} className="text-purple-400" />
              <span>Research</span>
            </button>

            <button
              onClick={onOpenExperiment}
              className="px-2.5 py-1 bg-slate-900/90 hover:bg-slate-800 border border-slate-800 hover:border-pink-500/50 rounded-lg text-xs font-semibold text-slate-300 hover:text-white transition flex items-center gap-1.5"
              title="Strategy Validation & Experimentation Lab"
            >
              <TestTube size={13} className="text-pink-400" />
              <span>Lab</span>
            </button>

            <button
              onClick={onOpenPortfolio}
              className="px-2.5 py-1 bg-slate-900/90 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/50 rounded-lg text-xs font-semibold text-slate-300 hover:text-white transition flex items-center gap-1.5"
              title="Portfolio Risk & Statistical Validation Lab"
            >
              <Briefcase size={13} className="text-cyan-400" />
              <span>Portfolio</span>
            </button>

            <button
              onClick={onOpenPaperCenter}
              className="px-2.5 py-1 bg-slate-900/90 hover:bg-slate-800 border border-slate-800 hover:border-cyan-400/50 rounded-lg text-xs font-semibold text-slate-300 hover:text-white transition flex items-center gap-1.5"
              title="SC-1.0 Long-Term Paper Validation Center & 10 Objective Gates"
            >
              <Award size={13} className="text-cyan-400" />
              <span>Paper Validation</span>
            </button>

            <button
              onClick={onOpenPaper}
              className="px-2.5 py-1 bg-slate-900/90 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/50 rounded-lg text-xs font-semibold text-slate-300 hover:text-white transition flex items-center gap-1.5"
              title="Live Paper Trading Studio & Replay Mode"
            >
              <Bot size={13} className="text-emerald-400" />
              <span>Paper Studio</span>
            </button>

            <button
              onClick={onOpenGuide}
              className="px-2 py-1 bg-slate-900/90 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/50 rounded-lg text-xs font-semibold text-slate-300 hover:text-white transition flex items-center gap-1.5"
              title="Beginner's Indian Trading Guide"
            >
              <BookOpen size={13} className="text-amber-400" />
              <span>Guide</span>
            </button>
          </div>

        </div>
      </div>
    </header>
  );
}
