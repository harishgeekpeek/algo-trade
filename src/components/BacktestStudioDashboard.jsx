import React, { useState, useEffect } from 'react';
import {
  Play,
  TrendingUp,
  TrendingDown,
  BarChart2,
  PieChart,
  Clock,
  Shield,
  Zap,
  RotateCcw,
  CheckCircle,
  AlertTriangle,
  FileText,
  Trash2,
  Eye,
  Filter,
  ArrowUpDown,
  Download,
  Info,
  DollarSign,
  Layers,
  Settings,
  Calendar,
  X
} from 'lucide-react';
import {
  runBacktestAPI,
  fetchBacktestHistoryAPI,
  fetchBacktestDetailsAPI,
  deleteBacktestAPI,
} from '../services/backtestApiService';
import { STRATEGIES } from '../services/strategyEngine';

export default function BacktestStudioDashboard({ onClose }) {
  const [activeTab, setActiveTab] = useState('STUDIO'); // 'STUDIO' | 'HISTORY'

  // Configuration Form State
  const [symbol, setSymbol] = useState('RELIANCE');
  const [timeframe, setTimeframe] = useState('1m');
  const [initialCapital, setInitialCapital] = useState(100000);
  const [strategyId, setStrategyId] = useState('MULTI_CONFLUENCE');
  const [sizingModel, setSizingModel] = useState('FIXED_CAPITAL_ALLOCATION');
  const [allocationPct, setAllocationPct] = useState(10);
  const [fixedQuantity, setFixedQuantity] = useState(100);
  const [riskPerTradePct, setRiskPerTradePct] = useState(1.0);
  const [stopLossPct, setStopLossPct] = useState(0.8);
  const [takeProfitPct, setTakeProfitPct] = useState(2.0);
  const [slippagePct, setSlippagePct] = useState(0.05);
  const [costPreset, setCostPreset] = useState('INDIAN_EQUITY_MIS');
  const [collisionMode, setCollisionMode] = useState('CONSERVATIVE');
  const [executionModel, setExecutionModel] = useState('NEXT_CANDLE_OPEN');
  const [lastEntryTimeStr, setLastEntryTimeStr] = useState('15:00');
  const [squareOffTimeStr, setSquareOffTimeStr] = useState('15:15');
  const [maxOpenPositions, setMaxOpenPositions] = useState(10);
  const [maxTradesPerDay, setMaxTradesPerDay] = useState(10);
  const [maxDailyLossAmount, setMaxDailyLossAmount] = useState(5000);

  // Execution & Output State
  const [isRunning, setIsRunning] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [currentResult, setCurrentResult] = useState(null);

  // Trade Table Filter & Sort State
  const [tradeFilterSide, setTradeFilterSide] = useState('ALL');
  const [tradeFilterResult, setTradeFilterResult] = useState('ALL');
  const [tradeFilterReason, setTradeFilterReason] = useState('ALL');
  const [tradeSortKey, setTradeSortKey] = useState('entryTime');
  const [tradeSortOrder, setTradeSortOrder] = useState('desc');

  // Trade Detail Modal State
  const [selectedTradeDetail, setSelectedTradeDetail] = useState(null);

  // Backtest History State
  const [historyList, setHistoryList] = useState([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // Load History on Mount
  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    setIsLoadingHistory(true);
    const res = await fetchBacktestHistoryAPI();
    if (res && res.success) {
      setHistoryList(res.backtests || []);
    }
    setIsLoadingHistory(false);
  };

  // Run Backtest Action
  const handleRunBacktest = async (e) => {
    e.preventDefault();
    setIsRunning(true);
    setErrorMessage('');
    setCurrentResult(null);

    const config = {
      symbol,
      strategyId,
      timeframe,
      initialCapital: Number(initialCapital),
      sizingModel,
      allocationPct: Number(allocationPct),
      fixedQuantity: Number(fixedQuantity),
      riskPerTradePct: Number(riskPerTradePct),
      stopLossPct: Number(stopLossPct),
      takeProfitPct: Number(takeProfitPct),
      slippagePct: Number(slippagePct),
      costPreset,
      collisionMode,
      executionModel,
      lastEntryTimeStr,
      squareOffTimeStr,
      maxOpenPositions: Number(maxOpenPositions),
      maxTradesPerDay: Number(maxTradesPerDay),
      maxDailyLossAmount: Number(maxDailyLossAmount),
      isIntradayMode: true,
    };

    const res = await runBacktestAPI(config);
    if (res && res.success) {
      setCurrentResult(res.result);
      loadHistory();
    } else {
      setErrorMessage(res.error || (res.errors ? res.errors.join(', ') : 'Backtest failed to execute.'));
    }

    setIsRunning(false);
  };

  // Delete History Action
  const handleDeleteHistory = async (backtestId) => {
    if (window.confirm(`Delete backtest ${backtestId}?`)) {
      const res = await deleteBacktestAPI(backtestId);
      if (res && res.success) {
        if (currentResult && currentResult.backtestId === backtestId) {
          setCurrentResult(null);
        }
        loadHistory();
      }
    }
  };

  // Load Details Action
  const handleViewHistoryDetails = async (backtestId) => {
    const res = await fetchBacktestDetailsAPI(backtestId);
    if (res && res.success) {
      setCurrentResult(res.backtest);
      setActiveTab('STUDIO');
    }
  };

  // Trade Table Filtering & Sorting
  const getFilteredTrades = () => {
    if (!currentResult || !currentResult.trades) return [];

    return currentResult.trades
      .filter((t) => {
        if (tradeFilterSide !== 'ALL' && t.side !== tradeFilterSide) return false;
        if (tradeFilterResult === 'WIN' && t.netPnl <= 0) return false;
        if (tradeFilterResult === 'LOSS' && t.netPnl > 0) return false;
        if (tradeFilterReason === 'SL' && !t.exitReason.includes('Stop Loss')) return false;
        if (tradeFilterReason === 'TP' && !t.exitReason.includes('Take Profit')) return false;
        if (tradeFilterReason === 'SQUARE_OFF' && !t.exitReason.includes('Square-Off')) return false;
        return true;
      })
      .sort((a, b) => {
        let valA = a[tradeSortKey];
        let valB = b[tradeSortKey];
        if (typeof valA === 'string') valA = new Date(valA).getTime();
        if (typeof valB === 'string') valB = new Date(valB).getTime();

        return tradeSortOrder === 'asc' ? valA - valB : valB - valA;
      });
  };

  const filteredTrades = getFilteredTrades();

  return (
    <div className="fixed inset-0 z-50 bg-[#0a0e17] text-white flex flex-col overflow-hidden font-sans">
      
      {/* Top Header Bar */}
      <div className="bg-[#0b0f19] border-b border-gray-800/80 px-6 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center font-black text-slate-950 shadow-lg shadow-orange-500/20">
            <BarChart2 size={20} className="fill-slate-950 stroke-none" />
          </div>
          <div>
            <h2 className="text-base font-black tracking-tight text-white font-mono leading-none">
              QUANT BACKTEST STUDIO
            </h2>
            <span className="text-[10px] text-gray-400 font-sans tracking-wide">
              Event-Driven Intraday Simulation Engine
            </span>
          </div>
        </div>

        {/* Tab Selector Buttons */}
        <div className="flex items-center gap-2 bg-gray-900 border border-gray-800 rounded-xl p-1 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('STUDIO')}
            className={`px-3.5 py-1.5 rounded-lg transition flex items-center gap-1.5 ${
              activeTab === 'STUDIO' ? 'bg-orange-500 text-slate-950 font-bold' : 'text-gray-400 hover:text-white'
            }`}
          >
            <Zap size={14} />
            <span>Studio Console</span>
          </button>

          <button
            onClick={() => setActiveTab('HISTORY')}
            className={`px-3.5 py-1.5 rounded-lg transition flex items-center gap-1.5 ${
              activeTab === 'HISTORY' ? 'bg-orange-500 text-slate-950 font-bold' : 'text-gray-400 hover:text-white'
            }`}
          >
            <Clock size={14} />
            <span>Backtest History ({historyList.length})</span>
          </button>
        </div>

        {/* Close Button */}
        <button
          onClick={onClose}
          className="p-1.5 bg-gray-900 hover:bg-gray-800 text-gray-400 hover:text-white rounded-xl border border-gray-800 transition"
        >
          <X size={20} />
        </button>
      </div>

      {/* Main Workspace Body */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        {activeTab === 'HISTORY' ? (
          
          /* BACKTEST HISTORY TAB */
          <div className="max-w-6xl mx-auto space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-300 font-mono uppercase tracking-wider">
                Saved Backtest Results ({historyList.length})
              </h3>
              <button
                onClick={loadHistory}
                className="px-3 py-1.5 bg-gray-900 hover:bg-gray-800 border border-gray-800 rounded-xl text-xs font-semibold text-gray-300 transition flex items-center gap-1.5"
              >
                <RotateCcw size={13} />
                <span>Refresh History</span>
              </button>
            </div>

            {isLoadingHistory ? (
              <div className="text-center py-12 text-gray-400 text-xs">Loading historical backtests from MongoDB...</div>
            ) : historyList.length === 0 ? (
              <div className="bg-gray-900/50 border border-gray-800/80 rounded-2xl p-12 text-center text-gray-400">
                <FileText size={32} className="mx-auto mb-2 opacity-50" />
                <p className="text-xs font-medium">No saved backtests found. Run your first simulation from the Studio tab!</p>
              </div>
            ) : (
              <div className="bg-gray-900/80 border border-gray-800 rounded-2xl overflow-hidden shadow-xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-950/80 text-gray-400 font-mono border-b border-gray-800">
                      <tr>
                        <th className="p-3">Backtest ID</th>
                        <th className="p-3">Symbol</th>
                        <th className="p-3">Strategy</th>
                        <th className="p-3">Timeframe</th>
                        <th className="p-3">Date Range</th>
                        <th className="p-3">Return %</th>
                        <th className="p-3">Net P&L</th>
                        <th className="p-3">Win Rate</th>
                        <th className="p-3">Max DD</th>
                        <th className="p-3">Trades</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800/60 font-mono">
                      {historyList.map((item) => {
                        const m = item.summaryMetrics || {};
                        return (
                          <tr key={item.backtestId} className="hover:bg-gray-800/40 transition">
                            <td className="p-3 font-bold text-orange-400">{item.backtestId}</td>
                            <td className="p-3 text-white font-bold">{item.symbol}</td>
                            <td className="p-3 text-gray-300">{item.strategy}</td>
                            <td className="p-3 text-gray-400">{item.timeframe}</td>
                            <td className="p-3 text-gray-400">{item.startDate} to {item.endDate}</td>
                            <td className={`p-3 font-bold ${m.returnPct >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                              {m.returnPct >= 0 ? '+' : ''}{m.returnPct}%
                            </td>
                            <td className={`p-3 font-bold ${m.netPnl >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                              ₹{m.netPnl?.toLocaleString('en-IN')}
                            </td>
                            <td className="p-3 text-gray-300">{m.winRatePct}%</td>
                            <td className="p-3 text-red-400">-{m.maxDrawdownPct}%</td>
                            <td className="p-3 text-gray-300">{m.totalTrades}</td>
                            <td className="p-3 text-right space-x-2">
                              <button
                                onClick={() => handleViewHistoryDetails(item.backtestId)}
                                className="px-2.5 py-1 bg-orange-500/20 hover:bg-orange-500 text-orange-400 hover:text-slate-950 font-bold rounded-lg transition text-[11px]"
                              >
                                Load Results
                              </button>
                              <button
                                onClick={() => handleDeleteHistory(item.backtestId)}
                                className="p-1 bg-gray-800 hover:bg-red-500/20 text-gray-400 hover:text-red-400 rounded-lg transition"
                              >
                                <Trash2 size={13} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : (
          
          /* STUDIO CONSOLE TAB */
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 max-w-7xl mx-auto">
            
            {/* LEFT COLUMN: BACKTEST CONFIGURATION PANEL */}
            <div className="lg:col-span-1 bg-gray-900/90 border border-gray-800 rounded-2xl p-4 space-y-4 shadow-xl">
              <div className="flex items-center gap-2 border-b border-gray-800 pb-3">
                <Settings size={16} className="text-orange-400" />
                <h3 className="text-sm font-bold text-white font-mono uppercase tracking-wider">
                  Backtest Parameters
                </h3>
              </div>

              <form onSubmit={handleRunBacktest} className="space-y-3.5 text-xs font-sans">
                
                {/* Stock Symbol */}
                <div>
                  <label className="text-[11px] font-semibold text-gray-400 block mb-1">Stock Ticker Symbol</label>
                  <input
                    type="text"
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                    className="w-full bg-gray-950 border border-gray-800 text-white rounded-xl px-3 py-1.5 focus:outline-none focus:border-orange-500 font-mono uppercase font-bold"
                  />
                </div>

                {/* Timeframe & Capital */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-semibold text-gray-400 block mb-1">Timeframe</label>
                    <select
                      value={timeframe}
                      onChange={(e) => setTimeframe(e.target.value)}
                      className="w-full bg-gray-950 border border-gray-800 text-white rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-orange-500 font-mono"
                    >
                      <option value="1m">1m Intraday</option>
                      <option value="5m">5m Intraday</option>
                      <option value="15m">15m Intraday</option>
                      <option value="1h">1h Swing</option>
                      <option value="1d">1d Daily</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-gray-400 block mb-1">Capital (₹)</label>
                    <input
                      type="number"
                      value={initialCapital}
                      onChange={(e) => setInitialCapital(e.target.value)}
                      className="w-full bg-gray-950 border border-gray-800 text-white rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-orange-500 font-mono"
                    />
                  </div>
                </div>

                {/* Strategy Selector */}
                <div>
                  <label className="text-[11px] font-semibold text-gray-400 block mb-1">Quantitative Strategy</label>
                  <select
                    value={strategyId}
                    onChange={(e) => setStrategyId(e.target.value)}
                    className="w-full bg-gray-950 border border-gray-800 text-white rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-orange-500 font-mono"
                  >
                    {STRATEGIES.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>

                {/* Position Sizing Model */}
                <div>
                  <label className="text-[11px] font-semibold text-gray-400 block mb-1">Position Sizing Model</label>
                  <select
                    value={sizingModel}
                    onChange={(e) => setSizingModel(e.target.value)}
                    className="w-full bg-gray-950 border border-gray-800 text-white rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-orange-500 font-mono"
                  >
                    <option value="FIXED_CAPITAL_ALLOCATION">Fixed Capital % (10%)</option>
                    <option value="FIXED_QUANTITY">Fixed Quantity (Shares)</option>
                    <option value="RISK_BASED">Risk-Based (% Capital / SL Risk)</option>
                  </select>
                </div>

                {/* SL, TP & Slippage */}
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold text-gray-400 block mb-1">SL %</label>
                    <input
                      type="number"
                      step="0.1"
                      value={stopLossPct}
                      onChange={(e) => setStopLossPct(e.target.value)}
                      className="w-full bg-gray-950 border border-gray-800 text-white rounded-xl px-2 py-1.5 focus:outline-none focus:border-orange-500 font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-gray-400 block mb-1">TP %</label>
                    <input
                      type="number"
                      step="0.1"
                      value={takeProfitPct}
                      onChange={(e) => setTakeProfitPct(e.target.value)}
                      className="w-full bg-gray-950 border border-gray-800 text-white rounded-xl px-2 py-1.5 focus:outline-none focus:border-orange-500 font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-gray-400 block mb-1">Slippage %</label>
                    <input
                      type="number"
                      step="0.01"
                      value={slippagePct}
                      onChange={(e) => setSlippagePct(e.target.value)}
                      className="w-full bg-gray-950 border border-gray-800 text-white rounded-xl px-2 py-1.5 focus:outline-none focus:border-orange-500 font-mono"
                    />
                  </div>
                </div>

                {/* Cost Preset & Intrabar Collision */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold text-gray-400 block mb-1">Cost Preset</label>
                    <select
                      value={costPreset}
                      onChange={(e) => setCostPreset(e.target.value)}
                      className="w-full bg-gray-950 border border-gray-800 text-white rounded-xl px-2 py-1.5 focus:outline-none focus:border-orange-500 font-mono text-[11px]"
                    >
                      <option value="INDIAN_EQUITY_MIS">NSE Intraday MIS</option>
                      <option value="FLAT_PERCENTAGE">0.1% Flat Fee</option>
                      <option value="ZERO_COST">Zero Cost</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-gray-400 block mb-1">Intrabar SL/TP</label>
                    <select
                      value={collisionMode}
                      onChange={(e) => setCollisionMode(e.target.value)}
                      className="w-full bg-gray-950 border border-gray-800 text-white rounded-xl px-2 py-1.5 focus:outline-none focus:border-orange-500 font-mono text-[11px]"
                    >
                      <option value="CONSERVATIVE">SL First (Conservative)</option>
                      <option value="OPTIMISTIC">TP First (Optimistic)</option>
                    </select>
                  </div>
                </div>

                {/* Entry Model & MIS Cutoff */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold text-gray-400 block mb-1">Entry Fill Model</label>
                    <select
                      value={executionModel}
                      onChange={(e) => setExecutionModel(e.target.value)}
                      className="w-full bg-gray-950 border border-gray-800 text-white rounded-xl px-2 py-1.5 focus:outline-none focus:border-orange-500 font-mono text-[11px]"
                    >
                      <option value="NEXT_CANDLE_OPEN">Next Candle Open</option>
                      <option value="SAME_CANDLE_CLOSE">Same Candle Close</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-gray-400 block mb-1">Square-Off Time</label>
                    <input
                      type="text"
                      value={squareOffTimeStr}
                      onChange={(e) => setSquareOffTimeStr(e.target.value)}
                      className="w-full bg-gray-950 border border-gray-800 text-white rounded-xl px-2 py-1.5 focus:outline-none focus:border-orange-500 font-mono text-[11px]"
                    />
                  </div>
                </div>

                {/* Submit Action Button */}
                <button
                  type="submit"
                  disabled={isRunning}
                  className="w-full mt-2 py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 font-black text-slate-950 rounded-xl transition shadow-lg shadow-orange-500/20 flex items-center justify-center gap-2 font-mono"
                >
                  {isRunning ? (
                    <span>Running Backtest...</span>
                  ) : (
                    <>
                      <Play size={16} className="fill-slate-950 stroke-none" />
                      <span>EXECUTE BACKTEST</span>
                    </>
                  )}
                </button>
              </form>
            </div>

            {/* RIGHT COLUMN (3 COLS): RESULTS, CHARTS, METRICS & TRADE LEDGER */}
            <div className="lg:col-span-3 space-y-6">
              
              {errorMessage && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4 text-red-400 text-xs flex items-start gap-3">
                  <AlertTriangle size={18} className="shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold block">Backtest Execution Error:</strong>
                    <span>{errorMessage}</span>
                  </div>
                </div>
              )}

              {!currentResult ? (
                <div className="bg-gray-900/50 border border-gray-800 rounded-2xl p-16 text-center text-gray-400 space-y-3">
                  <BarChart2 size={48} className="mx-auto text-orange-400 opacity-60" />
                  <h3 className="text-base font-bold text-white font-mono">Ready to Simulate Strategy</h3>
                  <p className="text-xs max-w-md mx-auto">
                    Configure your strategy parameters on the left panel and click <strong>EXECUTE BACKTEST</strong> to run an event-driven historical simulation with zero look-ahead bias.
                  </p>
                </div>
              ) : (
                <>
                  {/* SUMMARY PERFORMANCE METRICS CARDS */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    
                    {/* Net Profit Card */}
                    <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-3.5 font-mono shadow-md">
                      <span className="text-[10px] text-gray-400 font-sans block uppercase font-bold">Net Profit</span>
                      <div className={`text-lg font-black mt-1 ${currentResult.summaryMetrics.netPnl >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                        ₹{currentResult.summaryMetrics.netPnl?.toLocaleString('en-IN')}
                      </div>
                      <span className={`text-[10px] font-bold ${currentResult.summaryMetrics.returnPct >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                        {currentResult.summaryMetrics.returnPct >= 0 ? '+' : ''}{currentResult.summaryMetrics.returnPct}% Return
                      </span>
                    </div>

                    {/* Win Rate Card */}
                    <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-3.5 font-mono shadow-md">
                      <span className="text-[10px] text-gray-400 font-sans block uppercase font-bold">Win Rate</span>
                      <div className="text-lg font-black text-white mt-1">
                        {currentResult.summaryMetrics.winRatePct}%
                      </div>
                      <span className="text-[10px] text-gray-400">
                        {currentResult.summaryMetrics.winningTrades} W / {currentResult.summaryMetrics.losingTrades} L ({currentResult.summaryMetrics.totalTrades} Total)
                      </span>
                    </div>

                    {/* Profit Factor & Expectancy Card */}
                    <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-3.5 font-mono shadow-md">
                      <span className="text-[10px] text-gray-400 font-sans block uppercase font-bold">Profit Factor</span>
                      <div className="text-lg font-black text-orange-400 mt-1">
                        {currentResult.summaryMetrics.profitFactor}
                      </div>
                      <span className="text-[10px] text-gray-400">
                        Expectancy: ₹{currentResult.summaryMetrics.expectancy}
                      </span>
                    </div>

                    {/* Sharpe & Max Drawdown Card */}
                    <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-3.5 font-mono shadow-md">
                      <span className="text-[10px] text-gray-400 font-sans block uppercase font-bold">Sharpe / Max DD</span>
                      <div className="text-lg font-black text-white mt-1">
                        {currentResult.summaryMetrics.sharpeRatio} <span className="text-xs text-red-400 font-normal">(-{currentResult.summaryMetrics.maxDrawdownPct}%)</span>
                      </div>
                      <span className="text-[10px] text-gray-400">
                        Sortino: {currentResult.summaryMetrics.sortinoRatio}
                      </span>
                    </div>

                  </div>

                  {/* DATA QUALITY & ASSUMPTIONS BANNER */}
                  <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-4 text-xs font-mono flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4 text-gray-300">
                      <div><strong className="text-gray-400">Loaded:</strong> {currentResult.dataQuality?.totalRaw} candles</div>
                      <div><strong className="text-gray-400">Valid:</strong> {currentResult.dataQuality?.validCandles}</div>
                      <div><strong className="text-gray-400">Duplicates Removed:</strong> {currentResult.dataQuality?.duplicatesCount}</div>
                      <div><strong className="text-gray-400">Trading Days:</strong> {currentResult.dataQuality?.tradingDaysCount}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 bg-orange-500/10 text-orange-400 border border-orange-500/20 rounded font-bold">
                        {currentResult.executionAssumptions?.executionModel}
                      </span>
                      <span className="px-2 py-0.5 bg-gray-800 text-gray-300 rounded">
                        {currentResult.executionAssumptions?.collisionMode} Intrabar
                      </span>
                    </div>
                  </div>

                  {/* TRADE LEDGER TABLE WITH FILTERS */}
                  <div className="bg-gray-900/90 border border-gray-800 rounded-2xl p-4 space-y-4 shadow-xl">
                    
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-800 pb-3">
                      <h3 className="text-sm font-bold text-white font-mono uppercase tracking-wider flex items-center gap-2">
                        <FileText size={16} className="text-orange-400" />
                        <span>Simulated Trade Ledger ({filteredTrades.length})</span>
                      </h3>

                      {/* Filters */}
                      <div className="flex items-center gap-2 text-xs font-mono">
                        <select
                          value={tradeFilterSide}
                          onChange={(e) => setTradeFilterSide(e.target.value)}
                          className="bg-gray-950 border border-gray-800 text-gray-300 rounded-lg px-2 py-1 focus:outline-none"
                        >
                          <option value="ALL">Side: All</option>
                          <option value="BUY">BUY Only</option>
                          <option value="SELL">SELL Only</option>
                        </select>

                        <select
                          value={tradeFilterResult}
                          onChange={(e) => setTradeFilterResult(e.target.value)}
                          className="bg-gray-950 border border-gray-800 text-gray-300 rounded-lg px-2 py-1 focus:outline-none"
                        >
                          <option value="ALL">Result: All</option>
                          <option value="WIN">Winners Only</option>
                          <option value="LOSS">Losses Only</option>
                        </select>
                      </div>
                    </div>

                    {/* Table */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs font-mono">
                        <thead className="bg-gray-950/80 text-gray-400 border-b border-gray-800">
                          <tr>
                            <th className="p-2.5">Trade ID</th>
                            <th className="p-2.5">Side</th>
                            <th className="p-2.5">Entry Time</th>
                            <th className="p-2.5">Entry Price</th>
                            <th className="p-2.5">Qty</th>
                            <th className="p-2.5">Exit Price</th>
                            <th className="p-2.5">Exit Reason</th>
                            <th className="p-2.5">Net P&L</th>
                            <th className="p-2.5 text-right">Details</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-800/50">
                          {filteredTrades.map((trade) => (
                            <tr key={trade.id} className="hover:bg-gray-800/40 transition">
                              <td className="p-2.5 font-bold text-gray-300">{trade.id}</td>
                              <td className="p-2.5">
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  trade.side === 'BUY' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-red-500/10 text-red-400 border border-red-500/20'
                                }`}>
                                  {trade.side}
                                </span>
                              </td>
                              <td className="p-2.5 text-gray-400">{trade.entryTime?.split('T')[0]}</td>
                              <td className="p-2.5 text-white font-bold">₹{trade.entryPrice}</td>
                              <td className="p-2.5 text-gray-300">{trade.quantity}</td>
                              <td className="p-2.5 text-white font-bold">₹{trade.exitPrice}</td>
                              <td className="p-2.5 text-gray-400 truncate max-w-xs">{trade.exitReason}</td>
                              <td className={`p-2.5 font-bold ${trade.netPnl >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                                {trade.netPnl >= 0 ? '+' : ''}₹{trade.netPnl} ({trade.pnlPct}%)
                              </td>
                              <td className="p-2.5 text-right">
                                <button
                                  onClick={() => setSelectedTradeDetail(trade)}
                                  className="p-1 bg-gray-800 hover:bg-orange-500/20 text-orange-400 rounded-lg transition"
                                  title="View Complete Lifecycle Audit"
                                >
                                  <Eye size={14} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                  </div>

                </>
              )}

            </div>

          </div>
        )}
      </div>

      {/* TRADE LIFECYCLE DETAIL MODAL */}
      {selectedTradeDetail && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl font-mono text-xs">
            <div className="flex items-center justify-between border-b border-gray-800 pb-3">
              <h4 className="font-bold text-white text-sm flex items-center gap-2">
                <FileText size={16} className="text-orange-400" />
                <span>Trade Lifecycle Audit: {selectedTradeDetail.id}</span>
              </h4>
              <button
                onClick={() => setSelectedTradeDetail(null)}
                className="p-1 bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white rounded-lg"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2.5 text-gray-300">
              <div className="flex justify-between py-1 border-b border-gray-800/60">
                <span className="text-gray-400">Asset & Strategy:</span>
                <strong className="text-white">{selectedTradeDetail.symbol} ({selectedTradeDetail.strategy})</strong>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-800/60">
                <span className="text-gray-400">Side & Quantity:</span>
                <strong className={selectedTradeDetail.side === 'BUY' ? 'text-emerald-400' : 'text-red-400'}>
                  {selectedTradeDetail.side} ({selectedTradeDetail.quantity} shares)
                </strong>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-800/60">
                <span className="text-gray-400">Signal Candle Time:</span>
                <span>{selectedTradeDetail.auditTrail?.signalCandleTime}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-800/60">
                <span className="text-gray-400">Entry Fill Time & Price:</span>
                <span className="text-white font-bold">{selectedTradeDetail.entryTime} @ ₹{selectedTradeDetail.entryPrice}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-800/60">
                <span className="text-gray-400">Stop Loss / Target:</span>
                <span>SL: ₹{selectedTradeDetail.stopLoss} | TP: ₹{selectedTradeDetail.target}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-800/60">
                <span className="text-gray-400">Exit Time & Price:</span>
                <span className="text-white font-bold">{selectedTradeDetail.exitTime} @ ₹{selectedTradeDetail.exitPrice}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-800/60">
                <span className="text-gray-400">Exit Reason:</span>
                <span className="text-amber-400">{selectedTradeDetail.exitReason}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-800/60">
                <span className="text-gray-400">Taxes & Charges:</span>
                <span className="text-red-400">₹{selectedTradeDetail.taxesAndCharges}</span>
              </div>
              <div className="flex justify-between py-1 pt-2 font-bold text-sm">
                <span>Net P&L:</span>
                <span className={selectedTradeDetail.netPnl >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                  {selectedTradeDetail.netPnl >= 0 ? '+' : ''}₹{selectedTradeDetail.netPnl} ({selectedTradeDetail.pnlPct}%)
                </span>
              </div>
            </div>

            <button
              onClick={() => setSelectedTradeDetail(null)}
              className="w-full py-2 bg-gray-800 hover:bg-gray-700 font-bold text-white rounded-xl transition mt-4"
            >
              Close Lifecycle Audit
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
