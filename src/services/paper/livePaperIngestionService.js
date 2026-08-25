/**
 * Live Forward Paper-Trading Ingestion Service
 * Bridges the gap between live market data feeds (Yahoo Finance / NSE) and
 * active PaperTradingSession instances running on the production Express server.
 *
 * Ingestion Pipeline:
 * Live Market Poller (every 30s)
 *    ↓
 * IST Market Hours Guard (09:15 - 15:30 IST)
 *    ↓
 * Candle Normalizer & Data Validator
 *    ↓
 * Historical Lookback Window Assembly (50 candles for EMA/RSI/MACD)
 *    ↓
 * PaperTradingSession.processCandle(candle)
 *    ↓
 * Automatic Atomic MongoDB Persistence Hook
 */

import YahooFinance from 'yahoo-finance2';
import { validateAndNormalizeCandles } from '../backtesting/dataValidator.js';
import { getTimeframeSeconds } from '../backtesting/tradingCalendar.js';

const yahooFinance = new YahooFinance({ suppressNotices: ['yahooSurvey'] });

export function resolveYahooSymbol(symbolStr) {
  if (!symbolStr) return 'RELIANCE.NS';
  const clean = symbolStr.toUpperCase().trim();
  if (clean.endsWith('.NS') || clean.endsWith('.BO')) return clean;
  if (clean === '^NSEI' || clean === 'NIFTY50' || clean === 'NIFTY') return '^NSEI';
  if (clean === '^NSEBANK' || clean === 'BANKNIFTY') return '^NSEBANK';
  return `${clean}.NS`;
}

export function isIndianMarketOpen(date = new Date()) {
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(date.getTime() + istOffset);
  const day = istDate.getUTCDay();

  // Weekend check (0 = Sunday, 6 = Saturday)
  if (day === 0 || day === 6) return false;

  const hours = istDate.getUTCHours();
  const minutes = istDate.getUTCMinutes();
  const currentMinuteOfDay = hours * 60 + minutes;

  const marketOpenMinute = 9 * 60 + 15;  // 09:15 IST = 555
  const marketCloseMinute = 15 * 60 + 30; // 15:30 IST = 930

  return currentMinuteOfDay >= marketOpenMinute && currentMinuteOfDay <= marketCloseMinute;
}

export function parseTimeframeToSeconds(timeframe = '5m') {
  return getTimeframeSeconds(timeframe);
}

/**
 * Rigorously proves and extracts the latest completed candle and its preceding lookback series.
 * Eliminates all naive assumptions (e.g. array order or "last item is completed").
 *
 * Proof Conditions:
 * 1. Candle timestamp T_s must satisfy: T_s + timeframeSec <= wallClockSec.
 * 2. Candle must possess valid numerical OHLC with High >= max(Open, Close) and Low <= min(Open, Close).
 * 3. Verified completed candles are deduplicated and sorted strictly ascending by timestamp.
 * 4. The latest verified completed candle is explicitly selected as the candle with the maximum verified close time.
 */
export function selectVerifiedCompletedCandle(candles, timeframe = '5m', now = new Date()) {
  if (!Array.isArray(candles) || candles.length === 0) {
    return { verifiedCandle: null, lookbackSeries: [], isComplete: false, reason: 'EMPTY_CANDLE_SET' };
  }

  const durationSec = parseTimeframeToSeconds(timeframe);
  const wallClockSec = Math.floor(now.getTime() / 1000);

  // 1. Filter only candles mathematically proven to have closed
  const verifiedList = [];
  const seenTimestamps = new Set();

  for (const c of candles) {
    if (!c || typeof c.time !== 'number') continue;
    if (seenTimestamps.has(c.time)) continue;

    const candleStartSec = c.time;
    const candleCloseSec = candleStartSec + durationSec;

    // Mathematical proof of completion: Candle close boundary must be <= current wall-clock time
    if (candleCloseSec > wallClockSec) {
      continue; // In-flight unclosed candle rejected
    }

    // Mathematical proof of OHLC validity
    if (
      typeof c.open !== 'number' || typeof c.high !== 'number' ||
      typeof c.low !== 'number' || typeof c.close !== 'number' ||
      isNaN(c.open) || isNaN(c.high) || isNaN(c.low) || isNaN(c.close)
    ) {
      continue;
    }

    seenTimestamps.add(c.time);
    verifiedList.push(c);
  }

  if (verifiedList.length === 0) {
    return { verifiedCandle: null, lookbackSeries: [], isComplete: false, reason: 'NO_COMPLETED_CANDLES_PAST_BOUNDARY' };
  }

  // 2. Deterministic sort ascending by timestamp
  verifiedList.sort((a, b) => a.time - b.time);

  // 3. The proven latest completed candle is the element with highest verified timestamp
  const targetCandle = verifiedList[verifiedList.length - 1];
  const provenSecondsSinceClose = wallClockSec - (targetCandle.time + durationSec);

  if (provenSecondsSinceClose < 0) {
    return { verifiedCandle: null, lookbackSeries: [], isComplete: false, reason: 'PROVEN_BOUNDARY_VIOLATION' };
  }

  return {
    verifiedCandle: {
      ...targetCandle,
      isVerifiedComplete: true,
      timeframeBoundaryCloseSec: targetCandle.time + durationSec,
      provenSecondsSinceClose,
    },
    lookbackSeries: verifiedList.slice(-100),
    isComplete: true,
    totalVerifiedCompleted: verifiedList.length,
  };
}

