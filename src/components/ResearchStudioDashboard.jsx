import React, { useState, useEffect } from 'react';
import {
  runOptimizationAPI,
  runWalkForwardAPI,
  runMonteCarloAPI,
  runStrategyComparisonAPI,
  fetchOptimizationHistoryAPI,
} from '../services/researchApiService';

export default function ResearchStudioDashboard({ onClose }) {
  const [activeTab, setActiveTab] = useState('OPTIMIZE'); // OPTIMIZE | STABILITY | WALK_FORWARD | MONTE_CARLO | REGIME | COMPARISON | HISTORY

  // Form State
  const [symbol, setSymbol] = useState('RELIANCE');
  const [timeframe, setTimeframe] = useState('5m');
  const [strategyId, setStrategyId] = useState('MULTI_CONFLUENCE');
  const [rankingMode, setRankingMode] = useState('BEST_RISK_ADJUSTED');

  // Parameter Ranges State
  const [ranges, setRanges] = useState({
    stopLossPct: { min: 0.5, max: 1.5, step: 0.5 },
    takeProfitPct: { min: 1.5, max: 3.0, step: 0.5 },
    rsiPeriod: { min: 10, max: 20, step: 5 },
  });

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Results State
  const [optResult, setOptResult] = useState(null);
  const [wfResult, setWfResult] = useState(null);
  const [mcResult, setMcResult] = useState(null);
  const [compResult, setCompResult] = useState(null);
  const [historyList, setHistoryList] = useState([]);

  // Load history on mount
  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    const res = await fetchOptimizationHistoryAPI();
    if (res && res.history) {
      setHistoryList(res.history);
    }
  };

  const handleRunOptimization = async () => {
    setLoading(true);
    setErrorMsg('');

    const res = await runOptimizationAPI({
      symbol,
      timeframe,
      strategyId,
      parameterRanges: ranges,
      rankingMode,
    });

    setLoading(false);

    if (res && res.success) {
      setOptResult(res.result);
      // Auto-run Monte Carlo on out-of-sample trades if available
      if (res.result.outOfSampleResult && res.result.outOfSampleResult.tradesCount > 0) {
        handleRunMonteCarlo(res.result.outOfSampleResult.trades || []);
      }
      loadHistory();
    } else {
      setErrorMsg(res?.error || 'Failed to execute parameter optimization.');
    }
  };

  const handleRunWalkForward = async () => {
    setLoading(true);
    setErrorMsg('');
    const res = await runWalkForwardAPI({
      symbol,
      timeframe,
      strategyId,
      parameterRanges: ranges,
    });
    setLoading(false);

    if (res && res.success) {
      setWfResult(res.result);
    } else {
      setErrorMsg(res?.error || 'Failed to run Walk-Forward analysis.');
    }
  };

  const handleRunMonteCarlo = async (tradesList = []) => {
    const res = await runMonteCarloAPI({
      trades: tradesList.length > 0 ? tradesList : (optResult?.outOfSampleResult?.trades || []),
      initialCapital: 100000,
      numSimulations: 10000,
    });

    if (res && res.success) {
      setMcResult(res.result);
    }
  };

  const handleRunComparison = async () => {
    setLoading(true);
    setErrorMsg('');
    const res = await runStrategyComparisonAPI({
      symbol,
      timeframe,
      initialCapital: 100000,
    });
    setLoading(false);

    if (res && res.success) {
      setCompResult(res.result);
    } else {
      setErrorMsg(res?.error || 'Failed to compare quantitative strategies.');
    }
  };

  const getStatusBadge = (status) => {
    if (status === 'ROBUST') return <span className="px-3 py-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 rounded-md font-bold text-xs">🛡️ ROBUST</span>;
    if (status === 'CAUTION') return <span className="px-3 py-1 bg-amber-500/20 text-amber-400 border border-amber-500/40 rounded-md font-bold text-xs">⚠️ CAUTION</span>;
    if (status === 'POTENTIAL_OVERFITTING') return <span className="px-3 py-1 bg-rose-500/20 text-rose-400 border border-rose-500/40 rounded-md font-bold text-xs">🚨 POTENTIAL OVERFITTING</span>;
    return <span className="px-3 py-1 bg-purple-500/20 text-purple-400 border border-purple-500/40 rounded-md font-bold text-xs">❌ FAILED OUT-OF-SAMPLE</span>;
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#070a10]/95 backdrop-blur-xl flex flex-col text-white font-sans overflow-hidden">
      {/* Top Header Navigation */}
      <header className="px-6 py-4 border-b border-slate-800 bg-[#0d131f] flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <span className="p-2 bg-gradient-to-tr from-cyan-500 to-indigo-600 rounded-lg text-white font-black text-lg">🧪</span>
          <div>
            <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-cyan-400 via-indigo-300 to-purple-400 bg-clip-text text-transparent">
              Phase 5 Strategy Research & Optimization Studio
            </h1>
            <p className="text-xs text-slate-400">Parameter Grid Search • Out-of-Sample Validation • Walk-Forward • 10k Monte Carlo</p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-sm font-semibold transition"
        >
          ✕ Close Studio
        </button>
      </header>

      {/* Tabs Row */}
      <div className="bg-[#0b101b] border-b border-slate-800/80 px-6 py-2 flex items-center space-x-2 overflow-x-auto">
        {[
          { id: 'OPTIMIZE', label: '⚙️ Parameter Optimization' },
          { id: 'STABILITY', label: '📊 Stability & Overfitting' },
          { id: 'WALK_FORWARD', label: '🔄 Walk-Forward' },
          { id: 'MONTE_CARLO', label: '🎲 Monte Carlo (10k)' },
          { id: 'REGIME', label: '⏰ Regime & Time Breakdown' },
          { id: 'COMPARISON', label: '⚖️ Strategy Comparison' },
          { id: 'HISTORY', label: '📜 Saved Research' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 shadow-lg shadow-cyan-500/10'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
            }`}
          >
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Main Workspace Body */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {errorMsg && (
          <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-sm font-medium">
            ⚠️ {errorMsg}
          </div>
        )}

        {/* TAB 1: PARAMETER OPTIMIZATION */}
        {activeTab === 'OPTIMIZE' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left Col: Config Form */}
            <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-bold text-slate-300 uppercase tracking-wider">Search Parameters</h2>

              <div>
                <label className="text-xs text-slate-400 block mb-1">Stock Symbol</label>
                <input
                  type="text"
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                  className="w-full bg-[#121a2b] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white font-mono focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Timeframe</label>
                  <select
                    value={timeframe}
                    onChange={(e) => setTimeframe(e.target.value)}
                    className="w-full bg-[#121a2b] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:border-cyan-500 focus:outline-none"
                  >
                    <option value="1m">1 Minute</option>
                    <option value="5m">5 Minutes</option>
                    <option value="15m">15 Minutes</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1">Ranking Objective</label>
                  <select
                    value={rankingMode}
                    onChange={(e) => setRankingMode(e.target.value)}
                    className="w-full bg-[#121a2b] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:border-cyan-500 focus:outline-none"
                  >
                    <option value="BEST_RISK_ADJUSTED">Risk-Adjusted (Sharpe + PF)</option>
                    <option value="BEST_SHARPE">Best Sharpe Ratio</option>
                    <option value="BEST_SORTINO">Best Sortino Ratio</option>
                    <option value="BEST_RETURN">Best Net Return %</option>
                  </select>
                </div>
              </div>

              <div className="border-t border-slate-800 pt-4 space-y-3">
                <h3 className="text-xs font-semibold text-cyan-400">Parameter Ranges (Min → Max → Step)</h3>

                <div>
                  <span className="text-xs text-slate-400">Stop Loss % Range</span>
                  <div className="grid grid-cols-3 gap-2 mt-1">
                    <input
                      type="number"
                      step="0.1"
                      value={ranges.stopLossPct.min}
                      onChange={(e) => setRanges({ ...ranges, stopLossPct: { ...ranges.stopLossPct, min: parseFloat(e.target.value) } })}
                      className="bg-[#121a2b] border border-slate-700 text-xs text-center py-1 rounded text-white"
                      placeholder="Min"
                    />
                    <input
                      type="number"
                      step="0.1"
                      value={ranges.stopLossPct.max}
                      onChange={(e) => setRanges({ ...ranges, stopLossPct: { ...ranges.stopLossPct, max: parseFloat(e.target.value) } })}
                      className="bg-[#121a2b] border border-slate-700 text-xs text-center py-1 rounded text-white"
                      placeholder="Max"
                    />
                    <input
                      type="number"
                      step="0.1"
                      value={ranges.stopLossPct.step}
                      onChange={(e) => setRanges({ ...ranges, stopLossPct: { ...ranges.stopLossPct, step: parseFloat(e.target.value) } })}
                      className="bg-[#121a2b] border border-slate-700 text-xs text-center py-1 rounded text-white"
                      placeholder="Step"
                    />
                  </div>
                </div>

                <div>
                  <span className="text-xs text-slate-400">Take Profit % Range</span>
                  <div className="grid grid-cols-3 gap-2 mt-1">
                    <input
                      type="number"
                      step="0.1"
                      value={ranges.takeProfitPct.min}
                      onChange={(e) => setRanges({ ...ranges, takeProfitPct: { ...ranges.takeProfitPct, min: parseFloat(e.target.value) } })}
                      className="bg-[#121a2b] border border-slate-700 text-xs text-center py-1 rounded text-white"
                      placeholder="Min"
                    />
                    <input
                      type="number"
                      step="0.1"
                      value={ranges.takeProfitPct.max}
                      onChange={(e) => setRanges({ ...ranges, takeProfitPct: { ...ranges.takeProfitPct, max: parseFloat(e.target.value) } })}
                      className="bg-[#121a2b] border border-slate-700 text-xs text-center py-1 rounded text-white"
                      placeholder="Max"
                    />
                    <input
                      type="number"
                      step="0.1"
                      value={ranges.takeProfitPct.step}
                      onChange={(e) => setRanges({ ...ranges, takeProfitPct: { ...ranges.takeProfitPct, step: parseFloat(e.target.value) } })}
                      className="bg-[#121a2b] border border-slate-700 text-xs text-center py-1 rounded text-white"
                      placeholder="Step"
                    />
                  </div>
                </div>
              </div>

              <button
                onClick={handleRunOptimization}
                disabled={loading}
                className="w-full py-3 bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-bold rounded-xl text-sm transition shadow-lg shadow-cyan-500/20 disabled:opacity-50"
              >
                {loading ? '⚡ Running Grid Optimization...' : '🚀 Run Parameter Optimization'}
              </button>
            </div>

            {/* Right 2 Cols: Optimization Results Overview */}
            <div className="lg:col-span-2 space-y-4">
              {optResult ? (
                <>
                  {/* Status Banner */}
                  <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-2xl flex items-center justify-between">
                    <div>
                      <span className="text-xs text-slate-400 block">Overfitting Status Classification</span>
                      <div className="mt-1 flex items-center space-x-3">
                        {getStatusBadge(optResult.stability?.status)}
                        <span className="text-xs text-slate-300 font-medium">
                          Confidence Score: <strong className="text-cyan-400">{optResult.stability?.confidenceScore}%</strong>
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-xs text-slate-400 block">Total Grid Combinations Tested</span>
                      <span className="text-xl font-black text-white font-mono">{optResult.totalCombinationsTested}</span>
                    </div>
                  </div>

                  {/* Out of Sample Result Cards */}
                  <div className="grid grid-cols-3 gap-4">
                    <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                      <span className="text-xs text-slate-400">Out-of-Sample Return %</span>
                      <p className={`text-xl font-black mt-1 ${optResult.outOfSampleResult?.summary?.returnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {optResult.outOfSampleResult?.summary?.returnPct >= 0 ? '+' : ''}
                        {optResult.outOfSampleResult?.summary?.returnPct ?? 0}%
                      </p>
                    </div>

                    <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                      <span className="text-xs text-slate-400">Out-of-Sample Win Rate</span>
                      <p className="text-xl font-black mt-1 text-cyan-400">
                        {optResult.outOfSampleResult?.summary?.winRate ?? 0}%
                      </p>
                    </div>

                    <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                      <span className="text-xs text-slate-400">Sharpe Ratio</span>
                      <p className="text-xl font-black mt-1 text-indigo-400">
                        {optResult.outOfSampleResult?.summary?.sharpeRatio ?? 0}
                      </p>
                    </div>
                  </div>

                  {/* Top Training Combinations Table */}
                  <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-5 space-y-3">
                    <h3 className="text-sm font-bold text-slate-300">Top Parameter Combinations (Training Set)</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left text-slate-300">
                        <thead className="bg-[#121a2b] text-slate-400 uppercase">
                          <tr>
                            <th className="px-3 py-2">Rank</th>
                            <th className="px-3 py-2">Stop Loss %</th>
                            <th className="px-3 py-2">Take Profit %</th>
                            <th className="px-3 py-2">Return %</th>
                            <th className="px-3 py-2">Sharpe</th>
                            <th className="px-3 py-2">Trades</th>
                            <th className="px-3 py-2">Score</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {optResult.topTrainingCombos?.map((combo, idx) => (
                            <tr key={idx} className="hover:bg-slate-800/40">
                              <td className="px-3 py-2 font-bold text-slate-400">#{idx + 1}</td>
                              <td className="px-3 py-2 font-mono text-cyan-400">{combo.params.stopLossPct ?? 0.8}%</td>
                              <td className="px-3 py-2 font-mono text-emerald-400">{combo.params.takeProfitPct ?? 2.0}%</td>
                              <td className={`px-3 py-2 font-bold ${combo.summary.returnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {combo.summary.returnPct}%
                              </td>
                              <td className="px-3 py-2 font-mono">{combo.summary.sharpeRatio}</td>
                              <td className="px-3 py-2 font-mono">{combo.summary.totalTrades}</td>
                              <td className="px-3 py-2 font-mono text-amber-400 font-bold">{combo.score}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              ) : (
                <div className="p-12 text-center bg-[#0d1320] border border-slate-800 rounded-2xl text-slate-500 space-y-2">
                  <span className="text-3xl">⚙️</span>
                  <p className="text-sm">Configure parameter ranges and click "Run Parameter Optimization" to start search.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: STABILITY & OVERFITTING */}
        {activeTab === 'STABILITY' && (
          <div className="space-y-6">
            {optResult?.stability ? (
              <>
                <div className="p-6 bg-[#0d1320] border border-slate-800 rounded-2xl space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-lg font-bold text-white">Parameter Stability & Neighborhood Analysis</h2>
                      <p className="text-xs text-slate-400">Checks for performance cliffs around the optimal parameter set to detect overfitting.</p>
                    </div>
                    {getStatusBadge(optResult.stability.status)}
                  </div>

                  {optResult.stability.warnings?.length > 0 && (
                    <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl space-y-1">
                      <h4 className="text-xs font-bold text-rose-400 uppercase">Overfitting Warning Flags</h4>
                      {optResult.stability.warnings.map((w, idx) => (
                        <p key={idx} className="text-xs text-rose-300">
                          • {w}
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl">
                      <span className="text-xs text-slate-400">Optimal Parameter Return</span>
                      <p className="text-2xl font-black text-emerald-400 mt-1">+{optResult.stability.bestReturnPct}%</p>
                    </div>
                    <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl">
                      <span className="text-xs text-slate-400">Average Neighborhood Return</span>
                      <p className="text-2xl font-black text-cyan-400 mt-1">+{optResult.stability.avgNeighborReturnPct}%</p>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="p-12 text-center bg-[#0d1320] border border-slate-800 rounded-2xl text-slate-500">
                Run an optimization first to generate stability analysis.
              </div>
            )}
          </div>
        )}

        {/* TAB 3: WALK-FORWARD ANALYSIS */}
        {activeTab === 'WALK_FORWARD' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between bg-[#0d1320] border border-slate-800 rounded-2xl p-5">
              <div>
                <h2 className="text-sm font-bold text-white uppercase">Walk-Forward Rolling Window Analysis</h2>
                <p className="text-xs text-slate-400">Trains on rolling windows and tests on out-of-sample intervals to prevent overfitting.</p>
              </div>
              <button
                onClick={handleRunWalkForward}
                disabled={loading}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs transition"
              >
                {loading ? 'Executing...' : '🔄 Run Walk-Forward Analysis'}
              </button>
            </div>

            {wfResult ? (
              <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="grid grid-cols-3 gap-4">
                  <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl">
                    <span className="text-xs text-slate-400">Total Rolling Windows</span>
                    <p className="text-xl font-bold text-white mt-1">{wfResult.totalWindows}</p>
                  </div>
                  <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl">
                    <span className="text-xs text-slate-400">Walk-Forward Net Return %</span>
                    <p className={`text-xl font-bold mt-1 ${wfResult.finalReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {wfResult.finalReturnPct}%
                    </p>
                  </div>
                  <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl">
                    <span className="text-xs text-slate-400">Out-of-Sample Trades</span>
                    <p className="text-xl font-bold text-cyan-400 mt-1">{wfResult.totalWalkForwardTrades}</p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left text-slate-300">
                    <thead className="bg-[#121a2b] text-slate-400 uppercase">
                      <tr>
                        <th className="px-3 py-2">Window</th>
                        <th className="px-3 py-2">Train Return %</th>
                        <th className="px-3 py-2">Test Return %</th>
                        <th className="px-3 py-2">Test Win Rate</th>
                        <th className="px-3 py-2">Test Max DD</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {wfResult.windows?.map((w) => (
                        <tr key={w.windowNumber} className="hover:bg-slate-800/40">
                          <td className="px-3 py-2 font-bold text-slate-300">Window #{w.windowNumber}</td>
                          <td className="px-3 py-2 font-mono text-emerald-400">+{w.trainReturnPct}%</td>
                          <td className={`px-3 py-2 font-bold ${w.testReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {w.testReturnPct}%
                          </td>
                          <td className="px-3 py-2 font-mono">{w.testWinRate}%</td>
                          <td className="px-3 py-2 font-mono text-rose-400">-{w.testMaxDD}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* TAB 4: MONTE CARLO SIMULATION */}
        {activeTab === 'MONTE_CARLO' && (
          <div className="space-y-6">
            {mcResult ? (
              <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-6 space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-white">10,000 Simulation Monte Carlo Analysis</h2>
                    <p className="text-xs text-slate-400">Shuffles completed trade sequence 10,000 times to calculate confidence distribution & Risk of Ruin.</p>
                  </div>
                  <span className="px-3 py-1 bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 rounded-lg text-xs font-bold">
                    🎲 10,000 Runs
                  </span>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl">
                    <span className="text-xs text-slate-400">5th Percentile Capital (Worst 5%)</span>
                    <p className="text-xl font-bold text-rose-400 mt-1">₹{mcResult.finalCapitalPercentiles?.p5}</p>
                  </div>
                  <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl">
                    <span className="text-xs text-slate-400">Median Expected Capital (50%)</span>
                    <p className="text-xl font-bold text-emerald-400 mt-1">₹{mcResult.finalCapitalPercentiles?.medianP50}</p>
                  </div>
                  <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl">
                    <span className="text-xs text-slate-400">95th Percentile Capital (Best 5%)</span>
                    <p className="text-xl font-bold text-cyan-400 mt-1">₹{mcResult.finalCapitalPercentiles?.p95}</p>
                  </div>
                  <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl">
                    <span className="text-xs text-slate-400">Risk of Ruin (&gt;25% DD)</span>
                    <p className="text-xl font-bold text-amber-400 mt-1">{mcResult.riskOfRuinPct}%</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-12 text-center bg-[#0d1320] border border-slate-800 rounded-2xl text-slate-500">
                Run an optimization to view Monte Carlo 10k trade shuffling results.
              </div>
            )}
          </div>
        )}

        {/* TAB 5: REGIME & TIME BREAKDOWN */}
        {activeTab === 'REGIME' && (
          <div className="space-y-6">
            {optResult ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="p-5 bg-[#0d1320] border border-slate-800 rounded-2xl space-y-3">
                  <h3 className="text-sm font-bold text-slate-300">Time-of-Day Performance Breakdown</h3>
                  <table className="w-full text-xs text-left text-slate-300">
                    <thead className="bg-[#121a2b] text-slate-400">
                      <tr>
                        <th className="px-3 py-2">Time Bucket</th>
                        <th className="px-3 py-2">Trades</th>
                        <th className="px-3 py-2">Win Rate</th>
                        <th className="px-3 py-2">Net P&L</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {optResult.timeOfDay?.map((b, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 font-mono text-cyan-400">{b.bucket}</td>
                          <td className="px-3 py-2 font-mono">{b.trades}</td>
                          <td className="px-3 py-2 font-mono">{b.winRatePct}%</td>
                          <td className={`px-3 py-2 font-bold ${b.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            ₹{b.netPnl}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="p-5 bg-[#0d1320] border border-slate-800 rounded-2xl space-y-3">
                  <h3 className="text-sm font-bold text-slate-300">Day-of-Week Performance Breakdown</h3>
                  <table className="w-full text-xs text-left text-slate-300">
                    <thead className="bg-[#121a2b] text-slate-400">
                      <tr>
                        <th className="px-3 py-2">Day</th>
                        <th className="px-3 py-2">Trades</th>
                        <th className="px-3 py-2">Win Rate</th>
                        <th className="px-3 py-2">Net P&L</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {optResult.dayOfWeek?.map((d, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 font-bold text-slate-300">{d.day}</td>
                          <td className="px-3 py-2 font-mono">{d.trades}</td>
                          <td className="px-3 py-2 font-mono">{d.winRatePct}%</td>
                          <td className={`px-3 py-2 font-bold ${d.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            ₹{d.netPnl}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="p-12 text-center bg-[#0d1320] border border-slate-800 rounded-2xl text-slate-500">
                Run an optimization to populate regime & time breakdown statistics.
              </div>
            )}
          </div>
        )}

        {/* TAB 6: STRATEGY COMPARISON */}
        {activeTab === 'COMPARISON' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between bg-[#0d1320] border border-slate-800 rounded-2xl p-5">
              <div>
                <h2 className="text-sm font-bold text-white uppercase">Quantitative Multi-Strategy Benchmark</h2>
                <p className="text-xs text-slate-400">Compares all 5 platform quantitative strategies on identical candle datasets.</p>
              </div>
              <button
                onClick={handleRunComparison}
                disabled={loading}
                className="px-5 py-2.5 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white font-bold rounded-xl text-xs transition"
              >
                {loading ? 'Benchmarking...' : '⚖️ Benchmark All 5 Strategies'}
              </button>
            </div>

            {compResult ? (
              <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-5">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left text-slate-300">
                    <thead className="bg-[#121a2b] text-slate-400 uppercase">
                      <tr>
                        <th className="px-3 py-2">Strategy</th>
                        <th className="px-3 py-2">Return %</th>
                        <th className="px-3 py-2">Sharpe</th>
                        <th className="px-3 py-2">Sortino</th>
                        <th className="px-3 py-2">Profit Factor</th>
                        <th className="px-3 py-2">Max DD</th>
                        <th className="px-3 py-2">Win Rate</th>
                        <th className="px-3 py-2">Risk of Ruin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {compResult.comparisonResults?.map((res, idx) => (
                        <tr key={idx} className="hover:bg-slate-800/40">
                          <td className="px-3 py-2 font-bold text-white flex items-center space-x-2">
                            {idx === 0 && <span>🏆</span>}
                            <span>{res.strategyName}</span>
                          </td>
                          <td className={`px-3 py-2 font-bold ${res.netReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {res.netReturnPct}%
                          </td>
                          <td className="px-3 py-2 font-mono text-cyan-400 font-bold">{res.sharpeRatio}</td>
                          <td className="px-3 py-2 font-mono">{res.sortinoRatio}</td>
                          <td className="px-3 py-2 font-mono">{res.profitFactor}</td>
                          <td className="px-3 py-2 font-mono text-rose-400">-{res.maxDrawdownPct}%</td>
                          <td className="px-3 py-2 font-mono">{res.winRatePct}%</td>
                          <td className="px-3 py-2 font-mono text-amber-400">{res.riskOfRuinPct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* TAB 7: SAVED RESEARCH HISTORY */}
        {activeTab === 'HISTORY' && (
          <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-white uppercase">Saved MongoDB Optimization History</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left text-slate-300">
                <thead className="bg-[#121a2b] text-slate-400 uppercase">
                  <tr>
                    <th className="px-3 py-2">ID</th>
                    <th className="px-3 py-2">Symbol</th>
                    <th className="px-3 py-2">Strategy</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Tested</th>
                    <th className="px-3 py-2">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {historyList.map((item) => (
                    <tr key={item.optimizationId} className="hover:bg-slate-800/40">
                      <td className="px-3 py-2 font-mono text-cyan-400">{item.optimizationId}</td>
                      <td className="px-3 py-2 font-bold text-white">{item.symbol}</td>
                      <td className="px-3 py-2 text-slate-300">{item.strategyId}</td>
                      <td className="px-3 py-2">{getStatusBadge(item.stabilityAnalysis?.status)}</td>
                      <td className="px-3 py-2 font-mono">{item.totalCombinationsTested}</td>
                      <td className="px-3 py-2 text-slate-400">{new Date(item.createdAt).toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
