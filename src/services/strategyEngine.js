/**
 * Canonical Algorithmic Strategy Engine (Phase 12 Core Audit Fixed)
 * Enforces strict 3-indicator confluence for Smart Multi-Confluence SC-1.0:
 * BUY:  EMA20 > EMA50 AND (RSI >= 50 OR RSI < 35 [Oversold Recovery]) AND MACD Histogram > 0 AND MACD > Signal
 * SELL: EMA20 < EMA50 AND (RSI <= 50 OR RSI > 65 [Overbought Pullback]) AND MACD Histogram < 0 AND MACD < Signal
 * Renames confidence -> signalScore.
 * Provides central frozen SC-1.0 configuration object.
 */

import {
  calculateEMA,
  calculateRSI,
  calculateMACD,
  calculateBollingerBands,
} from './indicators.js';

export const FROZEN_STRATEGY_CONFIG = Object.freeze({
  strategyVersion: 'SC-1.0',
  strategyId: 'MULTI_CONFLUENCE',
  strategyName: 'Smart Multi-Confluence',
  emaFastPeriod: 20,
  emaSlowPeriod: 50,
  rsiPeriod: 14,
  macdFastPeriod: 12,
  macdSlowPeriod: 26,
  macdSignalPeriod: 9,
  stopLossPct: 0.8,
  takeProfitPct: 2.0,
  engineVersion: 'BT-2.0',
  costModelVersion: 'INDIAN_EQUITY_MIS_V1',
});

export const STRATEGIES = [
  {
    id: 'MULTI_CONFLUENCE',
    name: 'Smart Confluence (SC-1.0)',
    description: 'Enforces 3-indicator confirmation: EMA20/50 trend + RSI14 (momentum >= 50 or oversold recovery < 35) + MACD histogram & signal line crossover.',
    type: 'Hybrid Confluence',
  },
  {
    id: 'EMA_CROSSOVER',
    name: 'Dual EMA Golden/Death Cross',
    description: 'Triggers BUY when Fast EMA (20) crosses Slow EMA (50) upwards; SELL on downward cross.',
    type: 'Trend Following',
  },
  {
    id: 'RSI_REVERSAL',
    name: 'RSI Mean Reversion',
    description: 'Triggers BUY when RSI drops below 30 (Oversold); SELL when RSI exceeds 70 (Overbought).',
    type: 'Oscillator',
  },
  {
    id: 'MACD_MOMENTUM',
    name: 'MACD Momentum Crossover',
    description: 'Triggers BUY when MACD line crosses Signal line upwards with positive histogram growth.',
    type: 'Momentum',
  },
  {
    id: 'BOLLINGER_BREAKOUT',
    name: 'Bollinger Band Squeeze & Bounce',
    description: 'Triggers BUY when price touches Lower Band & bounces; SELL at Upper Band.',
    type: 'Volatility',
  },
];

/**
 * Evaluate strategy on candles array and return signal analysis for the latest candle
 */