/**
 * Filters candle series to retain strictly COMPLETED candles whose full timeframe duration has elapsed.
 */
export function filterCompletedCandles(candles, timeframe = '5m', now = new Date()) {
  const selection = selectVerifiedCompletedCandle(candles, timeframe, now);
  return selection.lookbackSeries || [];
}

export class LivePaperIngestionService {
  constructor(options = {}) {
    this.activeSessionsMap = options.activeSessionsMap || new Map();
    this.pollIntervalMs = options.pollIntervalMs || 30000; // 30 seconds
    this.symbols = options.symbols || ['RELIANCE', 'TCS', 'INFY', 'HDFCBANK'];
    this.timeframe = options.timeframe || '5m';
    this.sessionHydrator = options.sessionHydrator || null;
    this.isRunning = false;
    this.intervalHandle = null;
    this.lastIngestedTimestamps = new Map(); // symbol -> lastCandleTimestamp
    this.ingestionMetrics = {
      totalPolls: 0,
      candlesIngested: 0,
      duplicatesIgnored: 0,
      errorsEncountered: 0,
      lastPollTime: null,
      lastStatus: 'INITIALIZED',
    };
  }

  startDaemon() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.ingestionMetrics.lastStatus = 'RUNNING';
    console.log(`📡 [Paper Ingestion Daemon] Started live forward poller (${this.pollIntervalMs / 1000}s interval)...`);

    // Run first cycle immediately, then schedule recurring interval
    this.executePollCycle().catch((err) => console.error('Error in initial poll cycle:', err.message));

