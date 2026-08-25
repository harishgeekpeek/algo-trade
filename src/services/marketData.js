/**
 * Real-Time Market Data Service & Candle Aggregation Layer (Phase 12 / Phase B Hardened)
 * Fetches real candlestick charts, live tickers, and live stock search suggestions from backend Yahoo Relay.
 * Includes a deterministic Candle Aggregating Engine that converts live 1s ticks into real OHLCV candles
 * with proper timeframe boundaries, cumulative volume delta tracking, duplicate tick filtering, and explicit completion states:
 * - LIVE_TICK
 * - CURRENT_INCOMPLETE_CANDLE
 * - COMPLETED_OHLCV_CANDLE
 */

const BACKEND_API = 'http://localhost:5050/api/market';

export const POPULAR_INDIAN_ASSETS = [
  { symbol: 'RELIANCE', name: 'Reliance Industries', category: 'NSE Stock' },
  { symbol: 'TCS', name: 'Tata Consultancy Services', category: 'NSE Stock' },
  { symbol: 'INFY', name: 'Infosys Ltd', category: 'NSE Stock' },
  { symbol: 'HDFCBANK', name: 'HDFC Bank', category: 'NSE Stock' },
  { symbol: 'TATAMOTORS', name: 'Tata Motors', category: 'NSE Stock' },
  { symbol: 'ZOMATO', name: 'Zomato Ltd', category: 'NSE Stock' },
  { symbol: 'SBIN', name: 'State Bank of India', category: 'NSE Stock' },
  { symbol: 'ITC', name: 'ITC Ltd', category: 'NSE Stock' },
  { symbol: 'WIPRO', name: 'Wipro Ltd', category: 'NSE Stock' },
  { symbol: 'TATAPOWER', name: 'Tata Power', category: 'NSE Stock' },
  { symbol: 'ADANIENT', name: 'Adani Enterprises', category: 'NSE Stock' },
  { symbol: 'ICICIBANK', name: 'ICICI Bank', category: 'NSE Stock' },
  { symbol: 'HAL', name: 'Hindustan Aeronautics', category: 'NSE Stock' },
  { symbol: 'NIFTY50', name: 'Nifty 50 Index', category: 'NSE Index' },
  { symbol: 'BANKNIFTY', name: 'Nifty Bank Index', category: 'NSE Index' },
  { symbol: 'BTCINR', name: 'Bitcoin (₹ INR)', category: 'Crypto INR' },
];

export const TIMEFRAMES = [
  { label: '1m', value: '1m' },
  { label: '5m', value: '5m' },
  { label: '15m', value: '15m' },
  { label: '1h', value: '1h' },
  { label: '1d', value: '1d' },
];

/**
 * Fetch Live Ticker Price Quote from Backend Yahoo Relay
 */
export async function fetchLiveTicker(symbol = 'RELIANCE') {
  try {
    const res = await fetch(`${BACKEND_API}/ticker?symbol=${encodeURIComponent(symbol)}`);
    if (res.ok) {
      const data = await res.json();
      if (data && data.price) {
        return {
          success: true,
          price: data.price,
          changePct: data.changePct,
          volume: data.volume || 0,
          time: data.time || Math.floor(Date.now() / 1000),
          isLive: true,
          dataSource: 'YAHOO_FINANCE_NSE',
          isDelayed: false,
        };
      }
    }
  } catch (err) {
    console.warn('Backend API error fetching ticker:', err.message);
  }

  return { success: false, price: 1300, changePct: 0, volume: 0, time: Math.floor(Date.now() / 1000), isLive: false, dataSource: 'FALLBACK', isDelayed: true };
}

/**
 * Live Stock Search API: Queries Yahoo Finance Live Search via Backend Server
 */
export async function searchStockLive(queryStr) {
  if (!queryStr || queryStr.trim().length < 1) return POPULAR_INDIAN_ASSETS;
  const clean = queryStr.trim();

  try {
    const response = await fetch(`${BACKEND_API}/search?q=${encodeURIComponent(clean)}`);
    if (response.ok) {
      const data = await response.json();
      if (data && data.results && data.results.length > 0) {
        return data.results.map((item) => ({
          symbol: item.symbol,
          fullSymbol: item.yahooSymbol,
          name: item.name,
          category: item.exchange || 'NSE',
        }));
      }
    }
  } catch (err) {
    console.error('Live search API error:', err.message);
  }

  return POPULAR_INDIAN_ASSETS.filter(
    (a) => a.symbol.includes(clean.toUpperCase()) || a.name.toUpperCase().includes(clean.toUpperCase())
  );
}

export const fetchSearchSuggestions = searchStockLive;

/**
 * Fetch 100% Real Historical Candles from Yahoo Finance API via Backend Relay
 */
