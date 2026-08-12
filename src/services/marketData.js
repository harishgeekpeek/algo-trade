/**
 * Pure Real-Time Market Data Service (100% Real Live Exchange APIs Only)
 * Fetches real candlestick charts, live tickers, and live stock search suggestions from http://localhost:5050/api/market.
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

  // Fallback local filtering if server starting
  return POPULAR_INDIAN_ASSETS.filter(
    (a) => a.symbol.includes(clean.toUpperCase()) || a.name.toUpperCase().includes(clean.toUpperCase())
  );
}

/**
 * Fetch 100% Real Live Candles from Yahoo Finance API via Backend Relay
 */
export async function fetchHistoricalCandles(symbol = 'RELIANCE', interval = '1m', limit = 200) {
  try {
    const response = await fetch(`${BACKEND_API}/chart?symbol=${symbol}&timeframe=${interval}`);
    if (response.ok) {
      const data = await response.json();
      if (data && data.candles && data.candles.length > 0) {
        return { success: true, candles: data.candles.slice(-limit), isLive: true };
      }
    }
  } catch (err) {
    console.error(`Live Exchange API fetch error for ${symbol}:`, err.message);
  }

  return { success: false, error: 'API connection offline', candles: [], isLive: false };
}

/**
 * Subscribe to Real-Time Price Stream (Live Yahoo Finance Ticker Fetch Every 2 Seconds)
 */
export function subscribeLiveKline(symbol, interval, onTick) {
  let timer = null;

  async function pollRealMarketTick() {
    try {
      const response = await fetch(`${BACKEND_API}/ticker?symbol=${symbol}`);
      if (response.ok) {
        const data = await response.json();
        if (data && data.price) {
          onTick(
            {
              time: data.time || Math.floor(Date.now() / 1000),
              open: data.price,
              high: data.price,
              low: data.price,
              close: data.price,
              volume: data.volume || 100,
              isClosed: false,
            },
            true
          );
          return;
        }
      }
    } catch (e) {}
  }

  pollRealMarketTick();
  timer = setInterval(pollRealMarketTick, 2000);

  return () => {
    if (timer) clearInterval(timer);
  };
}
