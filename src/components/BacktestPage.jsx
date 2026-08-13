import React, { useState, useEffect, useRef } from 'react';
import { 
  createChart, 
  ColorType, 
  CandlestickSeries, 
  createSeriesMarkers 
} from 'lightweight-charts';
import { 
  Search, 
  Play, 
  Calendar, 
  BarChart2, 
  Download, 
  Loader2, 
  CheckCircle, 
  TrendingUp, 
  TrendingDown, 
  Sliders, 
  ArrowLeft,
  Check,
  Zap,
  ShieldAlert,
  Award,
  Clock,
  Briefcase
} from 'lucide-react';
import { runBacktest } from '../services/backtester';
import { POPULAR_INDIAN_ASSETS, TIMEFRAMES, searchStockLive } from '../services/marketData';

export default function BacktestPage({ onBackToDashboard }) {
  // Asset & Search State
  const [selectedAsset, setSelectedAsset] = useState('RELIANCE');
  const [searchInput, setSearchInput] = useState('');
  const [suggestions, setSuggestions] = useState(POPULAR_INDIAN_ASSETS);
  const [showDropdown, setShowDropdown] = useState(false);
  const [isLoadingSearch, setIsLoadingSearch] = useState(false);
  const dropdownRef = useRef(null);

  // Date Range State (Default: Last 30 Days)
  const todayStr = new Date().toISOString().split('T')[0];
  const thirtyDaysAgoStr = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const [startDate, setStartDate] = useState(thirtyDaysAgoStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [timeframe, setTimeframe] = useState('1m');

  // Intraday vs Swing Mode Toggle
  const [isIntradayMode, setIsIntradayMode] = useState(true);

  // Strategy & Risk Parameters
  const [strategyKey, setStrategyKey] = useState('MULTI_CONFLUENCE');
  const [initialCapital, setInitialCapital] = useState(100000);
  const [tradeCapitalPct, setTradeCapitalPct] = useState(25);
  const [stopLossPct, setStopLossPct] = useState(1.0);
  const [takeProfitPct, setTakeProfitPct] = useState(2.0);

  // Backtest State
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState(null);

  // Chart References
  const chartContainerRef = useRef(null);
  const chartRef = useRef(null);
  const candleSeriesRef = useRef(null);

  // Search Autocomplete Effect
  useEffect(() => {
    const query = searchInput.trim();
    if (!query) {
      setSuggestions(POPULAR_INDIAN_ASSETS);
      setIsLoadingSearch(false);
      return;
    }

    setIsLoadingSearch(true);
    const handler = setTimeout(async () => {
      const res = await searchStockLive(query);
      setSuggestions(res);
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

  // Preset Date Range Helper
  const applyPresetDate = (days) => {
    const end = new Date();
    const start = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    setEndDate(end.toISOString().split('T')[0]);
    setStartDate(start.toISOString().split('T')[0]);
  };

  // Run Real Yahoo Finance Intraday Backtest
  const handleExecuteBacktest = async () => {
    setIsLoading(true);
    setResults(null);

    try {
      const startMs = new Date(startDate).getTime();
      const endMs = new Date(endDate).getTime() + 86400000;

      const response = await fetch(
        `http://localhost:5050/api/market/chart?symbol=${selectedAsset}&timeframe=${timeframe}`
      );

      if (response.ok) {
        const data = await response.json();
        if (data && data.candles && data.candles.length >= 30) {
          // Filter candles by custom start and end dates
          const filteredCandles = data.candles.filter((c) => {
            const candleMs = c.time * 1000;
            return candleMs >= startMs && candleMs <= endMs;
          });

          const candlesToUse = filteredCandles.length >= 30 ? filteredCandles : data.candles;

          const btResult = runBacktest({
            candles: candlesToUse,
            strategyKey,
            initialCapital,
            tradeCapitalPct,
            stopLossPct,
            takeProfitPct,
            isIntradayMode,
          });

          setResults({ ...btResult, candlesUsed: candlesToUse });
        } else {
          setResults({ error: `Not enough historical candle data for ${selectedAsset}.` });
        }
      } else {
        setResults({ error: `Failed to fetch Yahoo Finance historical candles for ${selectedAsset}.` });
      }
    } catch (err) {
      setResults({ error: err.message });
    }

    setIsLoading(false);
  };

  // Initialize Canvas Lightweight Chart
  useEffect(() => {
    if (!results || !results.candlesUsed || !chartContainerRef.current) return;

    chartContainerRef.current.innerHTML = '';

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#0f172a' },
        textColor: '#9ca3af',
        fontSize: 12,
        fontFamily: "'JetBrains Mono', monospace",
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.05)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.05)' },
      },
      rightPriceScale: { borderColor: 'rgba(255, 255, 255, 0.1)' },
      timeScale: { borderColor: 'rgba(255, 255, 255, 0.1)', timeVisible: true },
      handleScroll: true,
      handleScale: true,
    });

    chartRef.current = chart;

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#10b981',
      downColor: '#ef4444',
      borderVisible: false,
      wickUpColor: '#10b981',
      wickDownColor: '#ef4444',
    });
    candleSeriesRef.current = candleSeries;

    const sortedCandles = [...results.candlesUsed].sort((a, b) => a.time - b.time);
    candleSeries.setData(sortedCandles);

    // Plot Backtest Trade Markers
    if (results.trades && results.trades.length > 0) {
      const markers = [];
      results.trades.forEach((t) => {
        const matchingCandle = sortedCandles.find((c) => Math.abs(c.time - new Date(t.openTime).getTime() / 1000) < 300);
        const candleTime = matchingCandle ? matchingCandle.time : sortedCandles[0].time;

        markers.push({
          time: candleTime,
          position: t.type === 'BUY' ? 'belowBar' : 'aboveBar',
          color: t.type === 'BUY' ? '#10b981' : '#ef4444',
          shape: t.type === 'BUY' ? 'arrowUp' : 'arrowDown',
          text: `${t.type} ₹${t.entryPrice}`,
        });
      });

      try {
        if (typeof createSeriesMarkers === 'function') {
          createSeriesMarkers(candleSeries, markers);
        }
      } catch (e) {}
    }

    const handleResize = () => {
      if (chartContainerRef.current && chartRef.current) {
        chartRef.current.applyOptions({
          width: chartContainerRef.current.clientWidth,
          height: chartContainerRef.current.clientHeight,
        });
      }
    };

    window.addEventListener('resize', handleResize);
    handleResize();

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.remove();
    };
  }, [results]);

  // Export Backtest CSV Log
  const handleExportCSV = () => {
    if (!results || !results.trades || results.trades.length === 0) return;

    let csvContent = 'data:text/csv;charset=utf-8,';
    csvContent += 'Trade ID,Open Time,Close Time,Type,Entry Price (₹),Exit Price (₹),P&L (₹),P&L (%),Reason,Balance After (₹)\n';

    results.trades.forEach((t) => {
      csvContent += `"${t.id}","${t.openTime}","${t.closeTime}","${t.type}",${t.entryPrice},${t.exitPrice},${t.pnl},${t.pnlPct},"${t.reason}",${t.balanceAfter}\n`;
    });

    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', encodeURI(csvContent));
    downloadAnchor.setAttribute('download', `${selectedAsset}_${isIntradayMode ? 'Intraday' : 'Swing'}_Backtest_${strategyKey}.csv`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const metrics = results?.metrics;

  return (
    <div className="min-h-screen bg-[#0a0e17] text-white font-sans pb-12">
      
      {/* Top Header Bar */}
      <div className="glass-panel border-b border-gray-800 px-6 py-4 sticky top-0 z-40 mb-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToDashboard}
              className="p-2 rounded-xl bg-gray-900 border border-gray-800 hover:border-orange-500 text-gray-300 hover:text-white transition flex items-center gap-2 text-xs font-semibold"
            >
              <ArrowLeft size={16} />
              <span>Back to Live Dashboard</span>
            </button>
            <div>
              <h1 className="text-lg font-extrabold text-white flex items-center gap-2">
                Quantitative Intraday Backtesting Studio
                <span className="badge badge-amber text-[10px]">Real Yahoo Data</span>
              </h1>
              <p className="text-xs text-gray-400">Simulate same-day Intraday trading with mandatory 3:15 PM IST square-off</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-4 space-y-6">
        
        {/* Workspace Configuration Card */}
        <div className="glass-panel p-6 space-y-6">
          
          {/* Trading Style Selector Toggle */}
          <div className="p-3 bg-gray-900/90 rounded-xl border border-gray-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock size={16} className="text-orange-400" />
              <div>
                <span className="text-xs font-bold text-white block">Backtest Trading Style</span>
                <span className="text-[10px] text-gray-400">
                  {isIntradayMode 
                    ? 'INTRADAY (MIS): Same-Day Square-Off enforced at 3:15 PM IST daily' 
                    : 'SWING (CNC): Hold positions across multiple days overnight'}
                </span>
              </div>
            </div>

            <div className="flex items-center bg-gray-800 p-1 rounded-lg border border-gray-700 font-bold text-xs">
              <button
                onClick={() => setIsIntradayMode(true)}
                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${
                  isIntradayMode 
                    ? 'bg-gradient-to-r from-orange-600 to-amber-600 text-white shadow-sm' 
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <Zap size={14} />
                ⚡ Intraday Mode (MIS)
              </button>

              <button
                onClick={() => setIsIntradayMode(false)}
                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${
                  !isIntradayMode 
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm' 
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <Briefcase size={14} />
                🌊 Swing Mode (Delivery)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
            
            {/* 1. Stock / Asset Search Bar */}
            <div className="space-y-2 relative" ref={dropdownRef}>
              <label className="text-gray-300 font-bold block">Stock / Asset Ticker</label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Search Any Stock (e.g. TCS, INFY, HAL)..."
                  value={searchInput || selectedAsset}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onFocus={() => setShowDropdown(true)}
                  className="w-full bg-gray-900/90 text-white font-mono font-bold border border-gray-700 rounded-lg pl-8 pr-8 py-2 focus:outline-none focus:border-orange-500"
                />
                <Search size={14} className="absolute left-2.5 top-3 text-gray-400 pointer-events-none" />
                {isLoadingSearch && <Loader2 size={14} className="absolute right-2.5 top-3 text-orange-400 animate-spin" />}
              </div>

              {/* Suggestions Dropdown */}
              {showDropdown && suggestions.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl overflow-hidden z-50 max-h-60 overflow-y-auto">
                  {suggestions.map((item) => {
                    const isSelected = item.symbol.toUpperCase() === selectedAsset.toUpperCase();
                    return (
                      <button
                        key={item.symbol}
                        onClick={() => {
                          setSelectedAsset(item.symbol.toUpperCase());
                          setSearchInput('');
                          setShowDropdown(false);
                        }}
                        className={`w-full text-left px-3 py-2 hover:bg-gray-800 transition flex items-center justify-between text-xs border-b border-gray-800/50 ${
                          isSelected ? 'bg-orange-500/10 text-orange-400 font-bold' : 'text-gray-200'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {isSelected && <Check size={14} className="text-orange-400" />}
                          <span className="font-mono">{item.symbol}</span>
                          <span className="text-[11px] text-gray-400 truncate">{item.name}</span>
                        </div>
                        <span className="badge badge-blue text-[9px]">{item.category || 'NSE'}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2. Date Range Pickers & Presets */}
            <div className="space-y-2 md:col-span-2">
              <label className="text-gray-300 font-bold block flex items-center justify-between">
                <span>Historical Date Range</span>
                <span className="text-[11px] text-orange-400 font-normal">Custom Start → End Date</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] text-gray-400 block mb-1">Start Date</span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-1.5 text-white font-mono focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-gray-400 block mb-1">End Date</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-1.5 text-white font-mono focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              {/* Presets */}
              <div className="flex items-center gap-1.5 pt-1">
                <span className="text-[10px] text-gray-400">Quick Presets:</span>
                <button onClick={() => applyPresetDate(7)} className="px-2 py-0.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded text-[10px] font-semibold">7 Days</button>
                <button onClick={() => applyPresetDate(30)} className="px-2 py-0.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded text-[10px] font-semibold">30 Days</button>
                <button onClick={() => applyPresetDate(90)} className="px-2 py-0.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded text-[10px] font-semibold">90 Days</button>
                <button onClick={() => applyPresetDate(365)} className="px-2 py-0.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded text-[10px] font-semibold">1 Year</button>
              </div>
            </div>

            {/* 3. Bar Interval & Algorithm */}
            <div className="space-y-2">
              <label className="text-gray-300 font-bold block">Bar Interval & Algorithm</label>
              <select
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value)}
                className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-1.5 text-white font-semibold focus:outline-none focus:border-orange-500 cursor-pointer mb-2"
              >
                {TIMEFRAMES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label} Candlesticks</option>
                ))}
              </select>

              <select
                value={strategyKey}
                onChange={(e) => setStrategyKey(e.target.value)}
                className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-1.5 text-white font-semibold focus:outline-none focus:border-orange-500 cursor-pointer"
              >
                <option value="MULTI_CONFLUENCE">🎯 Smart Confluence (Multi-Indicator)</option>
                <option value="EMA_CROSS">⚡ Dual EMA Cross (20 / 50)</option>
                <option value="RSI_REVERSAL">📊 RSI Reversal</option>
                <option value="MACD_MOMENTUM">🌊 MACD Momentum</option>
                <option value="BOLLINGER_BREAKOUT">💥 Bollinger Breakout</option>
              </select>
            </div>

            {/* 4. Capital & Risk Allocation */}
            <div className="md:col-span-4 grid grid-cols-1 sm:grid-cols-4 gap-3 pt-3 border-t border-gray-800/80">
              <div>
                <label className="text-[11px] text-gray-400 block mb-1">Starting Capital (₹)</label>
                <input
                  type="number"
                  value={initialCapital}
                  onChange={(e) => setInitialCapital(Number(e.target.value))}
                  className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-1.5 text-emerald-400 font-mono font-bold"
                />
              </div>

              <div>
                <label className="text-[11px] text-gray-400 block mb-1">Capital Allocation per Trade (%)</label>
                <input
                  type="number"
                  value={tradeCapitalPct}
                  onChange={(e) => setTradeCapitalPct(Number(e.target.value))}
                  className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-1.5 text-white font-mono"
                />
              </div>

              <div>
                <label className="text-[11px] text-gray-400 block mb-1">Stop Loss (SL %)</label>
                <input
                  type="number"
                  step="0.1"
                  value={stopLossPct}
                  onChange={(e) => setStopLossPct(Number(e.target.value))}
                  className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-1.5 text-red-400 font-mono"
                />
              </div>

              <div>
                <label className="text-[11px] text-gray-400 block mb-1">Take Profit (TP %)</label>
                <input
                  type="number"
                  step="0.1"
                  value={takeProfitPct}
                  onChange={(e) => setTakeProfitPct(Number(e.target.value))}
                  className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-1.5 text-emerald-400 font-mono"
                />
              </div>
            </div>

          </div>

          {/* Action Button */}
          <button
            onClick={handleExecuteBacktest}
            disabled={isLoading}
            className="w-full btn-buy py-3 text-sm font-bold shadow-xl shadow-emerald-500/20 flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>Fetching Real Yahoo Finance Data for {selectedAsset} & Executing {isIntradayMode ? 'Intraday' : 'Swing'} Simulation...</span>
              </>
            ) : (
              <>
                <Play size={18} />
                <span>EXECUTE {isIntradayMode ? 'INTRADAY (MIS)' : 'SWING'} BACKTEST ON {selectedAsset} (REAL DATA)</span>
              </>
            )}
          </button>
        </div>

        {/* Results Workspace */}
        {results && (
          results.error ? (
            <div className="glass-panel p-6 border-red-500/30 text-red-400 text-sm text-center">
              {results.error}
            </div>
          ) : (
            <div className="space-y-6">
              
              {/* Analytics Metric Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                <div className="glass-panel p-4">
                  <span className="text-[11px] text-gray-400 font-semibold block uppercase">Net Profit / Loss</span>
                  <span className={`text-xl font-extrabold font-mono ${metrics.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                    {metrics.netProfit >= 0 ? '+' : ''}₹{metrics.netProfit.toLocaleString('en-IN')}
                    <span className="text-xs ml-1 font-normal">({metrics.netProfitPct}%)</span>
                  </span>
                </div>

                <div className="glass-panel p-4">
                  <span className="text-[11px] text-gray-400 font-semibold block uppercase">Win Rate %</span>
                  <span className="text-xl font-extrabold text-orange-400 font-mono">
                    {metrics.winRatePct}%
                    <span className="text-xs text-gray-400 ml-1.5 font-normal">({metrics.winCount}W / {metrics.lossCount}L)</span>
                  </span>
                </div>

                <div className="glass-panel p-4">
                  <span className="text-[11px] text-gray-400 font-semibold block uppercase">Profit Factor</span>
                  <span className="text-xl font-extrabold text-blue-400 font-mono">
                    {metrics.profitFactor}x
                  </span>
                </div>

                <div className="glass-panel p-4">
                  <span className="text-[11px] text-gray-400 font-semibold block uppercase">Max Drawdown</span>
                  <span className="text-xl font-extrabold text-red-400 font-mono">
                    -{metrics.maxDrawdownPct}%
                  </span>
                </div>

                <div className="glass-panel p-4">
                  <span className="text-[11px] text-gray-400 font-semibold block uppercase">Trading Frequency</span>
                  <span className="text-lg font-extrabold text-emerald-400 font-mono">
                    {metrics.avgTradesPerDay} <span className="text-xs font-normal text-gray-400">trades/day</span>
                  </span>
                </div>
              </div>

              {/* Historical Candlestick Backtest Chart */}
              <div className="glass-panel p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-gray-800 pb-2 text-xs">
                  <span className="font-bold text-white flex items-center gap-2">
                    <BarChart2 size={16} className="text-emerald-400" />
                    Intraday Candlestick Chart ({selectedAsset}) with Entry / Exit Markers
                  </span>
                  <span className="text-gray-400 font-mono">{results.candlesUsed.length} Candles ({metrics.totalDays} Trading Days)</span>
                </div>
                <div ref={chartContainerRef} className="w-full h-[400px] rounded-lg overflow-hidden border border-gray-800" />
              </div>

              {/* Executed Trades Log Table */}
              <div className="glass-panel p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-gray-800 pb-3">
                  <h3 className="text-xs font-bold text-white flex items-center gap-2">
                    <CheckCircle size={16} className="text-emerald-400" />
                    Executed Intraday Trade Simulation Log ({results.trades.length} Trades)
                  </h3>
                  <button
                    onClick={handleExportCSV}
                    className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition border border-gray-700"
                  >
                    <Download size={14} />
                    Export CSV Spreadsheet
                  </button>
                </div>

                <div className="max-h-80 overflow-y-auto font-mono text-xs">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-gray-800 text-[10px] text-gray-400 font-sans uppercase">
                        <th className="py-2.5 px-3">Trade ID</th>
                        <th className="py-2.5 px-3">Open Time</th>
                        <th className="py-2.5 px-3">Close Time</th>
                        <th className="py-2.5 px-3">Type</th>
                        <th className="py-2.5 px-3">Entry → Exit (₹)</th>
                        <th className="py-2.5 px-3">P&L (₹)</th>
                        <th className="py-2.5 px-3">Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {results.trades.map((t) => (
                        <tr key={t.id} className="border-b border-gray-800/60 hover:bg-gray-800/40">
                          <td className="py-2.5 px-3 text-gray-400">{t.id}</td>
                          <td className="py-2.5 px-3 text-gray-300 font-sans text-[11px]">{t.openTime}</td>
                          <td className="py-2.5 px-3 text-gray-300 font-sans text-[11px]">{t.closeTime}</td>
                          <td className="py-2.5 px-3">
                            <span className={`badge ${t.type === 'BUY' ? 'badge-green' : 'badge-red'}`}>
                              {t.type}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-gray-200">
                            ₹{t.entryPrice} → ₹{t.exitPrice}
                          </td>
                          <td className={`py-2.5 px-3 font-bold ${t.pnl >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                            {t.pnl >= 0 ? '+' : ''}₹{t.pnl.toLocaleString('en-IN')} ({t.pnlPct}%)
                          </td>
                          <td className="py-2.5 px-3 text-gray-400 font-sans text-[11px]">{t.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )
        )}

      </div>
    </div>
  );
}
