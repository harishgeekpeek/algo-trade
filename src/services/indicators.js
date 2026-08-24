/**
 * Technical Analysis Indicators Library
 * Pure functions to compute quantitative technical indicators on candle data arrays.
 */

/**
 * Simple Moving Average (SMA)
 */
export function calculateSMA(candles, period = 20) {
  const result = [];
  for (let i = 0; i < candles.length; i++) {
    if (i < period - 1) {
      result.push(null);
      continue;
    }
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      sum += candles[j].close;
    }
    result.push({
      time: candles[i].time,
      value: Number((sum / period).toFixed(2)),
    });
  }
  return result;
}

/**
 * Exponential Moving Average (EMA)
 */
export function calculateEMA(candles, period = 20) {
  const result = [];
  const multiplier = 2 / (period + 1);
  let previousEMA = null;

  for (let i = 0; i < candles.length; i++) {
    const close = candles[i].close;

    if (i < period - 1) {
      result.push(null);
      continue;
    }

    if (previousEMA === null) {
      // First EMA is SMA
      let sum = 0;
      for (let j = i - period + 1; j <= i; j++) {
        sum += candles[j].close;
      }
      previousEMA = sum / period;
    } else {
      previousEMA = (close - previousEMA) * multiplier + previousEMA;
    }

    result.push({
      time: candles[i].time,
      value: Number(previousEMA.toFixed(2)),
    });
  }
  return result;
}

/**
 * Relative Strength Index (RSI - 14 period default)
 */
export function calculateRSI(candles, period = 14) {
  const result = [];
  if (candles.length <= period) return result;

  let gains = 0;
  let losses = 0;

  // First gain/loss calculation
  for (let i = 1; i <= period; i++) {
    const change = candles[i].close - candles[i - 1].close;
    if (change >= 0) gains += change;
    else losses += Math.abs(change);
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  for (let i = 0; i < candles.length; i++) {
    if (i < period) {
      result.push(null);
      continue;
    }

    if (i > period) {
      const change = candles[i].close - candles[i - 1].close;
      const currentGain = change >= 0 ? change : 0;
      const currentLoss = change < 0 ? Math.abs(change) : 0;

      avgGain = (avgGain * (period - 1) + currentGain) / period;
      avgLoss = (avgLoss * (period - 1) + currentLoss) / period;
    }

    let rsi = 50;
    if (avgLoss === 0 && avgGain === 0) {
      rsi = 50;
    } else if (avgLoss === 0) {
      rsi = 100;
    } else {
      const rs = avgGain / avgLoss;
      rsi = 100 - (100 / (1 + rs));
    }

    result.push({
      time: candles[i].time,
      value: Number(rsi.toFixed(2)),
    });
  }

  return result;
}

/**
 * Moving Average Convergence Divergence (MACD)
 */
export function calculateMACD(candles, fastPeriod = 12, slowPeriod = 26, signalPeriod = 9) {
  const fastEMA = calculateEMA(candles, fastPeriod);
  const slowEMA = calculateEMA(candles, slowPeriod);
  
  const macdLine = [];
  for (let i = 0; i < candles.length; i++) {
    if (fastEMA[i] && slowEMA[i]) {
      macdLine.push({
        time: candles[i].time,
        close: fastEMA[i].value - slowEMA[i].value,
      });
    } else {
      macdLine.push(null);
    }
  }

  // Filter valid macdLine entries for signal calculation
  const validMacdCandles = macdLine
    .filter((m) => m !== null)
    .map((m) => ({ time: m.time, close: m.close }));

  const signalEMA = calculateEMA(validMacdCandles, signalPeriod);

  const result = [];
  let signalIdx = 0;

  for (let i = 0; i < candles.length; i++) {
    if (!macdLine[i]) {
      result.push(null);
      continue;
    }
    const macdVal = macdLine[i].close;
    let signalVal = null;

    if (signalIdx < signalEMA.length) {
      if (signalEMA[signalIdx] && signalEMA[signalIdx].value !== null && signalEMA[signalIdx].value !== undefined) {
        signalVal = signalEMA[signalIdx].value;
      }
      signalIdx++;
    }

    const histogram = signalVal !== null ? macdVal - signalVal : null;

    result.push({
      time: candles[i].time,
      macd: Number(macdVal.toFixed(2)),
      signal: signalVal !== null ? Number(signalVal.toFixed(2)) : null,
      histogram: histogram !== null ? Number(histogram.toFixed(2)) : null,
    });
  }

  return result;
}

/**
 * Bollinger Bands (20 period, 2 std dev)
 */
export function calculateBollingerBands(candles, period = 20, stdDevMult = 2) {
  const sma = calculateSMA(candles, period);
  const result = [];

  for (let i = 0; i < candles.length; i++) {
    if (!sma[i]) {
      result.push(null);
      continue;
    }

    const mean = sma[i].value;
    let varianceSum = 0;

    for (let j = i - period + 1; j <= i; j++) {
      varianceSum += Math.pow(candles[j].close - mean, 2);
    }

    const stdDev = Math.sqrt(varianceSum / period);

    result.push({
      time: candles[i].time,
      middle: Number(mean.toFixed(2)),
      upper: Number((mean + stdDev * stdDevMult).toFixed(2)),
      lower: Number((mean - stdDev * stdDevMult).toFixed(2)),
    });
  }

  return result;
}
