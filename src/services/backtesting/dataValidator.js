/**
 * Data Validator & Normalizer Module
 * Validates OHLCV historical candle arrays, sorts by timestamp, removes duplicates,
 * detects missing time intervals, and calculates data quality statistics.
 */

export function validateAndNormalizeCandles(rawCandles = [], options = {}) {
  const { expectedIntervalMinutes = 1 } = options;

  let totalRaw = rawCandles.length;
  let duplicatesCount = 0;
  let invalidCandlesCount = 0;

  if (!rawCandles || rawCandles.length === 0) {
    return {
      isValid: false,
      error: 'Candle dataset is empty.',
      candles: [],
      stats: {
        totalRaw: 0,
        validCandles: 0,
        duplicatesCount: 0,
        invalidCandlesCount: 0,
        missingCandlesCount: 0,
        tradingDaysCount: 0,
      },
    };
  }

  // Map and sanitize
  const cleanMap = new Map();
  const sortedRaw = [...rawCandles].sort((a, b) => a.time - b.time);

  sortedRaw.forEach((c) => {
    // Check OHLC integrity
    if (
      c.time === undefined ||
      c.open === undefined ||
      c.high === undefined ||
      c.low === undefined ||
      c.close === undefined ||
      !Number.isFinite(c.open) ||
      !Number.isFinite(c.high) ||
      !Number.isFinite(c.low) ||
      !Number.isFinite(c.close) ||
      c.open <= 0 ||
      c.high <= 0 ||
      c.low <= 0 ||
      c.close <= 0 ||
      c.low > c.high ||
      c.open > c.high ||
      c.close > c.high ||
      c.open < c.low ||
      c.close < c.low
    ) {
      invalidCandlesCount++;
      return;
    }

    if (cleanMap.has(c.time)) {
      duplicatesCount++;
    } else {
      cleanMap.set(c.time, {
        time: Number(c.time),
        open: Number(c.open),
        high: Number(c.high),
        low: Number(c.low),
        close: Number(c.close),
        volume: Number(c.volume || 0),
        timeStr: c.timeStr || new Date(c.time * 1000).toISOString(),
        symbol: c.symbol || 'RELIANCE',
      });
    }
  });

  const normalizedCandles = Array.from(cleanMap.values());
  let missingCandlesCount = 0;

  // Detect missing time gaps (excluding non-trading hours)
  for (let i = 1; i < normalizedCandles.length; i++) {
    const timeDiffSec = normalizedCandles[i].time - normalizedCandles[i - 1].time;
    const expectedSec = expectedIntervalMinutes * 60;

    // If gap is within a single trading session (less than 15 hours apart)
    if (timeDiffSec > expectedSec && timeDiffSec < 15 * 3600) {
      const skipped = Math.floor(timeDiffSec / expectedSec) - 1;
      if (skipped > 0) missingCandlesCount += skipped;
    }
  }

  // Count unique trading days
  const tradingDays = new Set(
    normalizedCandles.map((c) => new Date(c.time * 1000).toISOString().split('T')[0])
  );

  return {
    isValid: normalizedCandles.length >= 25,
    candles: normalizedCandles,
    stats: {
      totalRaw,
      validCandles: normalizedCandles.length,
      duplicatesCount,
      invalidCandlesCount,
      missingCandlesCount,
      tradingDaysCount: tradingDays.size,
    },
  };
}
