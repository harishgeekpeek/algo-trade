import React, { useState, useEffect } from 'react';
import { 
  X, 
  Play, 
  TrendingUp, 
  TrendingDown, 
  Calendar, 
  BarChart2, 
  Download, 
  Loader2,
  CheckCircle,
  Sliders,
  DollarSign
} from 'lucide-react';
import { runBacktest } from '../services/backtester';
import { fetchHistoricalCandles, TIMEFRAMES } from '../services/marketData';

export default function BacktestModal({ isOpen, onClose, selectedAsset = 'RELIANCE' }) {
  const [asset, setAsset] = useState(selectedAsset);
  const [timeframe, setTimeframe] = useState('1m');
  const [strategyKey, setStrategyKey] = useState('MULTI_CONFLUENCE');
  const [initialCapital, setInitialCapital] = useState(100000);
  const [tradeCapitalPct, setTradeCapitalPct] = useState(25);
  const [stopLossPct, setStopLossPct] = useState(1.0);
  const [takeProfitPct, setTakeProfitPct] = useState(2.0);

  const [dateRangeOption, setDateRangeOption] = useState('30d');
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState(null);

  useEffect(() => {
    setAsset(selectedAsset);
  }, [selectedAsset]);

  if (!isOpen) return null;

  // Run Real Yahoo Finance Backtest
  const handleRunBacktest = async () => {
    setIsLoading(true);
    setResults(null);

    // Fetch real historical candles from Yahoo Finance
    const res = await fetchHistoricalCandles(asset, timeframe, 300);

    if (res && res.candles && res.candles.length >= 30) {
      const btResult = runBacktest({
        candles: res.candles,
        strategyKey,
        initialCapital,
        tradeCapitalPct,
        stopLossPct,
        takeProfitPct,
      });

      setResults(btResult);
    } else {
      setResults({
        error: `Could not fetch enough real historical candles for ${asset}. Minimum 30 candles required.`,
        trades: [],
        metrics: null,
      });
    }

    setIsLoading(false);
  };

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
    downloadAnchor.setAttribute('download', `${asset}_Backtest_${strategyKey}.csv`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const metrics = results?.metrics;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="bg-[#0f172a] border border-gray-800 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        
        {/* Modal Header */}
        <div className="p-4 border-b border-gray-800 flex items-center justify-between bg-gray-900/60">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-orange-500/20 text-orange-400">
              <BarChart2 size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                Quantitative Backtesting Engine
                <span className="badge badge-amber text-[10px]">Real Yahoo Data</span>
              </h2>
              <p className="text-xs text-gray-400">Simulate algorithmic strategies over historical market data</p>
            </div>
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
          
          {/* Controls & Configuration */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 bg-gray-900/90 rounded-xl border border-gray-800 text-xs">
            
            {/* Asset & Strategy */}
            <div className="space-y-2">
              <label className="text-gray-400 block font-semibold">Stock / Asset Ticker</label>
              <input
                type="text"
                value={asset}
                onChange={(e) => setAsset(e.target.value.toUpperCase())}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-white font-mono font-bold focus:outline-none focus:border-orange-500"
              />

              <label className="text-gray-400 block font-semibold pt-1">Strategy Algorithm</label>
              <select
                value={strategyKey}
                onChange={(e) => setStrategyKey(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-white font-semibold focus:outline-none focus:border-orange-500 cursor-pointer"
              >
                <option value="MULTI_CONFLUENCE">🎯 Smart Confluence (Multi-Indicator)</option>
                <option value="EMA_CROSS">⚡ Dual EMA Golden Crossover (20 / 50)</option>
                <option value="RSI_REVERSAL">📊 RSI Oversold / Overbought Reversal</option>
                <option value="MACD_MOMENTUM">🌊 MACD Signal Line Momentum</option>
                <option value="BOLLINGER_BREAKOUT">💥 Bollinger Bands Volatility Breakout</option>
              </select>
            </div>

            {/* Timeframe & Date Range */}
            <div className="space-y-2">
              <label className="text-gray-400 block font-semibold">Bar Interval</label>
              <select
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-white font-semibold focus:outline-none focus:border-orange-500 cursor-pointer"
              >
                {TIMEFRAMES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label} Candlesticks</option>
                ))}
              </select>

              <label className="text-gray-400 block font-semibold pt-1">Date Range Window</label>
              <select
                value={dateRangeOption}
                onChange={(e) => setDateRangeOption(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-white font-semibold focus:outline-none focus:border-orange-500 cursor-pointer"
              >
                <option value="7d">Last 7 Days Historical Data</option>
                <option value="30d">Last 30 Days Historical Data</option>
                <option value="90d">Last 90 Days Historical Data</option>
                <option value="1y">Last 1 Year Historical Data</option>
              </select>
            </div>

            {/* Starting Balance & Risk */}
            <div className="space-y-2">
              <label className="text-gray-400 block font-semibold">Initial Backtest Capital (₹)</label>
              <input
                type="number"
                value={initialCapital}
                onChange={(e) => setInitialCapital(Number(e.target.value))}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-emerald-400 font-mono font-bold focus:outline-none focus:border-orange-500"
              />

              <div className="grid grid-cols-3 gap-1 pt-1">
                <div>
                  <label className="text-[10px] text-gray-400 block">Trade Size %</label>
                  <input
                    type="number"
                    value={tradeCapitalPct}
                    onChange={(e) => setTradeCapitalPct(Number(e.target.value))}
                    className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-gray-400 block">SL %</label>
                  <input
                    type="number"
                    step="0.1"
                    value={stopLossPct}
                    onChange={(e) => setStopLossPct(Number(e.target.value))}
                    className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-red-400 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-gray-400 block">TP %</label>
                  <input
                    type="number"
                    step="0.1"
                    value={takeProfitPct}
                    onChange={(e) => setTakeProfitPct(Number(e.target.value))}
                    className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-emerald-400 text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Run Button */}
          <button
            onClick={handleRunBacktest}
            disabled={isLoading}
            className="w-full btn-buy py-2.5 text-sm font-bold shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>Fetching Yahoo Historical Data & Simulating Strategy...</span>
              </>
            ) : (
              <>
                <Play size={16} />
                <span>EXECUTE BACKTEST ON {asset} (YAHOO REAL DATA)</span>
              </>
            )}
          </button>

          {/* Results Summary Dashboard */}
          {results && (
            results.error ? (
              <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-xs text-center">
                {results.error}
              </div>
            ) : (
              <div className="space-y-4">
                
                {/* Metric Summary Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 bg-gray-900/80 border border-gray-800 rounded-xl">
                    <span className="text-[10px] text-gray-400 uppercase block font-semibold">Net Profit / Loss</span>
                    <span className={`text-base font-extrabold font-mono ${metrics.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                      {metrics.netProfit >= 0 ? '+' : ''}₹{metrics.netProfit.toLocaleString('en-IN')}
                      <span className="text-xs ml-1 font-normal">({metrics.netProfitPct}%)</span>
                    </span>
                  </div>

                  <div className="p-3 bg-gray-900/80 border border-gray-800 rounded-xl">
                    <span className="text-[10px] text-gray-400 uppercase block font-semibold">Win Rate %</span>
                    <span className="text-base font-extrabold text-orange-400 font-mono">
                      {metrics.winRatePct}%
                      <span className="text-xs text-gray-400 ml-1 font-normal">({metrics.winCount}W / {metrics.lossCount}L)</span>
                    </span>
                  </div>

                  <div className="p-3 bg-gray-900/80 border border-gray-800 rounded-xl">
                    <span className="text-[10px] text-gray-400 uppercase block font-semibold">Profit Factor</span>
                    <span className="text-base font-extrabold text-blue-400 font-mono">
                      {metrics.profitFactor}x
                    </span>
                  </div>

                  <div className="p-3 bg-gray-900/80 border border-gray-800 rounded-xl">
                    <span className="text-[10px] text-gray-400 uppercase block font-semibold">Max Peak Drawdown</span>
                    <span className="text-base font-extrabold text-red-400 font-mono">
                      -{metrics.maxDrawdownPct}%
                    </span>
                  </div>
                </div>

                {/* Trade Log Table */}
                <div className="bg-gray-900/80 border border-gray-800 rounded-xl p-3">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                      <CheckCircle size={14} className="text-emerald-400" />
                      Simulated Trades Log ({results.trades.length} Trades Executed)
                    </h3>
                    <button
                      onClick={handleExportCSV}
                      className="px-2.5 py-1 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded text-[11px] font-semibold flex items-center gap-1 transition"
                    >
                      <Download size={12} />
                      Export CSV
                    </button>
                  </div>

                  <div className="max-h-52 overflow-y-auto font-mono text-xs">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-gray-800 text-[10px] text-gray-400 font-sans uppercase">
                          <th className="py-2 px-2">ID</th>
                          <th className="py-2 px-2">Open Time</th>
                          <th className="py-2 px-2">Type</th>
                          <th className="py-2 px-2">Entry → Exit</th>
                          <th className="py-2 px-2">P&L (₹)</th>
                          <th className="py-2 px-2">Reason</th>
                        </tr>
                      </thead>
                      <tbody>
                        {results.trades.map((t) => (
                          <tr key={t.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                            <td className="py-2 px-2 text-gray-400">{t.id}</td>
                            <td className="py-2 px-2 text-gray-300 font-sans text-[11px]">{t.openTime}</td>
                            <td className="py-2 px-2">
                              <span className={`badge ${t.type === 'BUY' ? 'badge-green' : 'badge-red'}`}>
                                {t.type}
                              </span>
                            </td>
                            <td className="py-2 px-2 text-gray-300">
                              ₹{t.entryPrice} → ₹{t.exitPrice}
                            </td>
                            <td className={`py-2 px-2 font-bold ${t.pnl >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                              {t.pnl >= 0 ? '+' : ''}₹{t.pnl.toLocaleString('en-IN')} ({t.pnlPct}%)
                            </td>
                            <td className="py-2 px-2 text-gray-400 font-sans text-[11px]">{t.reason}</td>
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
    </div>
  );
}
