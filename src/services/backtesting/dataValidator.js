/**
 * Data Validator & Normalizer Module (Phase 12 Core Audit Fixed)
 * Validates OHLCV historical candle arrays against NSE Trading Calendar & Session Boundaries:
 * - Checks OHLC numeric integrity
 * - Excludes Weekend (Saturday/Sunday) and NSE Holiday candles
 * - Excludes Pre-market (< 09:15 IST) and Post-market (> 15:30 IST) candles
 * - Removes duplicate timestamps
 * - Detects missing intervals strictly within intraday sessions (ignores normal overnight/weekend/holiday closures)
 * - Computes accurate trading days observed using single source of truth (tradingCalendar.js)
 */

import {
  isTradingDay,
  isWithinMarketHours,
  isSameNSESession,
  countTradingDaysObserved,
  getTimeframeSeconds,
  getISTStartOfDayTimestamp,
  getISTEndOfDayTimestamp,
  getISTDateString,
  getTimeframeMaxRetentionDays,
} from './tradingCalendar.js';

export function validateAndNormalizeCandles(rawCandles = [], options = {}) {
  const { expectedIntervalMinutes, timeframe } = options;

  let expectedSec = 60;
  if (timeframe) {
    expectedSec = getTimeframeSeconds(timeframe);
  } else if (expectedIntervalMinutes && Number.isFinite(expectedIntervalMinutes)) {
    expectedSec = expectedIntervalMinutes * 60;
  } else {
    expectedSec = 60;
  }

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
  const sortedRaw = [...rawCandles].sort((a, b) => {
    const timeA = a && typeof a.time === 'number' && Number.isFinite(a.time) ? a.time : 0;
    const timeB = b && typeof b.time === 'number' && Number.isFinite(b.time) ? b.time : 0;
    return timeA - timeB;
  });

  sortedRaw.forEach((c) => {
    // 1. Check strict timestamp and OHLC numeric validity
    if (
      !c ||
      typeof c !== 'object' ||
      typeof c.time !== 'number' ||
      !Number.isFinite(c.time) ||
      !Number.isInteger(c.time) ||
      c.time <= 0 ||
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

    // 2. Validate against NSE Trading Calendar & Session Boundaries
    // Rejects weekends (Saturday/Sunday) and official NSE holidays
    if (!isTradingDay(c.time)) {
      invalidCandlesCount++;
      return;
    }

    // For intraday timeframes (non-daily), strictly enforce regular NSE trading hours (09:15 - 15:30 IST)
    // Rejects pre-market (< 09:15 IST) and post-market (> 15:30 IST) candles
    const isDaily = String(timeframe).toLowerCase() === '1d';
    if (!isDaily && !isWithinMarketHours(c.time)) {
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

  // 3. Detect missing time intervals ONLY within the same intraday trading session
  for (let i = 1; i < normalizedCandles.length; i++) {
    const prevCandle = normalizedCandles[i - 1];
    const currCandle = normalizedCandles[i];

    // Only inspect gaps when both candles belong to the same NSE session day
    if (isSameNSESession(prevCandle.time, currCandle.time)) {
      const timeDiffSec = currCandle.time - prevCandle.time;
      if (timeDiffSec > expectedSec) {
        const skipped = Math.floor(timeDiffSec / expectedSec) - 1;
        if (skipped > 0) missingCandlesCount += skipped;
      }
    }
  }

  const tradingDaysCount = countTradingDaysObserved(normalizedCandles);

  return {
    isValid: normalizedCandles.length >= 25,
    candles: normalizedCandles,
    stats: {
      totalRaw,
      validCandles: normalizedCandles.length,
      duplicatesCount,
      invalidCandlesCount,
      missingCandlesCount,
      tradingDaysCount,
    },
  };
}

/**
 * Hard Validation Gate: Verifies that the returned historical candle dataset
 * actually overlaps the user's requested date range [fromDate, toDate].
 *
 * Rejection Contract:
 * If zero candles fall within [fromDate 00:00:00 IST, toDate 23:59:59.999 IST],
 * strictly rejects the backtest with a structured error contract detailing
 * the requestedRange, actualDataRange, error, and reason.
 */
export function validateHistoricalDataRangeOverlap(candles = [], options = {}) {
  const { fromDate, toDate, timeframe = '1m', symbol = 'RELIANCE' } = options;

  if (!candles || candles.length === 0) {
    return {
      isValid: false,
      success: false,
      error: `No candle data returned for ${symbol}.`,
      requestedRange: { fromDate: fromDate || null, toDate: toDate || null },
      actualDataRange: { fromDate: null, toDate: null },
      reason: 'The historical data source returned an empty dataset.',
    };
  }

  if (!fromDate || !toDate) {
    return { isValid: true, success: true };
  }

  const fromDateStartTs = getISTStartOfDayTimestamp(fromDate);
  const toDateEndTs = getISTEndOfDayTimestamp(toDate);

  const actualFirstTs = candles[0].time;
  const actualLastTs = candles[candles.length - 1].time;
  const actualFirstDate = getISTDateString(actualFirstTs);
  const actualLastDate = getISTDateString(actualLastTs);

  const inRangeCandles = candles.filter((c) => c.time >= fromDateStartTs && c.time <= toDateEndTs);

  if (inRangeCandles.length === 0) {
    const maxDays = getTimeframeMaxRetentionDays(timeframe);
    return {
      isValid: false,
      success: false,
      error: `Requested historical range (${fromDate} → ${toDate}) is not available for ${timeframe} data.`,
      requestedRange: {
        fromDate,
        toDate,
      },
      actualDataRange: {
        fromDate: actualFirstDate,
        toDate: actualLastDate,
      },
      reason: `The historical data source returned candles outside the requested range (${actualFirstDate} to ${actualLastDate}). Timeframe "${timeframe}" on historical data provider supports a maximum of ${maxDays} days of data.`,
      inRangeCount: 0,
      totalReturned: candles.length,
    };
  }

  return {
    isValid: true,
    success: true,
    inRangeCount: inRangeCandles.length,
    totalReturned: candles.length,
    actualDataRange: {
      fromDate: actualFirstDate,
      toDate: actualLastDate,
    },
  };
}
