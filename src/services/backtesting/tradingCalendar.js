/**
 * Indian Stock Exchange Trading Calendar & IST Timezone Engine (Hardened & Versioned)
 * Single Source of Truth for:
 * 1. Calendar Specification Version: NSE_CALENDAR_2026_V1
 * 2. Canonical Timeframe Mapping (1m=60, 5m=300, 15m=900, 30m=1800, 1h=3600, 1d=86400)
 * 3. Asia/Kolkata timezone context (UTC +5:30)
 * 4. Verified NSE Market Holiday dataset (with weekend exclusions & exchange segment metadata)
 * 5. Special Sessions & Diwali Muhurat Trading Support
 * 6. Regular Market Hours (09:15 - 15:30 IST), Intraday Window (09:15 - 15:15 IST), Entry Cutoff (< 15:00 IST)
 */

export const CALENDAR_VERSION = 'NSE_CALENDAR_2026_V1';

export function getCalendarVersion() {
  return CALENDAR_VERSION;
}

export const TIMEFRAME_SECONDS = Object.freeze({
  '1m': 60,
  '2m': 120,
  '5m': 300,
  '15m': 900,
  '30m': 1800,
  '1h': 3600,
  '1d': 86400,
});

/**
 * Maximum historical data retention supported by Yahoo Finance per timeframe
 */
export const TIMEFRAME_MAX_RETENTION_DAYS = Object.freeze({
  '1m': 7,
  '2m': 60,
  '5m': 60,
  '15m': 60,
  '30m': 60,
  '1h': 60,
  '1d': 3650, // 10 years
});

export function getTimeframeMaxRetentionDays(timeframe) {
  const tf = String(timeframe || '1m').toLowerCase().trim();
  return TIMEFRAME_MAX_RETENTION_DAYS[tf] ?? 60;
}

/**
 * Validates if the requested fromDate is within the supported historical retention window
 * for the requested timeframe from the data provider.
 */
export function checkTimeframeDateRetention(timeframe, fromDate, referenceDate = new Date()) {
  if (!fromDate || !isValidDateString(fromDate)) {
    return { isValid: false, error: 'Valid fromDate is required.' };
  }
  const maxDays = getTimeframeMaxRetentionDays(timeframe);
  const fromMs = new Date(`${fromDate}T00:00:00.000+05:30`).getTime();
  const refMs = referenceDate.getTime();
  const diffDays = Math.ceil((refMs - fromMs) / (1000 * 60 * 60 * 24));

  if (diffDays > maxDays) {
    let suggestion = '5m, 15m (up to 60 days) or 1d (multi-year)';
    if (maxDays === 60) suggestion = '1d (Daily timeframe for multi-year backtests)';
    return {
      isValid: false,
      diffDays,
      maxDays,
      error: `Timeframe "${timeframe}" on historical data provider supports a maximum of ${maxDays} days of history. Requested fromDate (${fromDate}) is ${diffDays} days ago. Please select ${suggestion}.`,
    };
  }

  return { isValid: true, diffDays, maxDays };
}

/**
 * Get canonical duration in seconds for a supported timeframe.
 * Throws explicit error on invalid or unsupported timeframe.
 */
export function timeframeToSeconds(timeframe) {
  if (!timeframe) {
    throw new Error('Timeframe parameter is required.');
  }
  const tf = String(timeframe).toLowerCase().trim();
  const seconds = TIMEFRAME_SECONDS[tf];
  if (seconds === undefined) {
    throw new Error(`Unsupported timeframe "${timeframe}". Supported timeframes: ${Object.keys(TIMEFRAME_SECONDS).join(', ')}`);
  }
  return seconds;
}

export const getTimeframeSeconds = timeframeToSeconds;

/**
 * Verified Official NSE Market Holidays (2025 - 2026) with Segment Details & Special Session Flags
 */
