import React, { useState, useEffect } from 'react';
import { fetchLiveObservationAPI, fetchObservationReviewAPI } from '../services/paperObservationApiService';

export default function PaperObservationDashboard({ onClose }) {
  const [obsData, setObsData] = useState(null);
  const [reviewData, setReviewData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg('');
    const liveRes = await fetchLiveObservationAPI();
    const revRes = await fetchObservationReviewAPI();
    setLoading(false);

    if (liveRes && liveRes.success) {
      setObsData(liveRes);
    } else {
      setErrorMsg(liveRes?.error || 'Failed to load live paper observation metrics.');
    }

    if (revRes && revRes.success) {
      setReviewData(revRes);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#070a10]/95 backdrop-blur-xl flex flex-col text-white font-sans overflow-hidden">
      {/* Header */}
      <header className="px-6 py-4 border-b border-slate-800 bg-[#0d131f] flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <span className="p-2 bg-gradient-to-tr from-emerald-500 to-teal-600 rounded-lg text-white font-black text-lg">👁️</span>
          <div>
            <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-300 bg-clip-text text-transparent flex items-center space-x-2">
              <span>Phase 11 Paper Trading Observation Dashboard</span>
              <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 rounded text-[10px] font-mono">
                TRADING_MODE = PAPER 🔒
              </span>
            </h1>
            <p className="text-xs text-slate-400">Frozen Strategy SC-1.0 • Real-Time Evidence Collection • Independent Paper Data</p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-sm font-semibold transition"
        >
          ✕ Close Dashboard
        </button>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {errorMsg && (
          <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-sm">
            ⚠️ {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="p-12 text-center text-slate-500">Loading Paper Trading Observation Data...</div>
        ) : obsData ? (
          <div className="space-y-6">
            {/* Strategy Frozen Banner */}
            <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
              <div>
                <div className="flex items-center space-x-3">
                  <h2 className="text-lg font-bold text-white">Frozen Strategy: Smart Multi-Confluence SC-1.0</h2>
                  <span className="px-2.5 py-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 rounded text-xs font-bold font-mono">
                    OBSERVATION MODE 👁️
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">Continuous real-time evidence collection against frozen historical baseline.</p>
              </div>

              <div className="flex items-center space-x-3">
                <span className="text-2xl">{obsData.healthStatus.statusSymbol}</span>
                <div>
                  <span className="text-xs text-slate-400 uppercase block">Health Status</span>
                  <span className="text-sm font-bold text-emerald-400 font-mono">{obsData.healthStatus.healthStatus}</span>
                </div>
              </div>
            </div>

            {/* Metrics Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                <span className="text-xs text-slate-400 uppercase">Milestone Progress</span>
                <p className="text-base font-bold text-amber-400 mt-1 font-mono">{obsData.observationMetrics.milestone.milestone}</p>
                <span className="text-[10px] text-slate-500 block">{obsData.observationMetrics.totalTrades} Paper Trades Observed</span>
              </div>

              <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                <span className="text-xs text-slate-400 uppercase">Historical Confidence</span>
                <p className="text-2xl font-bold text-cyan-400 mt-1 font-mono">{obsData.healthStatus.historicalConfidence}/100</p>
                <span className="text-[10px] text-slate-500 block">Baseline Historical Score</span>
              </div>

              <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                <span className="text-xs text-slate-400 uppercase">Paper Confidence</span>
                <p className="text-2xl font-bold text-emerald-400 mt-1 font-mono">{obsData.healthStatus.paperConfidence}/100</p>
                <span className="text-[10px] text-slate-500 block">Real Observation Score</span>
              </div>

              <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                <span className="text-xs text-slate-400 uppercase">Paper Net P&L</span>
                <p className="text-2xl font-bold text-emerald-400 mt-1 font-mono">₹{obsData.observationMetrics.realizedPnL}</p>
                <span className="text-[10px] text-slate-500 block">Win Rate: {obsData.observationMetrics.winRatePct}%</span>
              </div>
            </div>

            {/* Weekly & Monthly Review Summaries */}
            {reviewData && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-6 space-y-3">
                  <h3 className="text-sm font-bold text-white uppercase flex items-center justify-between">
                    <span>Weekly Strategy Review</span>
                    <span className="text-xs font-mono text-cyan-400">SC-1.0</span>
                  </h3>
                  <p className="text-xs text-slate-300">{reviewData.weeklyReview.performanceSummary}</p>
                  <div className="p-3 bg-[#121a2b] border border-slate-800 rounded-xl flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-400">Paper Profit Factor:</span>
                    <span className="text-emerald-400 font-bold">{reviewData.weeklyReview.paperProfitFactor}</span>
                  </div>
                </div>

                <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-6 space-y-3">
                  <h3 className="text-sm font-bold text-white uppercase flex items-center justify-between">
                    <span>Monthly Strategy Validation Report</span>
                    <span className="text-xs font-mono text-amber-400">{reviewData.monthlyReport.finalDecision}</span>
                  </h3>
                  <p className="text-xs text-slate-300">{reviewData.monthlyReport.decisionSummary}</p>
                  <div className="p-3 bg-[#121a2b] border border-slate-800 rounded-xl flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-400">Validation Decision:</span>
                    <span className="text-amber-400 font-bold">{reviewData.monthlyReport.finalDecision}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
