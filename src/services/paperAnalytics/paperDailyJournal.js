/**
 * Daily Trading Performance Journal Module (Phase 7)
 * Stores and analyzes daily paper trading records (Starting Capital, Ending Capital, Gross P&L,
 * Charges, Net P&L, Trade Count, Win Rate, Max Intraday Drawdown, Risk Used).
 */

export class PaperDailyJournal {
  constructor() {
    this.journalRecords = new Map(); // dateKey -> JournalEntry
  }

  recordDailySummary(dateKey, entryData = {}) {
    const {
      startingCapital = 100000,
      endingCapital = 100000,
      grossPnl = 0,
      charges = 0,
      netPnl = 0,
      tradesCount = 0,
      winCount = 0,
      lossCount = 0,
      maxIntradayDrawdownPct = 0,
      maxOpenPositionsUsed = 1,
    } = entryData;

    const winRatePct = tradesCount > 0 ? Number(((winCount / tradesCount) * 100).toFixed(1)) : 0;

    const journalEntry = {
      date: dateKey,
      startingCapital: Number(startingCapital.toFixed(2)),
      endingCapital: Number(endingCapital.toFixed(2)),
      grossPnl: Number(grossPnl.toFixed(2)),
      charges: Number(charges.toFixed(2)),
      netPnl: Number(netPnl.toFixed(2)),
      tradesCount,
      winCount,
      lossCount,
      winRatePct,
      maxIntradayDrawdownPct: Number(maxIntradayDrawdownPct.toFixed(2)),
      maxOpenPositionsUsed,
      updatedAt: new Date().toISOString(),
    };

    this.journalRecords.set(dateKey, journalEntry);
    return journalEntry;
  }

  getJournalHistory() {
    return Array.from(this.journalRecords.values()).sort((a, b) => new Date(b.date) - new Date(a.date));
  }
}