export function evaluateStrategy(candles, strategyId = 'MULTI_CONFLUENCE', params = {}) {
  if (!candles || candles.length < 50) {
    return {
      signal: 'NEUTRAL',
      signalScore: 0,
      confidence: 0, // Legacy fallback mapping
      signalReason: 'Gathering historical market data (Need at least 50 candles)...',
      indicatorSnapshot: {},
      indicators: {},
      entryReference: 0,
      recommendedEntry: 0,
      stopLoss: 0,
      takeProfit: 0,
    };
  }

  // Force SC-1.0 parameters when strategyId is MULTI_CONFLUENCE
  const isSC10 = strategyId === 'MULTI_CONFLUENCE';
  const emaFastPeriod = isSC10 ? FROZEN_STRATEGY_CONFIG.emaFastPeriod : (params.emaFastPeriod || 20);
  const emaSlowPeriod = isSC10 ? FROZEN_STRATEGY_CONFIG.emaSlowPeriod : (params.emaSlowPeriod || 50);
  const rsiPeriod = isSC10 ? FROZEN_STRATEGY_CONFIG.rsiPeriod : (params.rsiPeriod || 14);
  const slPct = isSC10 ? FROZEN_STRATEGY_CONFIG.stopLossPct : (params.stopLossPct || 1.5);
  const tpPct = isSC10 ? FROZEN_STRATEGY_CONFIG.takeProfitPct : (params.takeProfitPct || 3.0);

  const currentCandle = candles[candles.length - 1];
  const currentPrice = currentCandle.close;

  // Compute indicators
  const emaFast = calculateEMA(candles, emaFastPeriod);
  const emaSlow = calculateEMA(candles, emaSlowPeriod);
  const rsi = calculateRSI(candles, rsiPeriod);
  const macd = calculateMACD(candles);
  const bb = calculateBollingerBands(candles, 20, 2);

  const len = candles.length;
  const currEmaFast = emaFast[len - 1]?.value ?? null;
  const prevEmaFast = emaFast[len - 2]?.value ?? null;
  const currEmaSlow = emaSlow[len - 1]?.value ?? null;
  const prevEmaSlow = emaSlow[len - 2]?.value ?? null;

  const currRsi = rsi[len - 1]?.value ?? 50;
  const prevRsi = rsi[len - 2]?.value ?? 50;

  const currMacd = macd[len - 1];
  const prevMacd = macd[len - 2];
  const currBB = bb[len - 1];

  let signal = 'NEUTRAL';
  let signalScore = 0;
  let signalReason = 'Market consolidation / Confluence criteria not met.';

  const indicatorSnapshot = {
    ema20: currEmaFast,
    ema50: currEmaSlow,
    rsi14: currRsi,
    macd: currMacd ? currMacd.macd : null,
    macdSignal: currMacd ? currMacd.signal : null,
    macdHistogram: currMacd ? currMacd.histogram : null,
    bbUpper: currBB ? currBB.upper : null,
    bbLower: currBB ? currBB.lower : null,
  };

  switch (strategyId) {
    case 'EMA_CROSSOVER': {
      if (currEmaFast && prevEmaFast && currEmaSlow && prevEmaSlow) {
        const isGoldenCross = prevEmaFast <= prevEmaSlow && currEmaFast > currEmaSlow;
        const isDeathCross = prevEmaFast >= prevEmaSlow && currEmaFast < currEmaSlow;

        if (isGoldenCross) {
          signal = 'BUY';
          signalScore = 80;
          signalReason = `Golden Cross: EMA20 (${currEmaFast.toFixed(2)}) crossed above EMA50 (${currEmaSlow.toFixed(2)}).`;
        } else if (isDeathCross) {
          signal = 'SELL';
          signalScore = 80;
          signalReason = `Death Cross: EMA20 (${currEmaFast.toFixed(2)}) crossed below EMA50 (${currEmaSlow.toFixed(2)}).`;
        }
      }
      break;
    }

    case 'RSI_REVERSAL': {
      if (currRsi < 30) {
        signal = 'BUY';
        signalScore = 85;
        signalReason = `RSI Oversold (${currRsi.toFixed(1)} < 30). Mean-reversion buy.`;
      } else if (currRsi > 70) {
        signal = 'SELL';
        signalScore = 85;
        signalReason = `RSI Overbought (${currRsi.toFixed(1)} > 70). Mean-reversion sell.`;
      }
      break;
    }

    case 'MACD_MOMENTUM': {
      if (currMacd && prevMacd && currMacd.macd !== null && currMacd.signal !== null) {
        const isBullishMacd = prevMacd.macd <= prevMacd.signal && currMacd.macd > currMacd.signal;
        const isBearishMacd = prevMacd.macd >= prevMacd.signal && currMacd.macd < currMacd.signal;

        if (isBullishMacd) {
          signal = 'BUY';
          signalScore = 80;
          signalReason = `Bullish MACD Crossover: MACD (${currMacd.macd.toFixed(2)}) crossed above Signal (${currMacd.signal.toFixed(2)}).`;
        } else if (isBearishMacd) {
          signal = 'SELL';
          signalScore = 80;
          signalReason = `Bearish MACD Crossover: MACD (${currMacd.macd.toFixed(2)}) crossed below Signal (${currMacd.signal.toFixed(2)}).`;
        }
      }
      break;
    }

    case 'BOLLINGER_BREAKOUT': {
      if (currBB) {
        if (currentPrice <= currBB.lower) {
          signal = 'BUY';
          signalScore = 80;
          signalReason = `Price touched Lower Bollinger Band (₹${currBB.lower.toFixed(2)}).`;
        } else if (currentPrice >= currBB.upper) {
          signal = 'SELL';
          signalScore = 80;
          signalReason = `Price touched Upper Bollinger Band (₹${currBB.upper.toFixed(2)}).`;
        }
      }
      break;
    }

    case 'MULTI_CONFLUENCE':
    default: {
      // STRICT SC-1.0 REQUIREMENT: ALL 3 CONFIRMATIONS MANDATORY!
      const isEmaBullish = currEmaFast && currEmaSlow && currEmaFast > currEmaSlow;
      const isEmaBearish = currEmaFast && currEmaSlow && currEmaFast < currEmaSlow;

      const isRsiBullish = currRsi >= 50 || currRsi < 35; // Bullish momentum or oversold recovery
      const isRsiBearish = currRsi <= 50 || currRsi > 65; // Bearish momentum or overbought pullback

      const isMacdBullish = currMacd && currMacd.histogram > 0 && currMacd.macd > currMacd.signal;
      const isMacdBearish = currMacd && currMacd.histogram < 0 && currMacd.macd < currMacd.signal;

      if (isEmaBullish && isRsiBullish && isMacdBullish) {
        signal = 'BUY';
        signalScore = 90;
        signalReason = `SC-1.0 Bullish Confluence: Uptrend (EMA20 ${currEmaFast.toFixed(2)} > EMA50 ${currEmaSlow.toFixed(2)}) + RSI Bullish (${currRsi.toFixed(1)}) + MACD Histogram Positive (${currMacd.histogram.toFixed(2)}).`;
      } else if (isEmaBearish && isRsiBearish && isMacdBearish) {
        signal = 'SELL';
        signalScore = 90;
        signalReason = `SC-1.0 Bearish Confluence: Downtrend (EMA20 ${currEmaFast.toFixed(2)} < EMA50 ${currEmaSlow.toFixed(2)}) + RSI Bearish (${currRsi.toFixed(1)}) + MACD Histogram Negative (${currMacd.histogram.toFixed(2)}).`;
      } else {
        signal = 'NEUTRAL';
        signalScore = 0;
        signalReason = 'SC-1.0 Confluence Not Met: Requires 3/3 confirmation across EMA20/50, RSI14, and MACD.';
      }
      break;
    }
  }

  // Calculate SL / TP
  let stopLoss = 0;
  let takeProfit = 0;
  if (signal === 'BUY') {
    stopLoss = Number((currentPrice * (1 - slPct / 100)).toFixed(2));
    takeProfit = Number((currentPrice * (1 + tpPct / 100)).toFixed(2));
  } else if (signal === 'SELL') {
    stopLoss = Number((currentPrice * (1 + slPct / 100)).toFixed(2));
    takeProfit = Number((currentPrice * (1 - tpPct / 100)).toFixed(2));
  }

  return {
    strategyVersion: isSC10 ? 'SC-1.0' : 'EXPERIMENTAL',
    signal,
    signalScore,
    confidence: signalScore, // Legacy backward compatibility mapping
    reason: signalReason,
    signalReason,
    indicatorSnapshot,
    indicators: indicatorSnapshot, // Legacy backward compatibility mapping
    entryReference: currentPrice,
    recommendedEntry: currentPrice,
    stopLoss,
    takeProfit,
  };
}
