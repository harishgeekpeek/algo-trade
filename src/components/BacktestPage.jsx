import React, { useState, useEffect, useRef } from 'react';
import { 
  ArrowLeft, 
  Play, 
  Calendar, 
  Search, 
  TrendingUp, 
  TrendingDown, 
  DollarSign, 
  Percent, 
  Download, 
  Zap, 
  ShieldCheck, 
  Clock, 
  CheckCircle,
  HelpCircle,
  Receipt
} from 'lucide-react';
import { createChart } from 'lightweight-charts';
import { fetchHistoricalCandles, searchStockLive } from '../services/marketData';
import { STRATEGIES } from '../services/strategyEngine';
import { runBacktest, BACKTEST_PRESETS } from '../services/backtester';

export default function BacktestPage({ onBackToDashboard }) {
  const [symbolInput, setSymbolInput] = useState('RELIANCE');
  const [selectedAsset, setSelectedAsset] = useState('RELIANCE');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);

  const [selectedPreset, setSelectedPreset] = useState('30d');
  const [selectedTimeframe, setSelectedTimeframe] = useState('15m');
  const [selectedStrategy, setSelectedStrategy] = useState('MULTI_CONFLUENCE');

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [initialCapital, setInitialCapital] = useState(100000);
  const [allocationPct, setAllocationPct] = useState(10); // 10% allocation per position
  const [stopLossPct, setStopLossPct] = useState(0.8);
  const [takeProfitPct, setTakeProfitPct] = useState(2.0);
  const [isIntradayMode, setIsIntradayMode] = useState(true);
  const [includeCosts, setIncludeCosts] = useState(true); // Taxes & Slippage

  const [isRunning, setIsRunning] = useState(false);
  const [backtestResults, setBacktestResults] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  const chartContainerRef = useRef(null);
  const chartInstanceRef = useRef(null);

  // Initialize date range based on 30-day preset on mount
  useEffect(() => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - 30);

    setEndDate(end.toISOString().split('T')[0]);
    setStartDate(start.toISOString().split('T')[0]);
  }, []);

  // Stock Autocomplete Search
  useEffect(() => {
    if (!symbolInput || symbolInput.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearching(true);
      const res = await searchStockLive(symbolInput);
      setSearchResults(res.results || []);
      setIsSearching(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [symbolInput]);

  // Execute Backtest Function
  const handleExecuteBacktest = async () => {
    setIsRunning(true);
    setErrorMessage('');
    setBacktestResults(null);

    try {
      const days = selectedPreset === '7d' ? 7 : selectedPreset === '30d' ? 30 : selectedPreset === '90d' ? 90 : 365;
      const res = await fetchHistoricalCandles(selectedAsset, selectedTimeframe, days * 15);

      if (!res.candles || res.candles.length < 35) {
        setErrorMessage(`Insufficient market candles returned for ${selectedAsset}. Try selecting a shorter timeframe or range.`);
        setIsRunning(false);
        return;
      }

      const results = runBacktest(res.candles, {
        symbol: selectedAsset,
        initialCapital,
        allocationPct,
        stopLossPct,
        takeProfitPct,
        strategyId: selectedStrategy,
        isIntradayMode,
        slippagePct: 0.05,
        includeCosts,
      });

      if (!results.success) {
        setErrorMessage(results.error || 'Backtest failed to execute.');
      } else {
        setBacktestResults(results);
        renderBacktestChart(res.candles, results.trades);
      }
    } catch (err) {
      setErrorMessage(`Execution Error: ${err.message}`);
    } finally {
      setIsRunning(false);
    }
  };

  // Render Lightweight Candlestick Chart with Trade Entry/Exit Markers
  const renderBacktestChart = (candles, trades) => {
    if (!chartContainerRef.current) return;

    if (chartInstanceRef.current) {
      chartInstanceRef.current.remove();
      chartInstanceRef.current = null;
    }

    const chart = createChart(chartContainerRef.current, {
      layout: { backgroundColor: '#0f172a', textColor: '#94a3b8' },
      grid: { vertLines: { color: '#1e293b' }, horzLines: { color: '#1e293b' } },
      width: chartContainerRef.current.clientWidth,
      height: 380,
      timeScale: { timeVisible: true, secondsVisible: false },
    });

    const candleSeries = chart.addCandlestickSeries({
      upColor: '#10b981',
      downColor: '#ef4444',
      borderVisible: false,
      wickUpColor: '#10b981',
      wickDownColor: '#ef4444',
    });

    const formattedCandles = candles.map((c) => ({
      time: c.time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));

    candleSeries.setData(formattedCandles);

    // Map trade entry markers
    const markers = [];
    trades.forEach((t) => {
      const matchingCandle = candles.find((c) => {
        const timeStr = c.timeStr || new Date(c.time * 1000).toISOString();
        return timeStr === t.entryTime;
      });

      if (matchingCandle) {
        markers.push({
          time: matchingCandle.time,
          position: t.type === 'BUY' ? 'belowBar' : 'aboveBar',
          color: t.type === 'BUY' ? '#10b981' : '#ef4444',
          shape: t.type === 'BUY' ? 'arrowUp' : 'arrowDown',
          text: `${t.type} @ ₹${t.entryPrice.toFixed(1)}`,
        });
      }
    });

    candleSeries.setMarkers(markers);
    chart.timeScale().fitContent();
    chartInstanceRef.current = chart;
  };

  // Export Backtest CSV Spreadsheet
  const handleExportCSV = () => {
    if (!backtestResults || !backtestResults.trades) return;
    let csv = 'Trade ID,Type,Entry Time,Exit Time,Entry Price (₹),Exit Price (₹),Net PnL (₹),PnL %,Taxes & Fees (₹),Reason\n';

    backtestResults.trades.forEach((t) => {
      csv += `"${t.id}","${t.type}","${t.entryTime}","${t.exitTime}",${t.entryPrice},${t.exitPrice},${t.netPnl.toFixed(2)},${t.pnlPct.toFixed(2)}%,${t.costs.toFixed(2)},"${t.reason}"\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedAsset}_Backtest_${selectedStrategy}.csv`;
    a.click();
  };

  return (
    <div className="min-h-screen bg-[#070a11] text-white p-4 md:p-6 font-sans">
      
      {/* Header Bar */}
      <header className="max-w-7xl mx-auto flex items-center justify-between pb-6 border-b border-gray-800">
        <div className="flex items-center gap-4">
          <button
            onClick={onBackToDashboard}
            className="p-2 bg-gray-900 hover:bg-gray-800 text-gray-300 rounded-xl border border-gray-700 transition flex items-center gap-2 text-xs font-bold"
          >
            <ArrowLeft size={16} />
            <span>Back to Live Trading</span>
          </button>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight flex items-center gap-2">
              <Zap size={22} className="text-orange-500" />
              Quantitative Historical Backtesting Engine
            </h1>
            <p className="text-xs text-gray-400">
              Simulate intraday MIS and swing strategies over historical Yahoo market candles with slippage & Indian regulatory costs.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="badge badge-amber text-xs font-mono">
            {isIntradayMode ? '⚡ Intraday MIS (3:15 PM Square-Off)' : '📦 Swing Delivery Mode'}
          </span>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6 pt-6">
        
        {/* Left Column (1 Col): Configuration Control Panel */}
        <div className="glass-panel p-5 space-y-5 rounded-2xl border border-gray-800 bg-gray-900/60">
          <h2 className="text-sm font-bold uppercase tracking-wider text-orange-400 flex items-center gap-2">
            <Zap size={16} /> Backtest Configuration
          </h2>

          {/* Stock Symbol Autocomplete Search */}
          <div className="space-y-1.5 relative">
            <label className="text-xs font-semibold text-gray-300">Target Asset / Ticker</label>
            <div className="relative">
              <input
                type="text"
                value={symbolInput}
                onChange={(e) => setSymbolInput(e.target.value)}
                placeholder="Search stock (e.g. RELIANCE, TCS, INFY)"
                className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 pl-9 text-xs font-mono text-white focus:outline-none focus:border-orange-500"
              />
              <Search size={14} className="absolute left-3 top-3 text-gray-400" />
            </div>

            {/* Autocomplete Dropdown */}
            {searchResults.length > 0 && (
              <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl overflow-hidden max-h-48 overflow-y-auto">
                {searchResults.map((item) => (
                  <button
                    key={item.symbol}
                    onClick={() => {
                      setSelectedAsset(item.symbol);
                      setSymbolInput(item.name || item.symbol);
                      setSearchResults([]);
                    }}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-gray-800 transition flex items-center justify-between border-b border-gray-800/50"
                  >
                    <div>
                      <strong className="text-white font-mono">{item.symbol}</strong>
                      <span className="text-gray-400 block text-[10px]">{item.name}</span>
                    </div>
                    <span className="text-[10px] text-orange-400 font-mono">{item.exchange}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Strategy Selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-300">Quantitative Strategy</label>
            <select
              value={selectedStrategy}
              onChange={(e) => setSelectedStrategy(e.target.value)}
              className="w-full bg-gray-900 text-white text-xs border border-gray-700 rounded-xl p-2.5 focus:outline-none focus:border-orange-500 font-semibold"
            >
              {STRATEGIES.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          {/* Date & Timeframe Presets */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-300">Quick Time Presets & Interval</label>
            <div className="grid grid-cols-4 gap-2">
              {BACKTEST_PRESETS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setSelectedPreset(p.id);
                    setSelectedTimeframe(p.interval);
                  }}
                  className={`py-1.5 px-2 rounded-lg text-xs font-bold transition border ${
                    selectedPreset === p.id
                      ? 'bg-orange-500/20 text-orange-400 border-orange-500'
                      : 'bg-gray-800 text-gray-400 border-gray-700 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Mode Switch: Intraday MIS vs Swing */}
          <div className="p-3 bg-gray-900/80 rounded-xl border border-gray-800 space-y-2">
            <label className="text-xs font-semibold text-gray-300 block">Execution Mode</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setIsIntradayMode(true)}
                className={`py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 border ${
                  isIntradayMode
                    ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500'
                    : 'bg-gray-800 text-gray-400 border-gray-700'
                }`}
              >
                <Clock size={14} />
                <span>Intraday (3:15 PM Square-Off)</span>
              </button>

              <button
                onClick={() => setIsIntradayMode(false)}
                className={`py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 border ${
                  !isIntradayMode
                    ? 'bg-blue-500/20 text-blue-400 border-blue-500'
                    : 'bg-gray-800 text-gray-400 border-gray-700'
                }`}
              >
                <ShieldCheck size={14} />
                <span>Swing Delivery</span>
              </button>
            </div>
          </div>

          {/* Slippage & Transaction Costs Toggle */}
          <div className="p-3 bg-gray-900/80 rounded-xl border border-gray-800 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-gray-300 block flex items-center gap-1">
                <Receipt size={14} className="text-orange-400" />
                Include Brokerage & STT Taxes
              </span>
              <span className="text-[10px] text-gray-400">Includes 0.05% Slippage + Brokerage, STT, Exchange fees</span>
            </div>
            <input
              type="checkbox"
              checked={includeCosts}
              onChange={(e) => setIncludeCosts(e.target.checked)}
              className="w-4 h-4 accent-orange-500 cursor-pointer"
            />
          </div>

          {/* SL / TP Controls */}
          <div className="grid grid-cols-2 gap-3 font-mono text-xs">
            <div>
              <label className="text-[10px] text-red-400 font-sans block font-semibold">Stop Loss %</label>
              <input
                type="number"
                step="0.1"
                value={stopLossPct}
                onChange={(e) => setStopLossPct(parseFloat(e.target.value))}
                className="w-full bg-gray-900 border border-gray-700 rounded-lg p-2 text-white font-bold"
              />
            </div>
            <div>
              <label className="text-[10px] text-emerald-400 font-sans block font-semibold">Take Profit % (1:2.5 RR)</label>
              <input
                type="number"
                step="0.1"
                value={takeProfitPct}
                onChange={(e) => setTakeProfitPct(parseFloat(e.target.value))}
                className="w-full bg-gray-900 border border-gray-700 rounded-lg p-2 text-white font-bold"
              />
            </div>
          </div>

          {/* Execute Backtest Button */}
          <button
            onClick={handleExecuteBacktest}
            disabled={isRunning}
            className="w-full py-3 bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 text-white font-black text-xs uppercase tracking-wider rounded-xl transition shadow-lg shadow-orange-500/20 flex items-center justify-center gap-2"
          >
            {isRunning ? (
              <span>Running Backtest...</span>
            ) : (
              <>
                <Play size={16} fill="white" />
                <span>Execute Quant Backtest</span>
              </>
            )}
          </button>
        </div>

        {/* Right Column (2 Cols): Results & Canvas Chart */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Error Alert */}
          {errorMessage && (
            <div className="p-4 bg-red-500/10 border border-red-500/40 rounded-2xl text-red-400 text-xs font-semibold">
              ⚠️ {errorMessage}
            </div>
          )}

          {/* Performance Summary Metrics Cards */}
          {backtestResults && backtestResults.summary && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 font-mono">
                
                <div className="p-3.5 bg-gray-900/80 rounded-xl border border-gray-800">
                  <span className="text-[10px] text-gray-400 font-sans uppercase font-semibold block">Net Profit (After Costs)</span>
                  <span className={`text-base font-black ${backtestResults.summary.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                    ₹{backtestResults.summary.netProfit.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  </span>
                  <span className="text-[10px] text-gray-400 block font-sans">
                    ({backtestResults.summary.netProfitPct.toFixed(2)}% Return)
                  </span>
                </div>

                <div className="p-3.5 bg-gray-900/80 rounded-xl border border-gray-800">
                  <span className="text-[10px] text-gray-400 font-sans uppercase font-semibold block">Win Rate %</span>
                  <span className="text-base font-black text-emerald-400">
                    {backtestResults.summary.winRatePct.toFixed(1)}%
                  </span>
                  <span className="text-[10px] text-gray-400 block font-sans">
                    {backtestResults.summary.winCount} Wins / {backtestResults.summary.lossCount} Losses
                  </span>
                </div>

                <div className="p-3.5 bg-gray-900/80 rounded-xl border border-gray-800">
                  <span className="text-[10px] text-gray-400 font-sans uppercase font-semibold block">Profit Factor / Expectancy</span>
                  <span className="text-base font-black text-orange-400">
                    {backtestResults.summary.profitFactor.toFixed(2)}
                  </span>
                  <span className="text-[10px] text-gray-400 block font-sans">
                    Expectancy: +₹{backtestResults.summary.expectancy.toFixed(1)}/trade
                  </span>
                </div>

                <div className="p-3.5 bg-gray-900/80 rounded-xl border border-gray-800">
                  <span className="text-[10px] text-gray-400 font-sans uppercase font-semibold block">Regulatory Costs & Taxes</span>
                  <span className="text-base font-black text-amber-400">
                    ₹{backtestResults.summary.totalTransactionCosts.toFixed(2)}
                  </span>
                  <span className="text-[10px] text-gray-400 block font-sans">
                    Brokerage, STT, Exchange fees
                  </span>
                </div>

              </div>

              {/* Chart Visualizer */}
              <div className="glass-panel p-4 rounded-2xl border border-gray-800 bg-gray-900/60 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-300 flex items-center gap-2">
                    <TrendingUp size={14} className="text-orange-400" />
                    Historical Trade Markers on {selectedAsset}
                  </h3>
                  <button
                    onClick={handleExportCSV}
                    className="py-1 px-3 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs font-bold rounded-lg border border-gray-700 transition flex items-center gap-1.5"
                  >
                    <Download size={13} />
                    <span>Export Trades CSV</span>
                  </button>
                </div>

                <div ref={chartContainerRef} className="w-full rounded-xl overflow-hidden border border-gray-800" />
              </div>

              {/* Trade Log Table */}
              <div className="glass-panel p-4 rounded-2xl border border-gray-800 bg-gray-900/60 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-300">
                  Simulated Trade Execution Log ({backtestResults.trades.length} Trades)
                </h3>

                <div className="overflow-x-auto max-h-64 overflow-y-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-gray-800/80 text-gray-400 uppercase text-[10px] sticky top-0">
                      <tr>
                        <th className="p-2">Trade ID</th>
                        <th className="p-2">Type</th>
                        <th className="p-2">Entry Price</th>
                        <th className="p-2">Exit Price</th>
                        <th className="p-2">Net P&L (₹)</th>
                        <th className="p-2">Costs (₹)</th>
                        <th className="p-2">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800">
                      {backtestResults.trades.map((t) => (
                        <tr key={t.id} className="hover:bg-gray-800/40">
                          <td className="p-2 font-bold text-gray-300">{t.id}</td>
                          <td className="p-2">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              t.type === 'BUY' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'
                            }`}>
                              {t.type}
                            </span>
                          </td>
                          <td className="p-2">₹{t.entryPrice.toFixed(2)}</td>
                          <td className="p-2">₹{t.exitPrice.toFixed(2)}</td>
                          <td className={`p-2 font-bold ${t.netPnl >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                            {t.netPnl >= 0 ? '+' : ''}₹{t.netPnl.toFixed(2)} ({t.pnlPct.toFixed(2)}%)
                          </td>
                          <td className="p-2 text-amber-400">₹{t.costs.toFixed(2)}</td>
                          <td className="p-2 text-[10px] text-gray-400 font-sans">{t.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}

          {!backtestResults && !errorMessage && (
            <div className="glass-panel p-12 text-center rounded-2xl border border-gray-800 bg-gray-900/40 space-y-3">
              <Zap size={36} className="mx-auto text-gray-600 animate-pulse" />
              <h3 className="text-sm font-bold text-gray-300">Ready to Execute Quant Backtest</h3>
              <p className="text-xs text-gray-400 max-w-md mx-auto">
                Configure your target stock symbol, strategy, and risk-to-reward rules on the left panel and click <strong>Execute Quant Backtest</strong>.
              </p>
            </div>
          )}

        </div>

      </main>
    </div>
  );
}
