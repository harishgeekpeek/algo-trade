/**
 * Indian Stock Exchange Trading Calendar & IST Timezone Engine (Phase 12 Core Audit Fixed)
 * Handles Asia/Kolkata timezone context (UTC +5:30), market hours (09:15 - 15:30 IST),
 * weekend exclusions (Saturdays & Sundays), and official NSE market holiday validation.
 */

export const INDIAN_MARKET_HOLIDAYS_2026 = new Set([
  '2026-01-26', // Republic Day
  '2026-03-06', // Mahashivratri
  '2026-03-25', // Holi
  '2026-04-03', // Good Friday
  '2026-04-14', // Dr. Ambedkar Jayanti
  '2026-05-01', // Maharashtra Day
  '2026-08-15', // Independence Day
  '2026-10-02', // Gandhi Jayanti
  '2026-10-20', // Dussehra
  '2026-11-08', // Diwali-Laxmi Pujan
  '2026-11-09', // Diwali-Balipratipada
  '2026-11-24', // Guru Nanak Jayanti
  '2026-12-25', // Christmas
]);

/**
 * Converts timestamp (seconds or ms) or Date to IST Date object (Asia/Kolkata +5:30)
 */
export function getISTDate(timestampOrDate) {
  if (!timestampOrDate) return null;
  const dateObj = typeof timestampOrDate === 'number'
    ? new Date(timestampOrDate < 10000000000 ? timestampOrDate * 1000 : timestampOrDate)
    : new Date(timestampOrDate);
  if (isNaN(dateObj.getTime())) return null;

  // Convert to IST offset (+5.5 hours from UTC)
  const utcMs = dateObj.getTime() + (dateObj.getTimezoneOffset() * 60000);
  const istMs = utcMs + (5.5 * 3600000);
  return new Date(istMs);
}

/**
 * Get date string formatted strictly as YYYY-MM-DD in Asia/Kolkata timezone (IST)
 */
export function getISTDateString(timestampOrDate) {
  if (!timestampOrDate) return null;
  const d = typeof timestampOrDate === 'number'
    ? new Date(timestampOrDate < 10000000000 ? timestampOrDate * 1000 : timestampOrDate)
    : new Date(timestampOrDate);
  if (isNaN(d.getTime())) return null;

  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

/**
 * Checks if a given timestamp or date is a valid Indian Market Trading Day (Excludes Weekends & Holidays)
 */
export function isTradingDay(timestampOrDate) {
  const istDate = getISTDate(timestampOrDate);
  const dayOfWeek = istDate.getDay(); // 0 = Sunday, 6 = Saturday

  if (dayOfWeek === 0 || dayOfWeek === 6) {
    return false; // Weekend
  }

  const dateStr = getISTDateString(timestampOrDate);
  if (INDIAN_MARKET_HOLIDAYS_2026.has(dateStr)) {
    return false; // NSE Holiday
  }

  return true;
}

/**
 * Checks if time is within NSE Regular Trading Hours (09:15 IST - 15:30 IST)
 */
export function isWithinMarketHours(timestampOrDate) {
  if (!isTradingDay(timestampOrDate)) return false;

  const istDate = getISTDate(timestampOrDate);
  const hours = istDate.getHours();
  const minutes = istDate.getMinutes();
  const timeNum = hours * 100 + minutes;

  return timeNum >= 915 && timeNum <= 1530;
}

/**
 * Calculate actual unique trading days observed in a dataset excluding weekends/holidays
 */
export function countTradingDaysObserved(candles = []) {
  const uniqueTradingDays = new Set();
  candles.forEach((c) => {
    if (isTradingDay(c.time)) {
      uniqueTradingDays.add(getISTDateString(c.time));
    }
  });
  return uniqueTradingDays.size;
}
