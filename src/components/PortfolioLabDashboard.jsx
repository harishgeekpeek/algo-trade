import React, { useState, useEffect } from 'react';
import { runPortfolioLabAPI, analyzeStatisticalSignificanceAPI } from '../services/portfolioApiService';

export default function PortfolioLabDashboard({ onClose }) {
  const [activeTab, setActiveTab] = useState('STATISTICS'); // STATISTICS | BOOTSTRAP | PORTFOLIO | SCORECARD

  const [symbol, setSymbol] = useState('RELIANCE');
  const [timeframe, setTimeframe] = useState('5m');

  const [statsData, setStatsData] = useState(null);
  const [portfolioData, setPortfolioData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Run initial statistical analysis on mount
  useEffect(() => {
    handleRunStatisticalAnalysis();
  }, []);

  const handleRunStatisticalAnalysis = async () => {
    setLoading(true);
    setErrorMsg('');
    const res = await analyzeStatisticalSignificanceAPI({ symbol, timeframe, strategyId: 'MULTI_CONFLUENCE' });
    setLoading(false);

    if (res && res.success) {
      setStatsData(res);
    } else {
      setErrorMsg(res?.error || 'Failed to run statistical analysis.');
    }
  };

  const handleRunPortfolioCombination = async () => {
    setLoading(true);
    setErrorMsg('');
    const res = await runPortfolioLabAPI({
      assetsList: ['RELIANCE', 'TCS', 'INFY', 'HDFCBANK'],
      initialCapital: 500000,
    });
    setLoading(false);

    if (res && res.success) {
      setPortfolioData(res.result);
    } else {
      setErrorMsg(res?.error || 'Failed to run portfolio combination test.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#070a10]/95 backdrop-blur-xl flex flex-col text-white font-sans overflow-hidden">
      {/* Header */}
      <header className="px-6 py-4 border-b border-slate-800 bg-[#0d131f] flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <span className="p-2 bg-gradient-to-tr from-cyan-500 to-blue-600 rounded-lg text-white font-black text-lg">💼</span>
          <div>
            <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-cyan-400 via-teal-300 to-emerald-300 bg-clip-text text-transparent flex items-center space-x-2">
              <span>Phase 9 Statistical Significance & Portfolio Risk Lab</span>
              <span className="px-2 py-0.5 bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 rounded text-[10px] font-mono">
                TRADING_MODE = PAPER 🔒
              </span>
            </h1>
            <p className="text-xs text-slate-400">95% Confidence Intervals • 10,000 Bootstrap Resampling • Portfolio Correlation Matrix • Edge Decay</p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-sm font-semibold transition"
        >
          ✕ Close Lab
        </button>
      </header>

      {/* Control Bar */}
      <div className="bg-[#0b101b] border-b border-slate-800/80 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-2 bg-[#121a2b] px-3 py-1.5 rounded-lg border border-slate-800">
            <span className="text-xs text-slate-400 font-bold">Symbol:</span>
            <input
              type="text"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              className="bg-transparent text-xs font-mono font-bold text-amber-400 w-20 focus:outline-none"
            />
          </div>

          <button
            onClick={handleRunStatisticalAnalysis}
            disabled={loading}
            className="px-4 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-lg text-xs transition"
          >
            {loading ? 'Analyzing...' : '🔄 Run Statistical Test'}
          </button>
        </div>

        <div className="flex items-center space-x-2">
          {[
            { id: 'STATISTICS', label: '📊 Statistical Significance & CIs' },
            { id: 'BOOTSTRAP', label: '🎲 10,000 Bootstrap Analysis' },
            { id: 'PORTFOLIO', label: '💼 Multi-Asset Portfolio' },
            { id: 'SCORECARD', label: '🛡️ Confidence Scorecard' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition ${
                activeTab === tab.id
                  ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 shadow-lg shadow-cyan-500/10'
                  : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Workspace */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {errorMsg && (
          <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-sm">
            ⚠️ {errorMsg}
          </div>
        )}

        {/* TAB 1: STATISTICS */}
        {activeTab === 'STATISTICS' && statsData && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                <span className="text-xs text-slate-400 uppercase">Sample Size Status</span>
                <p className="text-lg font-bold text-emerald-400 mt-1">{statsData.stats.sampleLabel.label}</p>
                <span className="text-[10px] text-slate-500 block font-mono">{statsData.totalTrades} Total Trades Observed</span>
              </div>

              <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                <span className="text-xs text-slate-400 uppercase">Mean Trade Return</span>
                <p className="text-lg font-bold text-cyan-400 mt-1">₹{statsData.stats.meanReturn}</p>
                <span className="text-[10px] text-slate-500 block font-mono">Std Error: ±₹{statsData.stats.stdError}</span>
              </div>

              <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                <span className="text-xs text-slate-400 uppercase">95% Confidence Interval</span>
                <p className="text-lg font-bold text-amber-400 mt-1">
                  ₹{statsData.stats.ci95Low} → ₹{statsData.stats.ci95High}
                </p>
                <span className="text-[10px] text-emerald-400 block font-mono">{statsData.stats.ciInterpretation}</span>
              </div>

              <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                <span className="text-xs text-slate-400 uppercase">Break-Even Slippage</span>
                <p className="text-lg font-bold text-indigo-400 mt-1">{statsData.breakEven.breakEvenSlippagePct}%</p>
                <span className="text-[10px] text-slate-500 block font-mono">Slippage Tolerance Cap</span>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: BOOTSTRAP */}
        {activeTab === 'BOOTSTRAP' && statsData && (
          <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-6 space-y-6">
            <h2 className="text-sm font-bold text-white uppercase">10,000 Bootstrap Resampling Percentiles</h2>
            <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl flex items-center justify-between">
              <span className="text-xs text-slate-400">Probability of Positive Expectancy:</span>
              <span className="text-xl font-bold text-emerald-400 font-mono">{statsData.bootstrap.probPositiveExpectancy}%</span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 font-mono">
              <div className="p-3 bg-[#121a2b] border border-slate-800 rounded-lg text-center">
                <span className="text-[10px] text-slate-400 block">5th Percentile</span>
                <span className="text-sm font-bold text-rose-400">₹{statsData.bootstrap.p5}</span>
              </div>

              <div className="p-3 bg-[#121a2b] border border-slate-800 rounded-lg text-center">
                <span className="text-[10px] text-slate-400 block">25th Percentile</span>
                <span className="text-sm font-bold text-amber-400">₹{statsData.bootstrap.p25}</span>
              </div>

              <div className="p-3 bg-[#121a2b] border border-slate-800 rounded-lg text-center">
                <span className="text-[10px] text-slate-400 block">50th Percentile (Median)</span>
                <span className="text-sm font-bold text-cyan-400">₹{statsData.bootstrap.p50}</span>
              </div>

              <div className="p-3 bg-[#121a2b] border border-slate-800 rounded-lg text-center">
                <span className="text-[10px] text-slate-400 block">75th Percentile</span>
                <span className="text-sm font-bold text-teal-400">₹{statsData.bootstrap.p75}</span>
              </div>

              <div className="p-3 bg-[#121a2b] border border-slate-800 rounded-lg text-center">
                <span className="text-[10px] text-slate-400 block">95th Percentile</span>
                <span className="text-sm font-bold text-emerald-400">₹{statsData.bootstrap.p95}</span>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PORTFOLIO */}
        {activeTab === 'PORTFOLIO' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between bg-[#0d1320] border border-slate-800 rounded-2xl p-5">
              <div>
                <h2 className="text-sm font-bold text-white uppercase">Multi-Asset Portfolio Combination Test</h2>
                <p className="text-xs text-slate-400">Combines RELIANCE, TCS, INFY, and HDFCBANK into a multi-asset portfolio with correlation tracking.</p>
              </div>

              <button
                onClick={handleRunPortfolioCombination}
                disabled={loading}
                className="px-5 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold rounded-xl text-xs transition"
              >
                {loading ? 'Running Portfolio...' : '💼 Run Portfolio Backtest'}
              </button>
            </div>

            {portfolioData && (
              <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl">
                    <span className="text-xs text-slate-400">Portfolio Net P&L</span>
                    <p className="text-xl font-bold text-emerald-400 mt-1">₹{portfolioData.portfolioNetPnl}</p>
                  </div>

                  <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl">
                    <span className="text-xs text-slate-400">Combined Return %</span>
                    <p className="text-xl font-bold text-cyan-400 mt-1">{portfolioData.portfolioReturnPct}%</p>
                  </div>

                  <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl">
                    <span className="text-xs text-slate-400">Total Portfolio Trades</span>
                    <p className="text-xl font-bold text-amber-400 mt-1">{portfolioData.portfolioTotalTrades}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: SCORECARD */}
        {activeTab === 'SCORECARD' && statsData && (
          <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-6 space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">Strategy Confidence Scorecard</h2>
                <p className="text-xs text-slate-400">10-Factor quantitative confidence evaluation and diagnostic classification.</p>
              </div>

              <div className="flex items-center space-x-3">
                <span className="px-3 py-1 bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 rounded-md font-bold text-xs">
                  {statsData.confidenceScore.classification}
                </span>
                <span className="text-xs text-slate-300">
                  Confidence Score: <strong className="text-cyan-400 font-mono text-base">{statsData.confidenceScore.confidenceScore}/100</strong>
                </span>
              </div>
            </div>

            {statsData.confidenceScore.failureDiagnostics?.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-amber-400 uppercase">Automatic Failure & Warning Diagnostics</h4>
                {statsData.confidenceScore.failureDiagnostics.map((diag, idx) => (
                  <div key={idx} className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-xs text-amber-300 font-mono">
                    ⚠️ {diag}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