export const VERIFIED_NSE_HOLIDAYS_2026 = Object.freeze({
  '2026-01-26': { name: 'Republic Day', day: 'Monday', isWeekend: false, specialSession: false },
  '2026-03-06': { name: 'Mahashivratri', day: 'Friday', isWeekend: false, specialSession: false },
  '2026-03-25': { name: 'Holi', day: 'Wednesday', isWeekend: false, specialSession: false },
  '2026-04-03': { name: 'Good Friday', day: 'Friday', isWeekend: false, specialSession: false },
  '2026-04-14': { name: 'Dr. Baba Saheb Ambedkar Jayanti', day: 'Tuesday', isWeekend: false, specialSession: false },
  '2026-05-01': { name: 'Maharashtra Day', day: 'Friday', isWeekend: false, specialSession: false },
  '2026-08-15': { name: 'Independence Day', day: 'Saturday', isWeekend: true, specialSession: false },
  '2026-10-02': { name: 'Mahatma Gandhi Jayanti', day: 'Friday', isWeekend: false, specialSession: false },
  '2026-10-20': { name: 'Dussehra', day: 'Tuesday', isWeekend: false, specialSession: false },
  '2026-11-08': {
    name: 'Diwali-Laxmi Pujan (Muhurat Trading)',
    day: 'Sunday',
    isWeekend: true,
    specialSession: true,
    sessionType: 'MUHURAT',
    sessionHours: {
      openTimeNum: 1815,
      closeTimeNum: 1915,
      squareOffTimeNum: 1905,
      lastEntryTimeNum: 1900,
      openTimeStr: '18:15',
      closeTimeStr: '19:15',
      squareOffTimeStr: '19:05',
      lastEntryTimeStr: '19:00',
    },
  },
  '2026-11-09': { name: 'Diwali-Balipratipada', day: 'Monday', isWeekend: false, specialSession: false },
  '2026-11-24': { name: 'Guru Nanak Jayanti', day: 'Tuesday', isWeekend: false, specialSession: false },
  '2026-12-25': { name: 'Christmas', day: 'Friday', isWeekend: false, specialSession: false },
});

export const VERIFIED_NSE_HOLIDAYS_2025 = Object.freeze({
  '2025-02-26': { name: 'Mahashivratri', day: 'Wednesday', isWeekend: false, specialSession: false },
  '2025-03-14': { name: 'Holi', day: 'Friday', isWeekend: false, specialSession: false },
  '2025-03-31': { name: 'Id-Ul-Fitr', day: 'Monday', isWeekend: false, specialSession: false },
  '2025-04-10': { name: 'Mahavir Jayanti', day: 'Thursday', isWeekend: false, specialSession: false },
  '2025-04-14': { name: 'Dr. Baba Saheb Ambedkar Jayanti', day: 'Monday', isWeekend: false, specialSession: false },
  '2025-04-18': { name: 'Good Friday', day: 'Friday', isWeekend: false, specialSession: false },
  '2025-05-01': { name: 'Maharashtra Day', day: 'Thursday', isWeekend: false, specialSession: false },
  '2025-08-15': { name: 'Independence Day', day: 'Friday', isWeekend: false, specialSession: false },
  '2025-08-27': { name: 'Ganesh Chaturthi', day: 'Wednesday', isWeekend: false, specialSession: false },
  '2025-10-02': { name: 'Mahatma Gandhi Jayanti / Dussehra', day: 'Thursday', isWeekend: false, specialSession: false },
  '2025-10-21': {
    name: 'Diwali-Laxmi Pujan (Muhurat Trading)',
    day: 'Tuesday',
    isWeekend: false,
    specialSession: true,
    sessionType: 'MUHURAT',
    sessionHours: {
      openTimeNum: 1815,
      closeTimeNum: 1915,
      squareOffTimeNum: 1905,
      lastEntryTimeNum: 1900,
      openTimeStr: '18:15',
      closeTimeStr: '19:15',
      squareOffTimeStr: '19:05',
      lastEntryTimeStr: '19:00',
    },
  },
  '2025-10-22': { name: 'Diwali-Balipratipada', day: 'Wednesday', isWeekend: false, specialSession: false },
  '2025-11-05': { name: 'Guru Nanak Jayanti', day: 'Wednesday', isWeekend: false, specialSession: false },
  '2025-12-25': { name: 'Christmas', day: 'Thursday', isWeekend: false, specialSession: false },
});

export const ALL_VERIFIED_NSE_HOLIDAYS = Object.freeze({
  ...VERIFIED_NSE_HOLIDAYS_2025,
  ...VERIFIED_NSE_HOLIDAYS_2026,
});

