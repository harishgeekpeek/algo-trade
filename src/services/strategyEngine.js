/**
 * Algorithmic Strategy Engine
 * Evaluates market candle data against active quantitative trading strategies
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
    name: 'Smart Confluence (Multi-Indicator)',
    description: 'Combines EMA Trend + RSI Momentum + MACD Crossover for high-probability signals.',
    type: 'Hybrid',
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

  // Compute indicators
  const emaFast = calculateEMA(candles, params.emaFastPeriod || 20);
  const emaSlow = calculateEMA(candles, params.emaSlowPeriod || 50);
  const rsi = calculateRSI(candles, params.rsiPeriod || 14);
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
  let confidence = 50;
  let reason = 'Market consolidation / No strong signal.';
  let slPct = params.stopLossPct || 1.5;
  let tpPct = params.takeProfitPct || 3.0;

  switch (strategyId) {
    case 'EMA_CROSSOVER': {
      if (currEmaFast && prevEmaFast && currEmaSlow && prevEmaSlow) {
        const isGoldenCross = prevEmaFast <= prevEmaSlow && currEmaFast > currEmaSlow;
        const isDeathCross = prevEmaFast >= prevEmaSlow && currEmaFast < currEmaSlow;

        if (isGoldenCross) {
          signal = 'BUY';
          confidence = 82;
          reason = `Golden Cross detected! EMA 20 ($${currEmaFast}) crossed above EMA 50 ($${currEmaSlow}).`;
        } else if (isDeathCross) {
          signal = 'SELL';
          confidence = 82;
          reason = `Death Cross detected! EMA 20 ($${currEmaFast}) crossed below EMA 50 ($${currEmaSlow}).`;
        } else if (currEmaFast > currEmaSlow) {
          confidence = 62;
          reason = `Bullish trend active (EMA 20 > EMA 50).`;
        } else {
          confidence = 40;
          reason = `Bearish trend active (EMA 20 < EMA 50).`;
        }
      }
      break;
    }

    case 'RSI_REVERSAL': {
      if (currRsi < 30) {
        signal = 'BUY';
        confidence = Math.min(95, Math.round(80 + (30 - currRsi) * 1.5));
        reason = `Oversold Alert! RSI at ${currRsi} (< 30). High probability bullish reversal expected.`;
      } else if (currRsi > 70) {
        signal = 'SELL';
        confidence = Math.min(95, Math.round(80 + (currRsi - 70) * 1.5));
        reason = `Overbought Alert! RSI at ${currRsi} (> 70). High probability bearish pullback expected.`;
      } else if (prevRsi <= 30 && currRsi > 30) {
        signal = 'BUY';
        confidence = 85;
        reason = `RSI crossed up from oversold region (${currRsi}). Reversal confirmed!`;
      } else {
        confidence = 50;
        reason = `RSI neutral at ${currRsi}.`;
      }
      break;
    }

    case 'MACD_MOMENTUM': {
      if (currMacd && prevMacd && currMacd.macd !== null && currMacd.signal !== null) {
        const isBullishMacd = prevMacd.macd <= prevMacd.signal && currMacd.macd > currMacd.signal;
        const isBearishMacd = prevMacd.macd >= prevMacd.signal && currMacd.macd < currMacd.signal;

        if (isBullishMacd) {
          signal = 'BUY';
          confidence = 84;
          reason = `Bullish MACD Crossover! MACD line crossed above Signal line.`;
        } else if (isBearishMacd) {
          signal = 'SELL';
          confidence = 84;
          reason = `Bearish MACD Crossover! MACD line crossed below Signal line.`;
        } else {
          reason = `MACD Histogram at ${currMacd.histogram}.`;
        }
      }
      break;
    }

    case 'BOLLINGER_BREAKOUT': {
      if (currBB) {
        if (currentPrice <= currBB.lower) {
          signal = 'BUY';
          confidence = 80;
          reason = `Price touched Lower Bollinger Band ($${currBB.lower}). Mean-reversion buy signal.`;
        } else if (currentPrice >= currBB.upper) {
          signal = 'SELL';
          confidence = 80;
          reason = `Price touched Upper Bollinger Band ($${currBB.upper}). Mean-reversion sell signal.`;
        }
      }
      break;
    }

    case 'MULTI_CONFLUENCE':
    default: {
      let buyPoints = 0;
      let sellPoints = 0;
      const reasons = [];

      // Check EMA
      if (currEmaFast && currEmaSlow) {
        if (currEmaFast > currEmaSlow) {
          buyPoints += 2;
          reasons.push('Uptrend (EMA20 > EMA50)');
        } else {
          sellPoints += 2;
          reasons.push('Downtrend (EMA20 < EMA50)');
        }
      }

      // Check RSI
      if (currRsi < 35) {
        buyPoints += 3;
        reasons.push(`RSI Oversold (${currRsi})`);
      } else if (currRsi > 65) {
        sellPoints += 3;
        reasons.push(`RSI Overbought (${currRsi})`);
      }

      // Check MACD
      if (currMacd && currMacd.histogram > 0) {
        buyPoints += 2;
        reasons.push('MACD Histogram positive');
      } else if (currMacd && currMacd.histogram < 0) {
        sellPoints += 2;
        reasons.push('MACD Histogram negative');
      }

      if (buyPoints >= 4 && buyPoints > sellPoints) {
        signal = 'BUY';
        confidence = Math.min(95, 60 + buyPoints * 5);
        reason = `Strong Confluence BUY: ${reasons.join(', ')}.`;
      } else if (sellPoints >= 4 && sellPoints > buyPoints) {
        signal = 'SELL';
        confidence = Math.min(95, 60 + sellPoints * 5);
        reason = `Strong Confluence SELL: ${reasons.join(', ')}.`;
      } else {
        signal = 'NEUTRAL';
        confidence = 50;
        reason = `Mixed market signals: ${reasons.join(', ')}.`;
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
    signal,
    confidence,
    reason,
    recommendedEntry: currentPrice,
    stopLoss,
    takeProfit,
    indicators: {
      emaFast: currEmaFast,
      emaSlow: currEmaSlow,
      rsi: currRsi,
      macd: currMacd ? currMacd.macd : null,
      macdSignal: currMacd ? currMacd.signal : null,
      bbUpper: currBB ? currBB.upper : null,
      bbLower: currBB ? currBB.lower : null,
    },
  };
}
