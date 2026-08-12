import React, { useState } from 'react';
import { runBacktest } from '../services/backtester';
import { STRATEGIES } from '../services/strategyEngine';
import { Play, X, TrendingUp, ShieldAlert, Award, RefreshCw, BarChart2 } from 'lucide-react';

export default function BacktestModal({ isOpen, onClose, candles, selectedAsset }) {
  const [strategyId, setStrategyId] = useState('MULTI_CONFLUENCE');
  const [initialCapital, setInitialCapital] = useState(10000);
  const [stopLossPct, setStopLossPct] = useState(1.5);
  const [takeProfitPct, setTakeProfitPct] = useState(3.0);
  const [backtestResult, setBacktestResult] = useState(null);
  const [isSimulating, setIsSimulating] = useState(false);

  if (!isOpen) return null;

  const handleRunBacktest = () => {
    setIsSimulating(true);
    setTimeout(() => {
      const result = runBacktest(candles, strategyId, Number(initialCapital), {
        stopLossPct: Number(stopLossPct),
        takeProfitPct: Number(takeProfitPct),
        tradeSizePct: 25,
      });
      setBacktestResult(result);
      setIsSimulating(false);
    }, 400);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="glass-panel w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-gray-700 shadow-2xl">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-800 bg-gray-900/90">
          <div className="flex items-center gap-2">
            <BarChart2 className="text-blue-400" size={20} />
            <h2 className="font-bold text-white text-base">Historical Strategy Backtesting Engine</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 overflow-y-auto flex-1 space-y-4">
          {/* Controls */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 p-3 bg-gray-900/90 rounded-xl border border-gray-800 text-xs">
            <div>
              <label className="text-[11px] text-gray-400 block mb-1">Strategy:</label>
              <select
                value={strategyId}
                onChange={(e) => setStrategyId(e.target.value)}
                className="w-full bg-gray-800 text-white font-semibold rounded-lg p-2 border border-gray-700 focus:outline-none focus:border-blue-500"
              >
                {STRATEGIES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] text-gray-400 block mb-1">Initial Capital ($):</label>
              <input
                type="number"
                value={initialCapital}
                onChange={(e) => setInitialCapital(e.target.value)}
                className="w-full bg-gray-800 text-white font-mono rounded-lg p-2 border border-gray-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="text-[11px] text-gray-400 block mb-1">Stop Loss (%):</label>
              <input
                type="number"
                step="0.5"
                value={stopLossPct}
                onChange={(e) => setStopLossPct(e.target.value)}
                className="w-full bg-gray-800 text-white font-mono rounded-lg p-2 border border-gray-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="text-[11px] text-gray-400 block mb-1">Take Profit (%):</label>
              <input
                type="number"
                step="0.5"
                value={takeProfitPct}
                onChange={(e) => setTakeProfitPct(e.target.value)}
                className="w-full bg-gray-800 text-white font-mono rounded-lg p-2 border border-gray-700 focus:outline-none"
              />
            </div>
          </div>

          <button
            onClick={handleRunBacktest}
            disabled={isSimulating}
            className="btn-primary w-full py-2.5 text-sm font-bold flex items-center justify-center gap-2"
          >
            {isSimulating ? (
              <>
                <RefreshCw size={16} className="animate-spin" />
                <span>Simulating Historical Trades...</span>
              </>
            ) : (
              <>
                <Play size={16} />
                <span>RUN HISTORICAL BACKTEST ON {selectedAsset} ({candles.length} Candles)</span>
              </>
            )}
          </button>

          {/* Results Summary */}
          {backtestResult && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
                <div className="p-3 bg-gray-900/90 rounded-xl border border-gray-800">
                  <span className="text-[10px] text-gray-400 block font-sans uppercase">Net Profit / Loss</span>
                  <span className={`text-base font-bold ${backtestResult.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                    {backtestResult.netProfit >= 0 ? '+' : ''}${backtestResult.netProfit.toLocaleString()} ({backtestResult.netProfitPct}%)
                  </span>
                </div>

                <div className="p-3 bg-gray-900/90 rounded-xl border border-gray-800">
                  <span className="text-[10px] text-gray-400 block font-sans uppercase">Win Rate</span>
                  <span className="text-base font-bold text-blue-400">
                    {backtestResult.winRate}% ({backtestResult.winningTrades}W / {backtestResult.losingTrades}L)
                  </span>
                </div>

                <div className="p-3 bg-gray-900/90 rounded-xl border border-gray-800">
                  <span className="text-[10px] text-gray-400 block font-sans uppercase">Profit Factor</span>
                  <span className="text-base font-bold text-purple-400">
                    {backtestResult.profitFactor}
                  </span>
                </div>

                <div className="p-3 bg-gray-900/90 rounded-xl border border-gray-800">
                  <span className="text-[10px] text-gray-400 block font-sans uppercase">Max Drawdown</span>
                  <span className="text-base font-bold text-red-400">
                    -{backtestResult.maxDrawdown}%
                  </span>
                </div>
              </div>

              {/* Historical Trades Table */}
              <div className="p-3 bg-gray-900/90 rounded-xl border border-gray-800">
                <h3 className="text-xs font-bold text-gray-300 mb-2 font-sans">
                  Simulated Trade Execution Log ({backtestResult.trades.length} Total Trades)
                </h3>
                <div className="max-h-48 overflow-y-auto">
                  <table className="w-full text-left text-xs font-mono border-collapse">
                    <thead>
                      <tr className="border-b border-gray-800 text-[10px] text-gray-400 font-sans uppercase">
                        <th className="py-1.5 px-2">Trade #</th>
                        <th className="py-1.5 px-2">Type</th>
                        <th className="py-1.5 px-2">Entry Price</th>
                        <th className="py-1.5 px-2">Exit Price</th>
                        <th className="py-1.5 px-2">P&L ($)</th>
                        <th className="py-1.5 px-2">Exit Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {backtestResult.trades.map((t) => (
                        <tr key={t.id} className="border-b border-gray-800/60 hover:bg-gray-800/40">
                          <td className="py-1.5 px-2 text-gray-400">{t.id}</td>
                          <td className="py-1.5 px-2">
                            <span className={`badge ${t.type === 'BUY' ? 'badge-green' : 'badge-red'}`}>
                              {t.type}
                            </span>
                          </td>
                          <td className="py-1.5 px-2 text-gray-300">${t.entryPrice.toLocaleString()}</td>
                          <td className="py-1.5 px-2 text-gray-300">${t.exitPrice.toLocaleString()}</td>
                          <td className={`py-1.5 px-2 font-bold ${t.pnl >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                            {t.pnl >= 0 ? '+' : ''}${t.pnl.toFixed(2)} ({t.pnlPct.toFixed(2)}%)
                          </td>
                          <td className="py-1.5 px-2 text-gray-400 font-sans text-[11px]">{t.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-gray-800 bg-gray-900/90 text-right">
          <button onClick={onClose} className="btn-secondary text-xs">
            Close Modal
          </button>
        </div>

      </div>
    </div>
  );
}