export const INDIAN_MARKET_HOLIDAYS_2026 = new Set(Object.keys(ALL_VERIFIED_NSE_HOLIDAYS));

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
 * Strictly validates whether a string is a valid YYYY-MM-DD calendar date
 */
export function isValidDateString(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

/**
 * Returns Unix epoch seconds corresponding to START of day (00:00:00.000 IST) for a YYYY-MM-DD date string
 */
export function getISTStartOfDayTimestamp(dateStr) {
  if (!isValidDateString(dateStr)) return null;
  const isoWithOffset = `${dateStr}T00:00:00.000+05:30`;
  const ms = new Date(isoWithOffset).getTime();
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

/**
 * Returns Unix epoch seconds corresponding to END of day (23:59:59.999 IST) for a YYYY-MM-DD date string
 */
export function getISTEndOfDayTimestamp(dateStr) {
  if (!isValidDateString(dateStr)) return null;
  const isoWithOffset = `${dateStr}T23:59:59.999+05:30`;
  const ms = new Date(isoWithOffset).getTime();
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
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
 * Retrieve verified holiday metadata for a given date or timestamp
 */
export function getNSEHolidayDetails(timestampOrDate) {
  const dateStr = getISTDateString(timestampOrDate);
  if (!dateStr) return null;
  return ALL_VERIFIED_NSE_HOLIDAYS[dateStr] || null;
}

/**
 * Checks if a timestamp falls specifically within an active Diwali Muhurat Trading Session
 */
export function isMuhuratTradingSession(timestampOrDate) {
  const dateStr = getISTDateString(timestampOrDate);
  const holiday = ALL_VERIFIED_NSE_HOLIDAYS[dateStr];
  if (!holiday || !holiday.specialSession || holiday.sessionType !== 'MUHURAT') {
    return false;
  }

  const istDate = getISTDate(timestampOrDate);
  if (!istDate) return false;
  const timeNum = istDate.getHours() * 100 + istDate.getMinutes();

  return timeNum >= holiday.sessionHours.openTimeNum && timeNum <= holiday.sessionHours.closeTimeNum;
}

/**
 * Returns complete market session configuration for a given date / timestamp
 */
export function getNSEMarketSessionHours(timestampOrDate) {
  const dateStr = getISTDateString(timestampOrDate);
  const istDate = getISTDate(timestampOrDate);
  if (!istDate) {
    return { isOpen: false, sessionType: 'CLOSED', openTimeStr: null, closeTimeStr: null, squareOffTimeStr: null, lastEntryTimeStr: null };
  }

  const holiday = ALL_VERIFIED_NSE_HOLIDAYS[dateStr];
  if (holiday && holiday.specialSession && holiday.sessionType === 'MUHURAT') {
    return {
      isOpen: true,
      sessionType: 'MUHURAT',
      openTimeStr: holiday.sessionHours.openTimeStr,
      closeTimeStr: holiday.sessionHours.closeTimeStr,
      squareOffTimeStr: holiday.sessionHours.squareOffTimeStr,
      lastEntryTimeStr: holiday.sessionHours.lastEntryTimeStr,
    };
  }

  const dayOfWeek = istDate.getDay();
  if (dayOfWeek === 0 || dayOfWeek === 6 || (holiday && !holiday.specialSession)) {
    return { isOpen: false, sessionType: 'CLOSED', openTimeStr: null, closeTimeStr: null, squareOffTimeStr: null, lastEntryTimeStr: null };
  }

  return {
    isOpen: true,
    sessionType: 'REGULAR',
    openTimeStr: '09:15',
    closeTimeStr: '15:30',
    squareOffTimeStr: '15:15',
    lastEntryTimeStr: '15:00',
  };
}

/**
 * Checks if a given timestamp or date is a valid Indian Market Trading Day (Excludes Weekends & Non-special Holidays)
 */
export function isTradingDay(timestampOrDate) {
  if (isMuhuratTradingSession(timestampOrDate)) {
    return true; // Special Muhurat Session is active
  }

  const istDate = getISTDate(timestampOrDate);
  if (!istDate) return false;
  const dayOfWeek = istDate.getDay(); // 0 = Sunday, 6 = Saturday

  if (dayOfWeek === 0 || dayOfWeek === 6) {
    return false; // Weekend
  }

  const dateStr = getISTDateString(timestampOrDate);
  const holiday = ALL_VERIFIED_NSE_HOLIDAYS[dateStr];
  if (holiday && !holiday.specialSession) {
    return false; // Standard full-day NSE Holiday
  }

  return true;
}

export const isNSETradingDay = isTradingDay;

/**
 * Checks if time is within NSE Regular Trading Hours (09:15 IST - 15:30 IST) or Special Muhurat Hours
 */
export function isWithinMarketHours(timestampOrDate) {
  if (isMuhuratTradingSession(timestampOrDate)) {
    return true;
  }

  if (!isTradingDay(timestampOrDate)) return false;

  const istDate = getISTDate(timestampOrDate);
  const hours = istDate.getHours();
  const minutes = istDate.getMinutes();
  const timeNum = hours * 100 + minutes;

  return timeNum >= 915 && timeNum <= 1530;
}

export const isNSEMarketSession = isWithinMarketHours;

/**
 * Checks if time is within NSE Intraday Active Strategy Window (09:15 IST - 15:15 IST)
 */
export function isNSEIntradaySession(timestampOrDate) {
  const dateStr = getISTDateString(timestampOrDate);
  const holiday = ALL_VERIFIED_NSE_HOLIDAYS[dateStr];
  if (holiday && holiday.specialSession && holiday.sessionType === 'MUHURAT') {
    const istDate = getISTDate(timestampOrDate);
    if (!istDate) return false;
    const timeNum = istDate.getHours() * 100 + istDate.getMinutes();
    return timeNum >= holiday.sessionHours.openTimeNum && timeNum <= holiday.sessionHours.squareOffTimeNum;
  }

  if (!isTradingDay(timestampOrDate)) return false;

  const istDate = getISTDate(timestampOrDate);
  const hours = istDate.getHours();
  const minutes = istDate.getMinutes();
  const timeNum = hours * 100 + minutes;

  return timeNum >= 915 && timeNum <= 1515;
}

/**
 * Checks if new order entries are permitted under intraday risk rules (09:15 IST - 14:59 IST or Muhurat Window).
 * Entries are strictly PROHIBITED at >= 15:00 IST (or >= 19:00 IST on Muhurat).
 */
export function isNSEEntryPermitted(timestampOrDate) {
  const dateStr = getISTDateString(timestampOrDate);
  const holiday = ALL_VERIFIED_NSE_HOLIDAYS[dateStr];
  if (holiday && holiday.specialSession && holiday.sessionType === 'MUHURAT') {
    const istDate = getISTDate(timestampOrDate);
    if (!istDate) return false;
    const timeNum = istDate.getHours() * 100 + istDate.getMinutes();
    return timeNum >= holiday.sessionHours.openTimeNum && timeNum < holiday.sessionHours.lastEntryTimeNum;
  }

  if (!isTradingDay(timestampOrDate)) return false;

  const istDate = getISTDate(timestampOrDate);
  const hours = istDate.getHours();
  const minutes = istDate.getMinutes();
  const timeNum = hours * 100 + minutes;

  return timeNum >= 915 && timeNum < 1500;
}

/**
 * Checks if two timestamps belong to the exact same NSE Trading Day in IST
 */
export function isSameNSESession(ts1, ts2) {
  if (!ts1 || !ts2) return false;
  const d1 = getISTDateString(ts1);
  const d2 = getISTDateString(ts2);
  return d1 === d2;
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

/**
 * Evaluates whether an intraday dataset ends at or after the standard session square-off boundary.
 * If the last candle is prior to 15:15 IST (regular) or 19:05 IST (Muhurat), the session is incomplete.
 */
export function isSessionComplete(lastCandleTimestamp, timeframe = '5m') {
  if (!lastCandleTimestamp) return false;
  const isDaily = String(timeframe).toLowerCase() === '1d';
  if (isDaily) return true;

  const desc = getNSEMarketSessionHours(lastCandleTimestamp);
  if (!desc || !desc.isOpen) return false;

  const istDate = getISTDate(lastCandleTimestamp);
  if (!istDate) return false;
  const timeNum = istDate.getHours() * 100 + istDate.getMinutes();

  const squareOffNum = desc.sessionType === 'MUHURAT' ? 1905 : 1515;
  return timeNum >= squareOffNum;
}
