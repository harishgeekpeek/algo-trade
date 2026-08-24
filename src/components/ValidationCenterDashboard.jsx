import React, { useState, useEffect } from 'react';
import { fetchValidationCenterAuditAPI } from '../services/validationApiService';

export default function ValidationCenterDashboard({ onClose }) {
  const [auditReport, setAuditReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    loadAudit();
  }, []);

  const loadAudit = async () => {
    setLoading(true);
    setErrorMsg('');
    const res = await fetchValidationCenterAuditAPI();
    setLoading(false);

    if (res && res.auditReport) {
      setAuditReport(res.auditReport);
    } else {
      setErrorMsg(res?.error || 'Failed to load Validation Center audit report.');
    }
  };

  const getStatusBadge = (status) => {
    if (status === 'PAPER_VALIDATION_COMPLETE') {
      return <span className="px-3 py-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 rounded-md font-bold text-xs">🟢 VALIDATION COMPLETE</span>;
    }
    if (status === 'PAPER_VALIDATION_IN_PROGRESS') {
      return <span className="px-3 py-1 bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 rounded-md font-bold text-xs">🔵 VALIDATION IN PROGRESS</span>;
    }
    if (status === 'DEGRADED') {
      return <span className="px-3 py-1 bg-rose-500/20 text-rose-400 border border-rose-500/40 rounded-md font-bold text-xs">🚨 DEGRADED</span>;
    }
    return <span className="px-3 py-1 bg-amber-500/20 text-amber-400 border border-amber-500/40 rounded-md font-bold text-xs">⏳ INSUFFICIENT DATA</span>;
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#070a10]/95 backdrop-blur-xl flex flex-col text-white font-sans overflow-hidden">
      {/* Header */}
      <header className="px-6 py-4 border-b border-slate-800 bg-[#0d131f] flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <span className="p-2 bg-gradient-to-tr from-amber-500 to-orange-600 rounded-lg text-white font-black text-lg">🛡️</span>
          <div>
            <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-amber-400 via-orange-300 to-yellow-300 bg-clip-text text-transparent flex items-center space-x-2">
              <span>Phase 10 Production Validation Center</span>
              <span className="px-2 py-0.5 bg-amber-500/20 text-amber-400 border border-amber-500/40 rounded text-[10px] font-mono">
                TRADING_MODE = PAPER 🔒
              </span>
            </h1>
            <p className="text-xs text-slate-400">Frozen Strategy Parameters (SC-1.0) • Data Quality Audit • Look-Ahead Prevention • Determinism Audit</p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-sm font-semibold transition"
        >
          ✕ Close Center
        </button>
      </header>

      {/* Main Body */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {errorMsg && (
          <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-sm">
            ⚠️ {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="p-12 text-center text-slate-500">Loading Validation Center Audit Report...</div>
        ) : auditReport ? (
          <div className="space-y-6">
            {/* Frozen Strategy Banner */}
            <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
              <div>
                <div className="flex items-center space-x-3">
                  <h2 className="text-lg font-bold text-white">Frozen Strategy Parameters (SC-1.0)</h2>
                  <span className="px-2.5 py-1 bg-amber-500/20 text-amber-400 border border-amber-500/40 rounded text-xs font-bold font-mono">
                    PARAMETERS FROZEN 🔒
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">Automatic parameter search and re-optimization strictly stopped to prevent data mining bias.</p>
              </div>

              {getStatusBadge(auditReport.finalValidationStatus)}
            </div>

            {/* Audit Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                <span className="text-xs text-slate-400 uppercase">Data Quality Score</span>
                <p className="text-2xl font-bold text-emerald-400 mt-1 font-mono">{auditReport.dataIntegrity.dataQualityScore}/100</p>
                <span className="text-[10px] text-slate-500 block">{auditReport.dataIntegrity.validCandles} Valid Candles</span>
              </div>

              <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                <span className="text-xs text-slate-400 uppercase">Look-Ahead Bias Audit</span>
                <p className="text-2xl font-bold text-emerald-400 mt-1 font-mono">{auditReport.lookAheadBias.status}</p>
                <span className="text-[10px] text-slate-500 block">signalTime &lt; orderTime &le; fillTime</span>
              </div>

              <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                <span className="text-xs text-slate-400 uppercase">Backtest Determinism</span>
                <p className="text-2xl font-bold text-emerald-400 mt-1 font-mono">{auditReport.reproducibility.status}</p>
                <span className="text-[10px] text-slate-500 block">10/10 Runs Identical</span>
              </div>

              <div className="p-4 bg-[#0d1320] border border-slate-800 rounded-xl">
                <span className="text-xs text-slate-400 uppercase">Cost Model Version</span>
                <p className="text-base font-bold text-cyan-400 mt-1 font-mono">{auditReport.transactionCostAudit.costModelVersion}</p>
                <span className="text-[10px] text-slate-500 block">NSE Intraday Zerodha Standard</span>
              </div>
            </div>

            {/* Execution Audit & Intrabar Uncertainty */}
            <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-6 space-y-4">
              <h3 className="text-sm font-bold text-white uppercase">Execution Model & Intrabar Uncertainty Audit</h3>
              <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Intrabar SL/TP Collision Mode:</span>
                  <span className="font-mono font-bold text-amber-400">{auditReport.executionAudit.collisionMode} (SL First)</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Intrabar Execution Uncertainty Flag:</span>
                  <span className="font-mono font-bold text-rose-400">{auditReport.executionAudit.intrabarUncertaintyFlag}</span>
                </div>
                <p className="text-slate-400 text-[11px] pt-1">{auditReport.executionAudit.intrabarNote}</p>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
