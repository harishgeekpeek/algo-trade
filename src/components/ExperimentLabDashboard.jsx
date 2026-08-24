import React, { useState, useEffect } from 'react';
import { runExperimentAPI, fetchExperimentsAPI, runSensitivityAPI } from '../services/experimentApiService';

export default function ExperimentLabDashboard({ onClose }) {
  const [activeTab, setActiveTab] = useState('BENCHMARK'); // BENCHMARK | SENSITIVITY | HISTORY

  const [symbol, setSymbol] = useState('RELIANCE');
  const [timeframe, setTimeframe] = useState('5m');

  const [experimentResult, setExperimentResult] = useState(null);
  const [sensitivityResult, setSensitivityResult] = useState(null);
  const [experimentsList, setExperimentsList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Load history on mount
  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    const res = await fetchExperimentsAPI();
    if (res && res.experiments) {
      setExperimentsList(res.experiments);
    }
  };

  const handleRunExperiment = async () => {
    setLoading(true);
    setErrorMsg('');
    const res = await runExperimentAPI({ symbol, timeframe, initialCapital: 100000 });
    setLoading(false);

    if (res && res.success) {
      setExperimentResult(res.result);
      loadHistory();
    } else {
      setErrorMsg(res?.error || 'Failed to run standardized strategy experiment.');
    }
  };

  const handleRunSensitivity = async () => {
    setLoading(true);
    setErrorMsg('');
    const res = await runSensitivityAPI({ symbol, timeframe, strategyId: 'MULTI_CONFLUENCE' });
    setLoading(false);

    if (res && res.success) {
      setSensitivityResult(res.result);
    } else {
      setErrorMsg(res?.error || 'Failed to run sensitivity analysis.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#070a10]/95 backdrop-blur-xl flex flex-col text-white font-sans overflow-hidden">
      {/* Header */}
      <header className="px-6 py-4 border-b border-slate-800 bg-[#0d131f] flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <span className="p-2 bg-gradient-to-tr from-purple-500 to-indigo-600 rounded-lg text-white font-black text-lg">🧪</span>
          <div>
            <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-purple-400 via-pink-300 to-amber-300 bg-clip-text text-transparent flex items-center space-x-2">
              <span>Phase 8 Strategy Validation & Experimentation Lab</span>
              <span className="px-2 py-0.5 bg-purple-500/20 text-purple-400 border border-purple-500/40 rounded text-[10px] font-mono">
                TRADING_MODE = PAPER 🔒
              </span>
            </h1>
            <p className="text-xs text-slate-400">Scientific Strategy Benchmarking • Slippage & Cost Sensitivity • Parameter Robustness Maps</p>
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

          <div className="flex items-center space-x-2 bg-[#121a2b] px-3 py-1.5 rounded-lg border border-slate-800">
            <span className="text-xs text-slate-400 font-bold">Timeframe:</span>
            <select
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value)}
              className="bg-transparent text-xs font-mono text-cyan-400 focus:outline-none"
            >
              <option value="1m">1m</option>
              <option value="5m">5m</option>
              <option value="15m">15m</option>
            </select>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          {[
            { id: 'BENCHMARK', label: '🧪 Standardized Benchmarking' },
            { id: 'SENSITIVITY', label: '🎛️ Slippage & Cost Sensitivity' },
            { id: 'HISTORY', label: '📜 Experiment History' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition ${
                activeTab === tab.id
                  ? 'bg-purple-500/20 text-purple-400 border border-purple-500/40'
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

        {/* TAB 1: BENCHMARK */}
        {activeTab === 'BENCHMARK' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between bg-[#0d1320] border border-slate-800 rounded-2xl p-5">
              <div>
                <h2 className="text-sm font-bold text-white uppercase">Run Multi-Strategy Benchmarking</h2>
                <p className="text-xs text-slate-400">Tests all 5 quantitative strategies on identical historical candles & cost assumptions.</p>
              </div>

              <button
                onClick={handleRunExperiment}
                disabled={loading}
                className="px-5 py-2.5 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white font-bold rounded-xl text-xs transition"
              >
                {loading ? 'Running Experiment...' : '🚀 Execute Benchmarking'}
              </button>
            </div>

            {experimentResult && (
              <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-5 space-y-4">
                <h3 className="text-sm font-bold text-purple-400 uppercase font-mono">
                  Experiment ID: {experimentResult.experimentId}
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left text-slate-300">
                    <thead className="bg-[#121a2b] text-slate-400 uppercase">
                      <tr>
                        <th className="px-3 py-2">Strategy Name</th>
                        <th className="px-3 py-2">Net P&L</th>
                        <th className="px-3 py-2">Return %</th>
                        <th className="px-3 py-2">Win Rate</th>
                        <th className="px-3 py-2">Profit Factor</th>
                        <th className="px-3 py-2">Sharpe</th>
                        <th className="px-3 py-2">Calmar</th>
                        <th className="px-3 py-2">Max Drawdown</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {experimentResult.results?.map((res) => (
                        <tr key={res.strategyId} className="hover:bg-slate-800/40">
                          <td className="px-3 py-2 font-bold text-white">{res.strategyName}</td>
                          <td className={`px-3 py-2 font-bold ${res.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            ₹{res.netPnl}
                          </td>
                          <td className="px-3 py-2 font-mono">{res.returnPct}%</td>
                          <td className="px-3 py-2 font-mono text-cyan-400">{res.winRatePct}%</td>
                          <td className="px-3 py-2 font-mono">{res.profitFactor}</td>
                          <td className="px-3 py-2 font-mono text-amber-400">{res.sharpeRatio}</td>
                          <td className="px-3 py-2 font-mono text-indigo-400">{res.calmarRatio}</td>
                          <td className="px-3 py-2 font-mono text-rose-400">-{res.maxDrawdownPct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: SENSITIVITY */}
        {activeTab === 'SENSITIVITY' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between bg-[#0d1320] border border-slate-800 rounded-2xl p-5">
              <div>
                <h2 className="text-sm font-bold text-white uppercase">Slippage & Cost Sensitivity Analysis</h2>
                <p className="text-xs text-slate-400">Tests strategy viability across varying slippage (0.00% to 0.30%) and transaction cost presets.</p>
              </div>

              <button
                onClick={handleRunSensitivity}
                disabled={loading}
                className="px-5 py-2.5 bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-400 hover:to-emerald-500 text-white font-bold rounded-xl text-xs transition"
              >
                {loading ? 'Analyzing...' : '🎛️ Run Sensitivity Test'}
              </button>
            </div>

            {sensitivityResult && (
              <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl flex items-center justify-between">
                  <span className="text-xs text-slate-400">Max Acceptable Slippage Threshold:</span>
                  <span className="text-base font-bold text-amber-400 font-mono">
                    {sensitivityResult.maxAcceptableSlippagePct}%
                  </span>
                </div>

                <h4 className="text-xs font-bold text-slate-400 uppercase">Slippage Impact Matrix</h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left text-slate-300">
                    <thead className="bg-[#121a2b] text-slate-400 uppercase">
                      <tr>
                        <th className="px-3 py-2">Slippage %</th>
                        <th className="px-3 py-2">Net P&L</th>
                        <th className="px-3 py-2">Profit Factor</th>
                        <th className="px-3 py-2">Viability</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {sensitivityResult.slippageResults?.map((row) => (
                        <tr key={row.slippagePct} className="hover:bg-slate-800/40">
                          <td className="px-3 py-2 font-mono font-bold text-white">{row.slippagePct}%</td>
                          <td className={`px-3 py-2 font-mono ${row.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>₹{row.netPnl}</td>
                          <td className="px-3 py-2 font-mono">{row.profitFactor}</td>
                          <td className="px-3 py-2 font-bold">{row.isViable ? '✅ VIABLE' : '❌ UNPROFITABLE'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: HISTORY */}
        {activeTab === 'HISTORY' && (
          <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-white uppercase">Saved Experiment History</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left text-slate-300">
                <thead className="bg-[#121a2b] text-slate-400 uppercase">
                  <tr>
                    <th className="px-3 py-2">Experiment ID</th>
                    <th className="px-3 py-2">Symbol</th>
                    <th className="px-3 py-2">Timeframe</th>
                    <th className="px-3 py-2">Created Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {experimentsList.map((exp) => (
                    <tr key={exp.experimentId} className="hover:bg-slate-800/40">
                      <td className="px-3 py-2 font-mono text-purple-400">{exp.experimentId}</td>
                      <td className="px-3 py-2 font-bold text-white">{exp.symbol}</td>
                      <td className="px-3 py-2 font-mono">{exp.timeframe}</td>
                      <td className="px-3 py-2 text-slate-400">{new Date(exp.createdAt).toLocaleString('en-IN')}</td>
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