export async function fetchHistoricalCandles(symbol = 'RELIANCE', timeframe = '1m', count = 200) {
  try {
    const response = await fetch(`${BACKEND_API}/chart?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}`);
    if (response.ok) {
      const data = await response.json();
      if (data && data.candles && data.candles.length > 0) {
        const sliced = data.candles.slice(-count);
        return {
          success: true,
          candles: sliced,
          metadata: data.metadata || {
            source: 'YAHOO_FINANCE_NSE',
            symbol: symbol.toUpperCase(),
            timeframe,
            startTime: sliced[0]?.time || null,
            endTime: sliced[sliced.length - 1]?.time || null,
            candleCount: sliced.length,
            adjustmentStatus: timeframe === '1d' ? 'ADJUSTED' : 'UNADJUSTED',
            timezone: 'Asia/Kolkata',
            isLongTermValidationSuitable: timeframe === '1d' && sliced.length >= 500,
          },
          isLive: true,
          dataSource: 'YAHOO_FINANCE_NSE_REAL',
          isDelayed: false,
        };
      }
    }
  } catch (err) {
    console.warn('Backend API chart fetch failed:', err.message);
  }

  return {
    success: false,
    candles: [],
    metadata: {
      source: 'NONE',
      symbol: symbol.toUpperCase(),
      timeframe,
      startTime: null,
      endTime: null,
      candleCount: 0,
      adjustmentStatus: 'UNKNOWN',
      timezone: 'Asia/Kolkata',
      isLongTermValidationSuitable: false,
    },
    isLive: false,
    dataSource: 'FALLBACK',
    isDelayed: true,
  };
}

/**
 * Detect potential price discontinuities / unadjusted corporate action split jumps in a candle series
 */
export function detectPriceDiscontinuities(candles = [], thresholdPct = 25.0) {
  if (!candles || candles.length < 2) {
    return { hasDiscontinuity: false, anomalies: [] };
  }

  const anomalies = [];
  for (let i = 1; i < candles.length; i++) {
    const prevClose = candles[i - 1].close;
    const currOpen = candles[i].open;
    if (prevClose > 0 && currOpen > 0) {
      const gapPct = Math.abs((currOpen - prevClose) / prevClose) * 100;
      if (gapPct >= thresholdPct) {
        anomalies.push({
          index: i,
          time: candles[i].time,
          prevClose,
          currOpen,
          gapPct: Number(gapPct.toFixed(2)),
          possibleCause: gapPct >= 40 ? 'SUSPECTED_STOCK_SPLIT_OR_BONUS' : 'LARGE_OVERNIGHT_GAP',
        });
      }
    }
  }

  return {
    hasDiscontinuity: anomalies.length > 0,
    anomaliesCount: anomalies.length,
    anomalies,
  };
}

/**
 * Calculate candle start timestamp boundary in seconds based on timeframe
 * Preserves exact NSE IST market session alignment (09:15 IST session anchor for 1h candles)
 */
export function getCandleBoundary(timestampSec, timeframe = '1m') {
  if (timeframe === '1m') return Math.floor(timestampSec / 60) * 60;
  if (timeframe === '5m') return Math.floor(timestampSec / 300) * 300;
  if (timeframe === '15m') return Math.floor(timestampSec / 900) * 900;
  if (timeframe === '30m') return Math.floor(timestampSec / 1800) * 1800;
  if (timeframe === '1h') {
    // NSE 1-hour session anchor: 09:15 IST (UTC+5:30 = 19,800s; anchored at :15 min = 900s)
    const istOffsetSec = 19800;
    const istSec = timestampSec + istOffsetSec;
    const boundaryIST = Math.floor((istSec - 900) / 3600) * 3600 + 900;
    return boundaryIST - istOffsetSec;
  }
  if (timeframe === '1d') {
    const istOffsetSec = 19800;
    const istSec = timestampSec + istOffsetSec;
    const boundaryIST = Math.floor(istSec / 86400) * 86400;
    return boundaryIST - istOffsetSec;
  }
  return Math.floor(timestampSec / 60) * 60;
}

/**
 * Deterministic Real-Time Candle Aggregator
 * Manages active candle state, cumulative volume deltas, duplicate tick filtering, and boundary crossings
 */
export class CandleAggregator {
  constructor(timeframe = '1m') {
    this.timeframe = timeframe;
    this.activeCandle = null;
    this.lastTickTime = null;
    this.lastTickPrice = null;
    this.lastCumulativeVolume = null;
    this.completedCandles = [];
  }

