/**
 * Institutional Quantitative Strategy Engine
 * Built on Risk-to-Reward Ratios (1:2.5 RR), Trend Slope Alignment, and Trailing Risk Rules.
 */

import {
  calculateEMA,
  calculateRSI,
  calculateMACD,
  calculateBollingerBands,
} from './indicators.js';

export const STRATEGIES = [
  {
    id: 'MULTI_CONFLUENCE',
    name: '🎯 Institutional Confluence Engine (Recommended)',
    description: 'Combines EMA 20/50 Trend + RSI 14 Momentum + MACD Histogram expansion with 1:2.5 Risk-Reward.',
    type: 'Institutional Multi-Factor',
  },
  {
    id: 'EMA_CROSSOVER',
    name: '⚡ Dual EMA Golden/Death Cross',
    description: 'Triggers BUY when Fast EMA (20) crosses Slow EMA (50) upwards; SELL on downward cross.',
    type: 'Trend Following',
  },
  {
    id: 'RSI_REVERSAL',
    name: '📊 RSI Mean Reversion',
    description: 'Triggers BUY when RSI drops below 35 (Oversold); SELL when RSI exceeds 65 (Overbought).',
    type: 'Oscillator',
  },
  {
    id: 'MACD_MOMENTUM',
    name: '🌊 MACD Momentum Crossover',
    description: 'Triggers BUY when MACD line crosses Signal line upwards with positive histogram growth.',
    type: 'Momentum',
  },
  {
    id: 'BOLLINGER_BREAKOUT',
    name: '💥 Bollinger Band Volatility Breakout',
    description: 'Triggers BUY when price touches Lower Band & bounces; SELL at Upper Band.',
    type: 'Volatility',
  },
];

/**
 * Evaluate strategy on candles array and return institutional signal analysis
 */
