import React from 'react';
import { 
  Zap, 
  TrendingUp, 
  TrendingDown, 
  Minus, 
  CheckCircle, 
  Bot, 
  ShieldAlert,
  Flame,
  Star
} from 'lucide-react';

export default function SignalPanel({
  selectedStrategy,
  setSelectedStrategy,
  analysis,
  currentPrice,
  autoBotEnabled,
  selectedAsset,
  botTargetStocks = [],
  onToggleBotTargetStock,
}) {
  const { signal, confidence, reason, indicators, recommendedEntry, stopLoss, takeProfit } = analysis;

  const isTargetFlagged = botTargetStocks.includes(selectedAsset?.toUpperCase());
  const isBotTradeEligible = isTargetFlagged && autoBotEnabled && confidence >= 75;

  return (
    <div className="glass-panel p-4 flex flex-col h-full space-y-4">
      
      {/* Strategy Selector Header */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs font-semibold text-gray-400">
          <span className="flex items-center gap-1.5 text-white font-bold">
            <Zap size={14} className="text-orange-400" />
            Quant Strategy Engine
          </span>
          <span className="badge badge-amber text-[10px]">Real-Time Analysis</span>
        </div>

        <select
          value={selectedStrategy}
          onChange={(e) => setSelectedStrategy(e.target.value)}
          className="w-full bg-gray-900/90 text-white text-xs font-semibold border border-gray-700 rounded-lg p-2 focus:outline-none focus:border-orange-500 cursor-pointer hover:border-gray-600 transition"
        >
          <option value="MULTI_CONFLUENCE">🎯 Smart Confluence (Multi-Indicator)</option>
          <option value="EMA_CROSS">⚡ Dual EMA Golden Crossover (20 / 50)</option>
          <option value="RSI_REVERSAL">📊 RSI Oversold / Overbought Reversal</option>
          <option value="MACD_MOMENTUM">🌊 MACD Signal Line Momentum</option>
          <option value="BOLLINGER_BREAKOUT">💥 Bollinger Bands Volatility Breakout</option>
        </select>
      </div>

      {/* Per-Stock Bot Flag Control Button */}
      <div className="p-3 bg-gray-900/80 rounded-xl border border-gray-800 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-gray-300 flex items-center gap-1.5">
            <Bot size={14} className="text-orange-400" />
            Bot Target Flag for <strong className="text-orange-400 font-mono">{selectedAsset}</strong>
          </span>
          <span className={`badge ${isTargetFlagged ? 'badge-green' : 'badge-amber'}`}>
            {isTargetFlagged ? 'FLAGGED 🤖' : 'IGNORED'}
          </span>
        </div>

        <button
          onClick={() => onToggleBotTargetStock && onToggleBotTargetStock(selectedAsset)}
          className={`w-full py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-2 border ${
            isTargetFlagged
              ? 'bg-emerald-600/20 text-emerald-400 border-emerald-500/40 hover:bg-emerald-600/30 shadow-md shadow-emerald-500/10'
              : 'bg-gray-800 text-gray-300 border-gray-700 hover:bg-gray-700 hover:text-white'
          }`}
        >
          <Star size={14} className={isTargetFlagged ? 'fill-emerald-400 text-emerald-400' : 'text-gray-400'} />
          <span>{isTargetFlagged ? `Flagged: Bot Will Auto-Trade ${selectedAsset}` : `Flag ${selectedAsset} for Bot Auto-Trading`}</span>
        </button>

        <p className="text-[10px] text-gray-400 leading-tight">
          {!isTargetFlagged 
            ? `⚠️ Stock is UNFLAGGED. Flag ${selectedAsset} so the bot can auto-trade it.` 
            : !autoBotEnabled 
              ? `⚠️ Stock is flagged, but ALGO BOT is OFF. Turn ALGO BOT ON in top bar.`
              : confidence < 75
                ? `⏳ Bot is monitoring ${selectedAsset}. Waiting for Confidence ≥ 75% (Currently ${confidence}%).`
                : `✅ Bot Active & Executing on ${selectedAsset} (Confidence ${confidence}% ≥ 75%).`}
        </p>
      </div>

      {/* Primary Signal Badge */}
      <div className="p-4 bg-gray-900/80 rounded-xl border border-gray-800 text-center space-y-2">
        <span className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider block">Live Signal Direction</span>
        
        <div className="flex items-center justify-center gap-2">
          {signal === 'BUY' && (
            <div className={`flex items-center gap-2 px-4 py-2 rounded-xl text-lg font-black tracking-wide ${
              confidence >= 75 
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 animate-pulse'
                : 'bg-emerald-500/10 text-emerald-400/80 border border-emerald-500/20 text-sm'
            }`}>
              <TrendingUp size={22} />
              <span>{confidence >= 75 ? 'STRONG BUY SIGNAL (75%+ CONFIDENCE)' : 'BUY SIGNAL (BUILDING CONFIDENCE)'}</span>
            </div>
          )}
          {signal === 'SELL' && (
            <div className={`flex items-center gap-2 px-4 py-2 rounded-xl text-lg font-black tracking-wide ${
              confidence >= 75 
                ? 'bg-red-500/20 text-red-400 border border-red-500/40 animate-pulse'
                : 'bg-red-500/10 text-red-400/80 border border-red-500/20 text-sm'
            }`}>
              <TrendingDown size={22} />
              <span>{confidence >= 75 ? 'STRONG SELL SIGNAL (75%+ CONFIDENCE)' : 'SELL SIGNAL (BUILDING CONFIDENCE)'}</span>
            </div>
          )}
          {signal === 'NEUTRAL' && (
            <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-800 text-gray-300 border border-gray-700 text-sm font-bold">
              <Minus size={20} />
              <span>NEUTRAL / CONSOLIDATION</span>
            </div>
          )}
        </div>

        {/* Confidence Gauge Bar */}
        <div className="space-y-1 pt-1">
          <div className="flex justify-between text-xs font-semibold">
            <span className="text-gray-400">Bot Entry Confidence Threshold</span>
            <span className={`font-mono ${confidence >= 75 ? 'text-emerald-400 font-bold' : 'text-amber-400'}`}>
              {confidence}% {confidence >= 75 ? '✅ (Triggers Bot)' : '⏳ (Requires 75%)'}
            </span>
          </div>
          <div className="w-full bg-gray-800 h-2 rounded-full overflow-hidden relative">
            <div
              className={`h-full transition-all duration-500 ${
                confidence >= 75 ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
              style={{ width: `${confidence}%` }}
            />
            {/* 75% Marker Line */}
            <div className="absolute top-0 bottom-0 left-[75%] w-0.5 bg-white shadow-sm" title="75% Bot Entry Threshold" />
          </div>
        </div>

        <p className="text-xs text-gray-300 font-sans italic pt-1">"{reason}"</p>
      </div>

      {/* Target Levels in ₹ INR */}
      <div className="grid grid-cols-3 gap-2 p-3 bg-gray-900/60 rounded-xl border border-gray-800 text-center font-mono text-xs">
        <div>
          <span className="text-[10px] text-gray-400 block font-sans uppercase">Entry Target</span>
          <span className="font-bold text-white">₹{recommendedEntry ? recommendedEntry.toLocaleString('en-IN') : '---'}</span>
        </div>
        <div>
          <span className="text-[10px] text-red-400 block font-sans uppercase">Stop Loss</span>
          <span className="font-bold text-red-400">₹{stopLoss ? stopLoss.toLocaleString('en-IN') : '---'}</span>
        </div>
        <div>
          <span className="text-[10px] text-emerald-400 block font-sans uppercase">Take Profit</span>
          <span className="font-bold text-emerald-400">₹{takeProfit ? takeProfit.toLocaleString('en-IN') : '---'}</span>
        </div>
      </div>

      {/* Indicator Breakdown */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-1">
        <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block">Live Technical Indicators</span>
        
        {indicators && (
          <div className="grid grid-cols-2 gap-2 text-xs font-mono">
            <div className="p-2 bg-gray-900/40 rounded-lg border border-gray-800/80">
              <span className="text-[10px] text-gray-400 block font-sans">EMA 20 vs 50</span>
              <span className={`font-bold ${indicators.ema20 > indicators.ema50 ? 'text-emerald-400' : 'text-red-400'}`}>
                {indicators.ema20 > indicators.ema50 ? 'Bullish Cross' : 'Bearish Cross'}
              </span>
            </div>

            <div className="p-2 bg-gray-900/40 rounded-lg border border-gray-800/80">
              <span className="text-[10px] text-gray-400 block font-sans">RSI (14)</span>
              <span className={`font-bold ${indicators.rsi >= 65 ? 'text-red-400' : indicators.rsi <= 35 ? 'text-emerald-400' : 'text-amber-400'}`}>
                {indicators.rsi ? indicators.rsi.toFixed(1) : '---'}
              </span>
            </div>

            <div className="p-2 bg-gray-900/40 rounded-lg border border-gray-800/80">
              <span className="text-[10px] text-gray-400 block font-sans">MACD Hist</span>
              <span className={`font-bold ${indicators.macdHist >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                {indicators.macdHist ? indicators.macdHist.toFixed(2) : '---'}
              </span>
            </div>

            <div className="p-2 bg-gray-900/40 rounded-lg border border-gray-800/80">
              <span className="text-[10px] text-gray-400 block font-sans">Market Trend</span>
              <span className="font-bold text-orange-400">
                {indicators.ema20 > indicators.ema50 ? 'Uptrend 📈' : 'Downtrend 📉'}
              </span>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}
