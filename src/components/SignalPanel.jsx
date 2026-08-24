import React from 'react';
import { STRATEGIES } from '../services/strategyEngine';
import { Target, Gauge, Cpu, Clock, ShieldAlert } from 'lucide-react';

export default function SignalPanel({
  selectedStrategy,
  setSelectedStrategy,
  analysis,
  currentPrice,
  autoBotEnabled,
}) {
  const { signal, confidence, reason, indicators, stopLoss, takeProfit } = analysis;

  const now = new Date();
  const istHours = (now.getUTCHours() + 5 + Math.floor((now.getUTCMinutes() + 30) / 60)) % 24;
  const istMinutes = (now.getUTCMinutes() + 30) % 60;
  const istTimeStr = `${String(istHours).padStart(2, '0')}:${String(istMinutes).padStart(2, '0')}`;
  const isPast1500 = istHours > 15 || (istHours === 15 && istMinutes >= 0);
  const isBefore0915 = istHours < 9 || (istHours === 9 && istMinutes < 15);

  const getSignalBadge = () => {
    switch (signal) {
      case 'BUY':
        return (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 font-extrabold text-lg animate-pulse-slow">
            <span>BUY SIGNAL 🚀</span>
          </div>
        );
      case 'SELL':
        return (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-500/20 border border-red-500/40 text-red-400 font-extrabold text-lg animate-pulse-slow">
            <span>SELL SIGNAL 📉</span>
          </div>
        );
      default:
        return (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 font-bold text-base">
            <span>NEUTRAL HOLD ⚖️</span>
          </div>
        );
    }
  };

  const rsi = indicators?.rsi;
  let rsiStatus = 'Neutral';
  let rsiColor = 'text-gray-300';
  if (rsi < 30) {
    rsiStatus = 'Oversold (<30)';
    rsiColor = 'text-emerald-400';
  } else if (rsi > 70) {
    rsiStatus = 'Overbought (>70)';
    rsiColor = 'text-red-400';
  }

  return (
    <div className="glass-panel p-4 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between pb-3 border-b border-gray-800 mb-3">
          <div className="flex items-center gap-2">
            <Cpu size={18} className="text-orange-400" />
            <h2 className="font-bold text-white text-sm tracking-wide">INDIAN ALGO ENGINE</h2>
          </div>
          <span className={`badge ${autoBotEnabled ? 'badge-green' : 'badge-amber'}`}>
            {autoBotEnabled ? 'Bot Active' : 'Manual / Auto Ready'}
          </span>
        </div>

        {/* 🛡️ Market Session & Risk Engine Entry Status Banner */}
        {isPast1500 ? (
          <div className="p-2.5 mb-3 bg-red-500/10 border border-red-500/30 rounded-lg flex items-center gap-2 text-xs text-red-300">
            <ShieldAlert size={16} className="text-red-400 shrink-0" />
            <span>
              <strong>15:00 IST Cutoff Active ({istTimeStr} IST):</strong> New trade entries blocked by RiskEngine to protect against market close square-off.
            </span>
          </div>
        ) : isBefore0915 ? (
          <div className="p-2.5 mb-3 bg-amber-500/10 border border-amber-500/30 rounded-lg flex items-center gap-2 text-xs text-amber-300">
            <Clock size={16} className="text-amber-400 shrink-0" />
            <span>
              <strong>Pre-Market Session ({istTimeStr} IST):</strong> Orders will be executed once regular market opens at 09:15 IST.
            </span>
          </div>
        ) : null}

        {/* Strategy Selector */}
        <div className="mb-4">
          <label className="block text-xs font-semibold text-gray-400 mb-1">
            Active Trading Strategy:
          </label>
          <select
            value={selectedStrategy}
            onChange={(e) => setSelectedStrategy(e.target.value)}
            className="w-full bg-gray-900 text-white text-xs font-semibold border border-gray-700 rounded-lg p-2 focus:outline-none focus:border-orange-500 cursor-pointer hover:border-gray-600 transition"
          >
            {STRATEGIES.map((strat) => (
              <option key={strat.id} value={strat.id}>
                {strat.name} ({strat.type})
              </option>
            ))}
          </select>
          <p className="text-[11px] text-gray-400 mt-1 italic">
            {STRATEGIES.find((s) => s.id === selectedStrategy)?.description}
          </p>
        </div>

        {/* Signal & Confidence Display */}
        <div className="p-3 bg-gray-900/90 rounded-xl border border-gray-800 mb-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div>
              <span className="text-[11px] text-gray-400 uppercase font-semibold">Algorithmic Decision</span>
              {getSignalBadge()}
            </div>

            {/* Confidence Gauge */}
            <div className="text-right">
              <span className="text-[11px] text-gray-400 uppercase font-semibold block">Confidence</span>
              <div className="flex items-center gap-1 text-lg font-extrabold text-orange-400 font-mono">
                <Gauge size={16} />
                <span>{confidence}%</span>
              </div>
            </div>
          </div>

          {/* Confidence Progress Bar */}
          <div className="w-full bg-gray-800 h-1.5 rounded-full overflow-hidden mb-2">
            <div
              className={`h-full transition-all duration-500 ${
                signal === 'BUY' ? 'bg-emerald-500' : signal === 'SELL' ? 'bg-red-500' : 'bg-orange-500'
              }`}
              style={{ width: `${confidence}%` }}
            ></div>
          </div>

          {/* Signal Rationale */}
          <p className="text-xs text-gray-300 font-medium leading-snug">
            💡 <span className="text-gray-400">Analysis:</span> {reason}
          </p>
        </div>

        {/* Dynamic Indicators Grid */}
        <div className="grid grid-cols-2 gap-2 mb-4 font-mono text-xs">
          <div className="p-2 bg-gray-900/60 rounded-lg border border-gray-800">
            <span className="text-[10px] text-gray-400 block uppercase font-sans">RSI (14)</span>
            <div className="flex justify-between items-center mt-0.5">
              <span className="font-bold text-white">{rsi ? rsi.toFixed(1) : '--'}</span>
              <span className={`text-[10px] font-bold ${rsiColor}`}>{rsiStatus}</span>
            </div>
          </div>

          <div className="p-2 bg-gray-900/60 rounded-lg border border-gray-800">
            <span className="text-[10px] text-gray-400 block uppercase font-sans">EMA 20 vs 50</span>
            <div className="flex justify-between items-center mt-0.5">
              <span className="font-bold text-white">
                {indicators?.emaFast && indicators?.emaSlow
                  ? indicators.emaFast > indicators.emaSlow
                    ? 'Bullish 🟢'
                    : 'Bearish 🔴'
                  : '--'}
              </span>
            </div>
          </div>
        </div>

        {/* Target Levels Box in ₹ INR */}
        {(signal === 'BUY' || signal === 'SELL') && (
          <div className="p-3 bg-gray-900/90 rounded-xl border border-gray-800 font-mono text-xs">
            <div className="flex items-center gap-1.5 mb-2 font-sans font-semibold text-gray-300 text-[11px]">
              <Target size={14} className="text-orange-400" />
              <span>Recommended Target Levels (₹ INR)</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="p-1.5 bg-emerald-500/10 border border-emerald-500/20 rounded-md">
                <span className="text-[10px] text-emerald-400 block font-sans">Take Profit (TP)</span>
                <span className="font-bold text-emerald-400">₹{takeProfit?.toLocaleString('en-IN')}</span>
              </div>
              <div className="p-1.5 bg-red-500/10 border border-red-500/20 rounded-md">
                <span className="text-[10px] text-red-400 block font-sans">Stop Loss (SL)</span>
                <span className="font-bold text-red-400">₹{stopLoss?.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
