import React, { useState, useEffect, useRef } from 'react';
import { POPULAR_INDIAN_ASSETS, TIMEFRAMES, searchStockLive, getMarketStatus } from '../services/marketData';
import { 
  Search, 
  Play, 
  BookOpen, 
  RotateCcw, 
  Bot, 
  User,
  Check,
  Loader2,
  Clock,
  Star
} from 'lucide-react';

export default function Navbar({
  selectedAsset,
  setSelectedAsset,
  selectedTimeframe,
  setSelectedTimeframe,
  currentPrice,
  priceChange24h,
  isLiveConnection,
  onOpenBacktest,
  onOpenGuide,
  onOpenAccountModal,
  onResetWallet,
  autoBotEnabled,
  setAutoBotEnabled,
  account,
  botTargetStocks = [],
}) {
  const [searchInput, setSearchInput] = useState('');
  const [suggestions, setSuggestions] = useState(POPULAR_INDIAN_ASSETS);
  const [showDropdown, setShowDropdown] = useState(false);
  const [isLoadingSearch, setIsLoadingSearch] = useState(false);
  const dropdownRef = useRef(null);

  // Market Open / Closed Status
  const marketStatus = getMarketStatus(selectedAsset);

  // Debounced Live Yahoo Search API Integration
  useEffect(() => {
    const query = searchInput.trim();
    if (!query) {
      setSuggestions(POPULAR_INDIAN_ASSETS);
      setIsLoadingSearch(false);
      return;
    }

    setIsLoadingSearch(true);
    const handler = setTimeout(async () => {
      const results = await searchStockLive(query);
      setSuggestions(results);
      setIsLoadingSearch(false);
      setShowDropdown(true);
    }, 250);

    return () => clearTimeout(handler);
  }, [searchInput]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectAsset = (sym) => {
    setSelectedAsset(sym.toUpperCase());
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
    <header className="glass-panel border-b border-gray-800 px-4 py-3 sticky top-0 z-40 mb-4">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
        
        {/* Brand & Title (ALGOTRADER) */}
        <div className="flex items-center gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-extrabold text-lg text-white tracking-wide">
                <span className="text-orange-500">ALGO</span><span className="text-emerald-400">TRADER</span>
              </h1>
              
              {/* Live Market Open / Closed Status Badge */}
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 ${
                marketStatus.isOpen 
                  ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40 animate-pulse'
                  : 'bg-red-500/20 text-red-400 border-red-500/40'
              }`}>
                <Clock size={11} />
                {marketStatus.statusText}
              </span>
            </div>

            {/* Active Flagged Bot Target Badges */}
            <div className="flex items-center gap-1 mt-1 text-[10px] text-gray-400">
              <span>Bot Targets:</span>
              {botTargetStocks.length === 0 ? (
                <span className="text-gray-500 italic">None flagged</span>
              ) : (
                botTargetStocks.map((sym) => (
                  <button
                    key={sym}
                    onClick={() => setSelectedAsset(sym)}
                    className="px-1.5 py-0.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 rounded font-mono font-bold hover:bg-emerald-500/20 transition flex items-center gap-0.5"
                  >
                    <Star size={9} className="fill-emerald-400" />
                    <span>{sym}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Live Search & Timeframe Controls */}
        <div className="flex items-center flex-wrap gap-3">
          
          {/* Live Search Bar with Real-Time Yahoo Autocomplete Suggestions */}
          <div className="relative" ref={dropdownRef}>
            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <input
                type="text"
                placeholder="Search Any Stock (e.g. Adani, Tata, Zomato, Wipro)..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onFocus={() => setShowDropdown(true)}
                className="bg-gray-900/90 text-white text-xs font-semibold border border-gray-700 rounded-lg pl-8 pr-8 py-1.5 w-60 sm:w-64 focus:outline-none focus:border-orange-500 placeholder-gray-500 transition font-mono"
              />
              <Search size={14} className="absolute left-2.5 text-gray-400 pointer-events-none" />
              {isLoadingSearch && (
                <Loader2 size={14} className="absolute right-2.5 text-orange-400 animate-spin" />
              )}
            </form>

            {/* Instant Suggestions Dropdown */}
            {showDropdown && suggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl overflow-hidden z-50 max-h-72 overflow-y-auto">
                <div className="px-3 py-1.5 bg-gray-800 text-[10px] text-gray-400 font-semibold uppercase tracking-wider flex items-center justify-between">
                  <span>Yahoo Finance Live Results</span>
                  <span>{suggestions.length} Found</span>
                </div>
                {suggestions.map((item) => {
                  const isSelected = item.symbol.toUpperCase() === selectedAsset.toUpperCase();
                  const isFlagged = botTargetStocks.includes(item.symbol.toUpperCase());
                  return (
                    <button
                      key={item.symbol}
                      onClick={() => handleSelectAsset(item.symbol)}
                      className={`w-full text-left px-3 py-2 hover:bg-gray-800/80 transition flex items-center justify-between border-b border-gray-800/50 text-xs ${
                        isSelected ? 'bg-orange-500/10 text-orange-400' : 'text-gray-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 overflow-hidden pr-2">
                        {isSelected && <Check size={14} className="text-orange-400 shrink-0" />}
                        <span className="font-bold font-mono text-orange-400 shrink-0 flex items-center gap-1">
                          {isFlagged && <Star size={11} className="fill-emerald-400 text-emerald-400" />}
                          {item.symbol}
                        </span>
                        <span className="text-[11px] text-gray-300 truncate">{item.name}</span>
                      </div>
                      <span className="badge badge-blue text-[9px] uppercase shrink-0">{item.category || 'NSE'}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quick Popular Dropdown */}
          <div className="relative">
            <select
              value={selectedAsset}
              onChange={(e) => setSelectedAsset(e.target.value.toUpperCase())}
              className="bg-gray-900/90 text-white text-xs font-semibold border border-gray-700 rounded-lg px-3 py-1.5 pr-8 appearance-none focus:outline-none focus:border-orange-500 cursor-pointer hover:border-gray-600 transition"
            >
              <optgroup label="Popular Stocks & Indices">
                {POPULAR_INDIAN_ASSETS.map((asset) => (
                  <option key={asset.symbol} value={asset.symbol}>
                    {asset.symbol} - {asset.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {/* Timeframe Selector */}
          <div className="flex items-center bg-gray-900/80 p-1 rounded-lg border border-gray-800">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.value}
                onClick={() => setSelectedTimeframe(tf.value)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition ${
                  selectedTimeframe === tf.value
                    ? 'bg-orange-600 text-white shadow-sm'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>

          {/* Live Price Ticker */}
          <div className="flex items-center gap-2 px-3 py-1 bg-gray-900/90 rounded-lg border border-gray-800 font-mono">
            <span className="text-xs text-orange-400 font-bold">{selectedAsset}:</span>
            <span className="text-sm font-bold text-white">
              ₹{currentPrice ? currentPrice.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '---'}
            </span>
            {priceChange24h !== null && (
              <span className={`text-xs font-semibold ${priceChange24h >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                {priceChange24h >= 0 ? '+' : ''}{priceChange24h.toFixed(2)}%
              </span>
            )}
          </div>
        </div>

        {/* Action Buttons & Account Profile */}
        <div className="flex items-center gap-2">
          
          {/* Account & Token Ledger Button */}
          <button
            onClick={onOpenAccountModal}
            className="px-3 py-1.5 bg-gradient-to-r from-gray-900 to-gray-800 border border-gray-700 hover:border-orange-500 rounded-lg text-xs font-bold transition flex items-center gap-2 text-white shadow-sm"
            title="Account Profile & Ledger Transactions"
          >
            <div className="p-1 rounded bg-orange-500/20 text-orange-400">
              <User size={13} />
            </div>
            <div className="text-left hidden sm:block">
              <span className="text-[10px] text-gray-400 block font-normal leading-none">{account?.username || 'Account'}</span>
              <span className="text-emerald-400 font-mono font-bold leading-tight">
                {account ? account.tokenBalance.toLocaleString('en-IN', { maximumFractionDigits: 0 }) : '1,00,000'} TOKENS
              </span>
            </div>
          </button>

          {/* Bot Auto-Trade Toggle */}
          <button
            onClick={() => setAutoBotEnabled(!autoBotEnabled)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              autoBotEnabled
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-500/20 border border-emerald-400/40 animate-pulse-slow'
                : 'bg-gray-800 text-gray-300 border border-gray-700 hover:bg-gray-700'
            }`}
          >
            <Bot size={15} />
            <span>ALGO BOT: {autoBotEnabled ? 'AUTO ON 🤖' : 'OFF'}</span>
          </button>

          {/* Backtest Button */}
          <button
            onClick={onOpenBacktest}
            className="btn-secondary text-xs"
            title="Quantitative Backtesting Studio"
          >
            <Play size={14} className="text-blue-400" />
            <span className="hidden sm:inline">Backtest</span>
          </button>

          {/* Guide Button */}
          <button
            onClick={onOpenGuide}
            className="btn-secondary text-xs"
            title="Beginner's Trading Guide"
          >
            <BookOpen size={14} className="text-amber-400" />
            <span className="hidden sm:inline">Guide</span>
          </button>

          {/* Reset Wallet */}
          <button
            onClick={onResetWallet}
            className="p-2 text-gray-400 hover:text-white bg-gray-900 border border-gray-800 rounded-lg hover:bg-gray-800 transition"
            title="Reset Virtual Token Wallet"
          >
            <RotateCcw size={15} />
          </button>
        </div>

      </div>
    </header>
  );
}
