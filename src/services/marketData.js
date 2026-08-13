/**
 * Indian Stock Market Data Service (NSE / BSE / INR)
 * Market Hours Calculator & Real Exchange Status Streamer
 */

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

const BACKEND_API = 'http://localhost:5050/api/market';

/**
 * Determine if Indian Stock Market (NSE/BSE) is currently OPEN or CLOSED in IST (UTC+5:30)
 */
export function getMarketStatus(symbol = 'RELIANCE') {
  if (symbol.toUpperCase() === 'BTCINR' || symbol.toUpperCase() === 'BTC') {
    return { isOpen: true, statusText: '24/7 CRYPTO LIVE', badgeClass: 'badge-green' };
  }

  // Get current time in Indian Standard Time (IST)
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const istTime = new Date(utcMs + 5.5 * 3600000); // UTC + 5:30

  const day = istTime.getDay(); // 0 = Sunday, 6 = Saturday
  const hours = istTime.getHours();
  const minutes = istTime.getMinutes();
  const totalMinutes = hours * 60 + minutes;

  const marketOpenMinutes = 9 * 60 + 15; // 9:15 AM (555 mins)
  const marketCloseMinutes = 15 * 60 + 30; // 3:30 PM (930 mins)

  const isWeekday = day >= 1 && day <= 5;
  const isWithinHours = totalMinutes >= marketOpenMinutes && totalMinutes <= marketCloseMinutes;

  if (isWeekday && isWithinHours) {
    return { isOpen: true, statusText: 'NSE MARKET OPEN 🟢', badgeClass: 'badge-green' };
  }

  const statusMsg = !isWeekday 
    ? 'NSE CLOSED (Weekend)' 
    : totalMinutes < marketOpenMinutes 
      ? 'NSE CLOSED (Opens 9:15 AM)' 
      : 'NSE CLOSED (Closed 3:30 PM)';

  return { isOpen: false, statusText: `${statusMsg} 🔴`, badgeClass: 'badge-red' };
}

/**
 * Live Stock Search API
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
  } catch (err) {}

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
  } catch (err) {}

  return { success: false, error: 'API connection offline', candles: [], isLive: false };
}

/**
 * Subscribe to Real-Time Price Stream
 * Respects real NSE Market Hours: Static closing price when closed, live ticks when open!
 */
export function subscribeLiveKline(symbol, interval, onTick) {
  let timer = null;

  async function pollRealMarketTick() {
    const status = getMarketStatus(symbol);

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
              isClosed: !status.isOpen,
            },
            true
          );
        }
      }
    } catch (e) {}
  }

  pollRealMarketTick();
  timer = setInterval(pollRealMarketTick, 3000);

  return () => {
    if (timer) clearInterval(timer);
  };
}