  /**
   * Ingest a single tick and update candle state
   * @param {Object} tick { price, time, volume }
   * @returns {Object} { activeCandle, isCompleted, completedCandle, isDuplicate, isOutOfOrder }
   */
  processTick(tick) {
    if (!tick || typeof tick.price !== 'number' || isNaN(tick.price) || tick.price <= 0) {
      return { activeCandle: this.activeCandle, isCompleted: false, completedCandle: null, isInvalid: true };
    }

    const tickTime = tick.time || Math.floor(Date.now() / 1000);
    const tickPrice = tick.price;
    const candleBoundary = getCandleBoundary(tickTime, this.timeframe);

    // 1. Duplicate Tick Detection (Exact same timestamp & price)
    const isDuplicate = this.lastTickTime === tickTime && this.lastTickPrice === tickPrice;
    if (isDuplicate) {
      return {
        activeCandle: this.activeCandle,
        isCompleted: false,
        completedCandle: null,
        isDuplicate: true,
      };
    }

    // 2. Out-of-Order Tick Handling (Tick timestamp is older than current active candle boundary)
    if (this.activeCandle && candleBoundary < this.activeCandle.time) {
      return {
        activeCandle: this.activeCandle,
        isCompleted: false,
        completedCandle: null,
        isOutOfOrder: true,
      };
    }

    // 3. Volume Delta Calculation (Handles cumulative day volume from Yahoo quotes)
    let tickDeltaVolume = 0;
    if (typeof tick.volume === 'number' && tick.volume > 0) {
      if (this.lastCumulativeVolume !== null && tick.volume >= this.lastCumulativeVolume) {
        tickDeltaVolume = tick.volume - this.lastCumulativeVolume;
      } else if (this.lastCumulativeVolume === null) {
        // Initial tick baseline volume
        tickDeltaVolume = 1;
      }
      this.lastCumulativeVolume = tick.volume;
    } else {
      tickDeltaVolume = 1;
    }

    this.lastTickTime = tickTime;
    this.lastTickPrice = tickPrice;

    let isCompleted = false;
    let completedCandle = null;

    if (!this.activeCandle) {
      // Initialize first active candle
      this.activeCandle = {
        time: candleBoundary,
        open: tickPrice,
        high: tickPrice,
        low: tickPrice,
        close: tickPrice,
        volume: tickDeltaVolume,
        ticksCount: 1,
        isCompleted: false,
        dataType: 'CURRENT_INCOMPLETE_CANDLE',
      };
    } else if (candleBoundary > this.activeCandle.time) {
      // Boundary crossed! Previous candle is COMPLETE
      completedCandle = {
        ...this.activeCandle,
        isCompleted: true,
        dataType: 'COMPLETED_OHLCV_CANDLE',
      };
      this.completedCandles.push(completedCandle);
      isCompleted = true;

      // Start new active candle for the new boundary
      this.activeCandle = {
        time: candleBoundary,
        open: tickPrice,
        high: tickPrice,
        low: tickPrice,
        close: tickPrice,
        volume: tickDeltaVolume,
        ticksCount: 1,
        isCompleted: false,
        dataType: 'CURRENT_INCOMPLETE_CANDLE',
      };
    } else {
      // Update active candle with new tick
      this.activeCandle.high = Math.max(this.activeCandle.high, tickPrice);
      this.activeCandle.low = Math.min(this.activeCandle.low, tickPrice);
      this.activeCandle.close = tickPrice;
      this.activeCandle.volume += tickDeltaVolume;
      this.activeCandle.ticksCount += 1;
    }

    return {
      activeCandle: this.activeCandle,
      isCompleted,
      completedCandle,
      isDuplicate: false,
      isOutOfOrder: false,
    };
  }
}

/**
 * Real-Time Candle Aggregator Subscription
 * Accumulates 1-second ticks into true OHLCV candles with real volume tracking and boundary checks.
 */
export function subscribeLiveKline(symbol, timeframe, callback) {
  let isSubscribed = true;
  const aggregator = new CandleAggregator(timeframe);

  const intervalId = setInterval(async () => {
    if (!isSubscribed) return;

    try {
      const tick = await fetchLiveTicker(symbol);
      if (tick.success) {
        const nowSec = tick.time || Math.floor(Date.now() / 1000);
        const aggRes = aggregator.processTick({
          price: tick.price,
          time: nowSec,
          volume: tick.volume,
        });

        if (aggRes.isDuplicate || aggRes.isOutOfOrder || aggRes.isInvalid) {
          return;
        }

        // Notify subscriber with live tick, active incomplete candle, and optional completed candle
        callback(aggRes.activeCandle, tick.isLive, {
          liveTick: {
            price: tick.price,
            time: nowSec,
            isLive: tick.isLive,
            dataSource: tick.dataSource,
            isDelayed: tick.isDelayed,
            dataType: 'LIVE_TICK',
          },
          isCompleted: aggRes.isCompleted,
          completedCandle: aggRes.completedCandle,
        });
      }
    } catch (e) {
      console.warn('Live kline polling error:', e.message);
    }
  }, 1000);

  return () => {
    isSubscribed = false;
    clearInterval(intervalId);
  };
}
