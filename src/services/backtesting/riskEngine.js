/**
 * Risk Engine Module
 * Validates risk rules per candle step:
 * 1. Max open positions limit
 * 2. Max trades per day limit
 * 3. Max daily loss limit (halts trading for the day if breached)
 * 4. Last entry time cutoff (e.g. 15:00 IST - no new entries after cutoff)
 * 5. Intraday square-off time trigger (e.g. 15:15 IST - force close intraday positions)
 */

export class RiskEngine {
  constructor(config = {}) {
    this.maxOpenPositions = config.maxOpenPositions ?? 10;
    this.maxTradesPerDay = config.maxTradesPerDay ?? 10;
    this.maxDailyLossAmount = config.maxDailyLossAmount ?? 5000;
    this.lastEntryTimeStr = config.lastEntryTimeStr || '15:00';
    this.squareOffTimeStr = config.squareOffTimeStr || '15:15';
    this.isIntradayMode = config.isIntradayMode ?? true;

    // Daily tracking state
    this.currentDateKey = null;
    this.dailyEntriesCount = 0;
    this.dailyCompletedTradesCount = 0;
    this.dailyTradesCount = 0;
    this.dailyRealizedPnL = 0;
    this.isDailyLossLimitBreached = false;
  }

  /**
   * Reset daily state when a new trading day begins
   */
  checkNewDay(dateKey) {
    if (this.currentDateKey !== dateKey) {
      this.currentDateKey = dateKey;
      this.dailyEntriesCount = 0;
      this.dailyCompletedTradesCount = 0;
      this.dailyTradesCount = 0;
      this.dailyRealizedPnL = 0;
      this.isDailyLossLimitBreached = false;
    }
  }

  /**
   * Record new position entry to immediately count towards daily trades limit
   */
  recordNewEntry() {
    this.dailyEntriesCount++;
    this.dailyTradesCount = this.dailyEntriesCount;
  }

  /**
   * Record trade completion for daily loss & completed count tracking
   */
  recordCompletedTrade(netPnl) {
    this.dailyCompletedTradesCount++;
    this.dailyRealizedPnL += netPnl;

    if (this.dailyRealizedPnL <= -Math.abs(this.maxDailyLossAmount)) {
      this.isDailyLossLimitBreached = true;
    }
  }

  /**
   * Parse time HH:MM and HH:MM:SS in Asia/Kolkata (IST = UTC + 5:30)
   */
  parseCandleTimeIST(timestamp) {
    const istDate = new Date(timestamp * 1000 + 5.5 * 3600 * 1000);
    const hours = istDate.getUTCHours();
    const minutes = istDate.getUTCMinutes();
    const seconds = istDate.getUTCSeconds();
    const timeStr = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
    const timeWithSecStr = `${timeStr}:${seconds.toString().padStart(2, '0')}`;

    return {
      hours,
      minutes,
      seconds,
      timeStr,
      timeWithSecStr,
    };
  }

  /**
   * Validate if a new trade entry is permitted
   */
  canOpenNewPosition(activePositionsCount, candleTime) {
    const { timeStr, timeWithSecStr } = this.parseCandleTimeIST(candleTime);

    if (activePositionsCount >= this.maxOpenPositions) {
      return { allowed: false, reason: `Max open positions limit (${this.maxOpenPositions}) reached.` };
    }

    if (this.dailyEntriesCount >= this.maxTradesPerDay) {
      return { allowed: false, reason: `Max daily trades limit (${this.maxTradesPerDay}) reached.` };
    }

    if (this.isDailyLossLimitBreached) {
      return { allowed: false, reason: `Max daily loss limit (₹${this.maxDailyLossAmount}) breached.` };
    }

    // Pre-Market Entry Block (Before 09:15:00 IST)
    if (this.isIntradayMode && timeWithSecStr < '09:15:00') {
      return { allowed: false, reason: 'Market session has not opened yet (09:15 IST opening cutoff).' };
    }

    // Last Entry Time Cutoff (At or after 15:00:00 IST)
    if (this.isIntradayMode && timeStr >= this.lastEntryTimeStr) {
      return { allowed: false, reason: `Last entry time cutoff (${this.lastEntryTimeStr}) passed.` };
    }

    return { allowed: true };
  }

  /**
   * Check if intraday square-off time has been reached
   */
  isSquareOffTime(candleTime) {
    if (!this.isIntradayMode) return false;
    const { timeStr } = this.parseCandleTimeIST(candleTime);
    return timeStr >= this.squareOffTimeStr;
  }
}