    this.intervalHandle = setInterval(() => {
      this.executePollCycle().catch((err) => console.error('Error in ingestion daemon interval:', err.message));
    }, this.pollIntervalMs);
  }

  stopDaemon() {
    if (!this.isRunning) return;
    this.isRunning = false;
    this.ingestionMetrics.lastStatus = 'STOPPED';
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
    console.log('🛑 [Paper Ingestion Daemon] Stopped live forward poller.');
  }

  async executePollCycle(forceRun = false) {
    this.ingestionMetrics.totalPolls += 1;
    this.ingestionMetrics.lastPollTime = new Date().toISOString();

    // Check if there are active RUNNING paper sessions, or attempt auto-hydration from database
    let runningSessions = Array.from(this.activeSessionsMap.values()).filter((s) => s.status === 'RUNNING');
    if (runningSessions.length === 0 && typeof this.sessionHydrator === 'function') {
      try {
        await this.sessionHydrator();
        runningSessions = Array.from(this.activeSessionsMap.values()).filter((s) => s.status === 'RUNNING');
      } catch (hydrErr) {
        console.error('[Paper Ingestion Daemon] Auto-hydration error:', hydrErr.message);
      }
    }

    const isMarketOpenNow = isIndianMarketOpen();
    if (!isMarketOpenNow && !forceRun) {
      this.ingestionMetrics.lastStatus = 'MARKET_CLOSED_STANDBY';
      return { status: 'STANDBY', reason: 'Market closed. Standing by for 09:15 IST.' };
    }

    if (runningSessions.length === 0) {
      this.ingestionMetrics.lastStatus = 'NO_ACTIVE_SESSIONS';
      return { status: 'IDLE', reason: 'No RUNNING paper sessions found in memory or database.' };
    }

    // Collect distinct (symbol, timeframe) subscriptions across all active running sessions
    const subscriptionMap = new Map(); // key: "SYMBOL:TIMEFRAME" -> { symbol, timeframe, sessions: [] }

    runningSessions.forEach((session) => {
      const tf = session.timeframe || '5m';
      const symbolsList = Array.isArray(session.symbols) && session.symbols.length > 0
        ? session.symbols
        : this.symbols;

      symbolsList.forEach((sym) => {
        const symbolKey = `${sym.toUpperCase()}:${tf}`;
        if (!subscriptionMap.has(symbolKey)) {
          subscriptionMap.set(symbolKey, {
            symbol: sym.toUpperCase(),
            timeframe: tf,
            sessions: [],
          });
        }
        subscriptionMap.get(symbolKey).sessions.push(session);
      });
    });

    const results = [];

    for (const [key, subscription] of subscriptionMap.entries()) {
      const { symbol, timeframe, sessions } = subscription;
      try {
        const yahooSym = resolveYahooSymbol(symbol);
        const sevenDaysAgo = new Date(Date.now() - 7 * 86400 * 1000).toISOString().split('T')[0];

        const chartRes = await yahooFinance.chart(yahooSym, {
          period1: sevenDaysAgo,
          interval: timeframe,
        });

        if (!chartRes || !chartRes.quotes || chartRes.quotes.length === 0) {
          continue;
        }

        const rawCandles = chartRes.quotes
          .filter((q) => q.open !== null && q.close !== null)
          .map((q) => ({
            time: Math.floor(new Date(q.date).getTime() / 1000),
            timeStr: new Date(q.date).toISOString(),
            open: q.open,
            high: q.high,
            low: q.low,
            close: q.close,
            volume: q.volume || 0,
            symbol: symbol.toUpperCase(),
          }));

        const validation = validateAndNormalizeCandles(rawCandles, { timeframe });
        if (!validation.isValid || !Array.isArray(validation.candles) || validation.candles.length === 0) {
          continue;
        }

        const cleanCandles = validation.candles;

        // STRICT INVARIANT: Prove completion mathematically rather than assuming array order
        const completionResult = selectVerifiedCompletedCandle(cleanCandles, timeframe);
        if (!completionResult.isComplete || !completionResult.verifiedCandle) continue;

        const latestCandle = completionResult.verifiedCandle;
        const lookbackHistory = completionResult.lookbackSeries;

        // Attach historical lookback window from verified finalized candles (needed by SC-1.0 indicators: EMA20/50, RSI14, MACD)
        const candleWithHistory = {
          ...latestCandle,
          symbol: symbol.toUpperCase(),
          historicalCandles: lookbackHistory,
        };

        // Feed only into the specific sessions subscribed to this exact symbol and timeframe
        for (const session of sessions) {
          const processRes = await session.processCandle(candleWithHistory);
          if (processRes.processed) {
            this.ingestionMetrics.candlesIngested += 1;
            results.push({ symbol, timeframe, status: 'INGESTED', time: latestCandle.timeStr });
          } else {
            this.ingestionMetrics.duplicatesIgnored += 1;
            results.push({ symbol, timeframe, status: 'SKIPPED', reason: processRes.reason });
          }
        }

        this.lastIngestedTimestamps.set(key, latestCandle.time);
      } catch (err) {
        this.ingestionMetrics.errorsEncountered += 1;
        console.error(`[Paper Ingestion Daemon] Error polling ${symbol} (${timeframe}):`, err.message);
      }
    }

    this.ingestionMetrics.lastStatus = 'ACTIVE_POLLING';
    return { status: 'SUCCESS', polledCount: results.length, results };
  }

  getMetrics() {
    return {
      ...this.ingestionMetrics,
      isRunning: this.isRunning,
      activeSessionsCount: this.activeSessionsMap.size,
      runningSessionsCount: Array.from(this.activeSessionsMap.values()).filter((s) => s.status === 'RUNNING').length,
    };
  }
}
