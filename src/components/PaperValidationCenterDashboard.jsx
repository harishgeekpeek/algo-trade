import React, { useState, useEffect } from 'react';
import { fetchPaperValidationCenterAPI, savePaperValidationSnapshotAPI } from '../services/paperValidationApiService';

export default function PaperValidationCenterDashboard({ onClose }) {
  const [centerState, setCenterState] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    loadCenter();
  }, []);

  const loadCenter = async () => {
    setLoading(true);
    setErrorMsg('');
    const res = await fetchPaperValidationCenterAPI();
    setLoading(false);

    if (res && res.auditState) {
      setCenterState(res.auditState);
    } else {
      setErrorMsg(res?.error || 'Failed to load SC-1.0 Paper Validation Center state.');
    }
  };

  const handleSaveSnapshot = async () => {
    const res = await savePaperValidationSnapshotAPI();
    if (res && res.success) {
      alert(`Daily Immutable Snapshot Saved! ID: ${res.snapshotId}`);
    }
  };

  const getGateBadge = (status) => {
    if (status === 'PASS') return <span className="px-2.5 py-0.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 rounded text-xs font-bold font-mono">PASS 🟢</span>;
    if (status === 'FAIL') return <span className="px-2.5 py-0.5 bg-rose-500/20 text-rose-400 border border-rose-500/40 rounded text-xs font-bold font-mono">FAIL 🔴</span>;
    return <span className="px-2.5 py-0.5 bg-amber-500/20 text-amber-400 border border-amber-500/40 rounded text-xs font-bold font-mono">INSUFFICIENT DATA ⚪</span>;
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#070a10]/95 backdrop-blur-xl flex flex-col text-white font-sans overflow-hidden">
      {/* Header */}
      <header className="px-6 py-4 border-b border-slate-800 bg-[#0d131f] flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <span className="p-2 bg-gradient-to-tr from-cyan-500 to-emerald-600 rounded-lg text-white font-black text-lg">🛡️</span>
          <div>
            <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-cyan-400 via-emerald-300 to-teal-300 bg-clip-text text-transparent flex items-center space-x-2">
              <span>SC-1.0 Paper Validation Center</span>
              <span className="px-2 py-0.5 bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 rounded text-[10px] font-mono">
                PAPER ONLY 🔒
              </span>
            </h1>
            <p className="text-xs text-slate-400">Long-Term Real-Market Validation • 10 Objective Validation Gates • Rolling Windows</p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={handleSaveSnapshot}
            className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-lg text-xs transition"
          >
            📸 Save Daily Snapshot
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-sm font-semibold transition"
          >
            ✕ Close Center
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {errorMsg && (
          <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-sm">
            ⚠️ {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="p-12 text-center text-slate-500">Loading Paper Validation Center...</div>
        ) : centerState ? (
          <div className="space-y-6">
            {/* Top Strategy Banner */}
            <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
              <div>
                <div className="flex items-center space-x-3">
                  <h2 className="text-lg font-bold text-white">Strategy: Smart Multi-Confluence SC-1.0</h2>
                  <span className="px-2.5 py-1 bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 rounded text-xs font-bold font-mono">
                    STATUS: OBSERVING 👁️
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">Real-time paper trading evidence collection without automatic parameter tuning.</p>
              </div>

              <div className="flex items-center space-x-3">
                <span className="px-3 py-1.5 bg-amber-500/20 text-amber-400 border border-amber-500/40 rounded-lg font-bold text-xs font-mono">
                  CLASSIFICATION: {centerState.validationGates.overallClassification}
                </span>
              </div>
            </div>

            {/* Summary Metrics Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                <span className="text-xs text-slate-400 uppercase">Historical Confidence</span>
                <p className="text-2xl font-bold text-cyan-400 mt-1 font-mono">{centerState.summaryMetrics.historicalConfidenceScore}/100</p>
                <span className="text-[10px] text-slate-500 block">Baseline Historical Score</span>
              </div>

              <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                <span className="text-xs text-slate-400 uppercase">Paper Confidence</span>
                <p className="text-2xl font-bold text-emerald-400 mt-1 font-mono">{centerState.summaryMetrics.paperConfidenceScore}/100</p>
                <span className="text-[10px] text-slate-500 block">Real Observation Score</span>
              </div>

              <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                <span className="text-xs text-slate-400 uppercase">Paper Net P&L</span>
                <p className="text-2xl font-bold text-emerald-400 mt-1 font-mono">₹{centerState.summaryMetrics.realizedPnL}</p>
                <span className="text-[10px] text-slate-500 block">Win Rate: {centerState.summaryMetrics.winRatePct}%</span>
              </div>

              <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                <span className="text-xs text-slate-400 uppercase">Paper Profit Factor</span>
                <p className="text-2xl font-bold text-amber-400 mt-1 font-mono">{centerState.summaryMetrics.profitFactor}</p>
                <span className="text-[10px] text-slate-500 block">Expectancy: ₹{centerState.summaryMetrics.expectancy}</span>
              </div>
            </div>

            {/* 10 Objective Validation Gates */}
            <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white uppercase">10 Objective Paper Validation Gates</h3>
                <span className="text-xs text-slate-400 font-mono">
                  {centerState.validationGates.passCount} Passed / {centerState.validationGates.failCount} Failed / {centerState.validationGates.insufficientCount} Insufficient
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {centerState.validationGates.gatesList.map((gate) => (
                  <div key={gate.id} className="p-3 bg-[#121a2b] border border-slate-800/80 rounded-xl flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-white">{gate.name}</span>
                      <span className="text-[10px] text-slate-400 block font-mono">{gate.detail}</span>
                    </div>
                    {getGateBadge(gate.status)}
                  </div>
                ))}
              </div>
            </div>

            {/* Rolling Performance Windows */}
            <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-6 space-y-4">
              <h3 className="text-sm font-bold text-white uppercase">Rolling Performance Windows</h3>
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 font-mono">
                {Object.values(centerState.rollingPerformance).map((win) => (
                  <div key={win.windowSize} className="p-3 bg-[#121a2b] border border-slate-800 rounded-xl space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span>Last {win.windowSize} Trades</span>
                      <span className="text-emerald-400 font-bold">{win.status}</span>
                    </div>
                    <p className="text-sm font-bold text-cyan-400">₹{win.netPnl}</p>
                    <span className="text-[10px] text-slate-400 block">PF: {win.profitFactor}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Recommendation Banner */}
            <div className="p-4 bg-cyan-500/10 border border-cyan-500/30 rounded-2xl flex items-center justify-between text-xs">
              <span className="text-cyan-300 font-bold">Periodic Validation Recommendation:</span>
              <span className="px-3 py-1 bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 rounded font-mono font-bold">
                {centerState.recommendation}
              </span>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