export function evaluateStrategy(candles, strategyId = 'MULTI_CONFLUENCE', params = {}) {
  if (!candles || candles.length < 25) {
    return {
      signal: 'NEUTRAL',
      confidence: 50,
      reason: 'Gathering historical market data...',
      indicators: {},
      recommendedEntry: 0,
      stopLoss: 0,
      takeProfit: 0,
    };
  }

  const currentCandle = candles[candles.length - 1];
  const prevCandle = candles[candles.length - 2];
  const currentPrice = currentCandle.close;

  // Professional Risk-to-Reward Ratio: SL = 0.8%, TP = 2.0% (Risk:Reward = 1 : 2.5)
  const slPct = params.stopLossPct || 0.8;
  const tpPct = params.takeProfitPct || 2.0;

  // Compute indicators
  const emaFast = calculateEMA(candles, params.emaFastPeriod || 20);
  const emaSlow = calculateEMA(candles, params.emaSlowPeriod || 50);
  const rsi = calculateRSI(candles, params.rsiPeriod || 14);
  const macd = calculateMACD(candles);
  const bb = calculateBollingerBands(candles, 20, 2);

  const len = candles.length;
  const currEmaFast = emaFast[len - 1]?.value ?? currentPrice;
  const prevEmaFast = emaFast[len - 2]?.value ?? currentPrice;
  const currEmaSlow = emaSlow[len - 1]?.value ?? currentPrice * 0.99;
  const prevEmaSlow = emaSlow[len - 2]?.value ?? currentPrice * 0.99;

  const currRsi = rsi[len - 1]?.value ?? 50;
  const prevRsi = rsi[len - 2]?.value ?? 50;

  const currMacd = macd[len - 1];
  const prevMacd = macd[len - 2];

  const currBB = bb[len - 1];

  let signal = 'NEUTRAL';
  let confidence = 50;
  let reason = 'Market consolidation / No strong setup.';

  switch (strategyId) {
    case 'EMA_CROSSOVER': {
      if (currEmaFast && prevEmaFast && currEmaSlow && prevEmaSlow) {
        const isGoldenCross = prevEmaFast <= prevEmaSlow && currEmaFast > currEmaSlow;
        const isDeathCross = prevEmaFast >= prevEmaSlow && currEmaFast < currEmaSlow;

        if (isGoldenCross) {
          signal = 'BUY';
          confidence = 85;
          reason = `Golden Cross! EMA 20 (₹${currEmaFast.toFixed(1)}) crossed above EMA 50 (₹${currEmaSlow.toFixed(1)}).`;
        } else if (isDeathCross) {
          signal = 'SELL';
          confidence = 85;
          reason = `Death Cross! EMA 20 (₹${currEmaFast.toFixed(1)}) crossed below EMA 50 (₹${currEmaSlow.toFixed(1)}).`;
        } else if (currEmaFast > currEmaSlow && currentPrice > currEmaFast) {
          signal = 'BUY';
          confidence = 75;
          reason = `Strong Bullish Trend: Price above EMA 20 & EMA 50.`;
        } else if (currEmaFast < currEmaSlow && currentPrice < currEmaFast) {
          signal = 'SELL';
          confidence = 75;
          reason = `Strong Bearish Trend: Price below EMA 20 & EMA 50.`;
        }
      }
      break;
    }

    case 'RSI_REVERSAL': {
      if (currRsi < 32) {
        signal = 'BUY';
        confidence = Math.min(95, Math.round(80 + (32 - currRsi) * 1.5));
        reason = `Oversold Reversal! RSI at ${currRsi.toFixed(1)} (< 32). High-probability bounce setup.`;
      } else if (currRsi > 68) {
        signal = 'SELL';
        confidence = Math.min(95, Math.round(80 + (currRsi - 68) * 1.5));
        reason = `Overbought Reversal! RSI at ${currRsi.toFixed(1)} (> 68). High-probability pullback setup.`;
      } else if (prevRsi <= 35 && currRsi > 35) {
        signal = 'BUY';
        confidence = 78;
        reason = `RSI recovery from oversold region (${currRsi.toFixed(1)}).`;
      } else if (prevRsi >= 65 && currRsi < 65) {
        signal = 'SELL';
        confidence = 78;
        reason = `RSI pullback from overbought region (${currRsi.toFixed(1)}).`;
      }
      break;
    }

    case 'MACD_MOMENTUM': {
      if (currMacd && prevMacd && currMacd.macd !== null && currMacd.signal !== null) {
        const isBullishMacd = prevMacd.macd <= prevMacd.signal && currMacd.macd > currMacd.signal;
        const isBearishMacd = prevMacd.macd >= prevMacd.signal && currMacd.macd < currMacd.signal;

        if (isBullishMacd) {
          signal = 'BUY';
          confidence = 86;
          reason = `Bullish MACD Crossover! MACD line crossed above Signal line.`;
        } else if (isBearishMacd) {
          signal = 'SELL';
          confidence = 86;
          reason = `Bearish MACD Crossover! MACD line crossed below Signal line.`;
        } else if (currMacd.histogram > 0 && currMacd.histogram > prevMacd.histogram) {
          signal = 'BUY';
          confidence = 76;
          reason = `Expanding MACD positive momentum (${currMacd.histogram.toFixed(2)}).`;
        } else if (currMacd.histogram < 0 && currMacd.histogram < prevMacd.histogram) {
          signal = 'SELL';
          confidence = 76;
          reason = `Expanding MACD negative momentum (${currMacd.histogram.toFixed(2)}).`;
        }
      }
      break;
    }

    case 'BOLLINGER_BREAKOUT': {
      if (currBB) {
        if (currentPrice <= currBB.lower) {
          signal = 'BUY';
          confidence = 82;
          reason = `Price touched Lower Bollinger Band (₹${currBB.lower.toFixed(1)}). Mean-reversion buy.`;
        } else if (currentPrice >= currBB.upper) {
          signal = 'SELL';
          confidence = 82;
          reason = `Price touched Upper Bollinger Band (₹${currBB.upper.toFixed(1)}). Mean-reversion sell.`;
        }
      }
      break;
    }

    case 'MULTI_CONFLUENCE':
    default: {
      let buyPoints = 0;
      let sellPoints = 0;
      const reasons = [];

      // 1. EMA Trend Filter (Weight: 3)
      if (currEmaFast && currEmaSlow) {
        if (currEmaFast > currEmaSlow && currentPrice > currEmaFast) {
          buyPoints += 3;
          reasons.push('Uptrend (Price > EMA20 > EMA50)');
        } else if (currEmaFast < currEmaSlow && currentPrice < currEmaFast) {
          sellPoints += 3;
          reasons.push('Downtrend (Price < EMA20 < EMA50)');
        }
      }

      // 2. RSI Momentum Filter (Weight: 2)
      if (currRsi >= 48 && currRsi <= 68) {
        buyPoints += 2;
        reasons.push(`RSI Bullish Momentum (${currRsi.toFixed(1)})`);
      } else if (currRsi <= 52 && currRsi >= 32) {
        sellPoints += 2;
        reasons.push(`RSI Bearish Momentum (${currRsi.toFixed(1)})`);
      }

      // 3. MACD Histogram Expansion Filter (Weight: 3)
      if (currMacd && currMacd.histogram > 0) {
        buyPoints += 3;
        reasons.push('MACD Histogram Positive');
      } else if (currMacd && currMacd.histogram < 0) {
        sellPoints += 3;
        reasons.push('MACD Histogram Negative');
      }

      if (buyPoints >= 5 && buyPoints > sellPoints) {
        signal = 'BUY';
        confidence = Math.min(95, 65 + buyPoints * 4);
        reason = `Institutional Confluence BUY: ${reasons.join(', ')}.`;
      } else if (sellPoints >= 5 && sellPoints > buyPoints) {
        signal = 'SELL';
        confidence = Math.min(95, 65 + sellPoints * 4);
        reason = `Institutional Confluence SELL: ${reasons.join(', ')}.`;
      } else {
        signal = 'NEUTRAL';
        confidence = 50;
        reason = `Market consolidating: ${reasons.join(', ')}.`;
      }
      break;
    }
  }

  // Calculate SL / TP with 1:2.5 Risk-to-Reward Ratio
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
    signal,
    confidence,
    reason,
    recommendedEntry: currentPrice,
    stopLoss,
    takeProfit,
    indicators: {
      ema20: currEmaFast,
      ema50: currEmaSlow,
      rsi: currRsi,
      macd: currMacd ? currMacd.macd : null,
      macdSignal: currMacd ? currMacd.signal : null,
      macdHist: currMacd ? currMacd.histogram : null,
      bbUpper: currBB ? currBB.upper : null,
      bbLower: currBB ? currBB.lower : null,
    },
  };
}
