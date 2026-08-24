/**
 * Paper Rolling Metrics Module (Phase 7)
 * Computes rolling metrics over the last N trades (10, 20, 50, 100) and last N trading days (5, 10, 20)
 * to monitor short-term performance momentum vs long-term baseline.
 */

export function calculateRollingMetrics(completedTrades = [], dailyPnLList = []) {
  const getSliceMetrics = (slice) => {
    const total = slice.length;
    if (total === 0) return { tradesCount: 0, winRatePct: 0, netPnl: 0, profitFactor: 0 };

    const wins = slice.filter((t) => t.netPnl > 0);
    const losses = slice.filter((t) => t.netPnl <= 0);

    const winRatePct = Number(((wins.length / total) * 100).toFixed(1));
    const netPnl = Number(slice.reduce((acc, t) => acc + t.netPnl, 0).toFixed(2));

    const totalWinPnl = wins.reduce((acc, t) => acc + t.netPnl, 0);
    const totalLossPnl = Math.abs(losses.reduce((acc, t) => acc + t.netPnl, 0));
    const profitFactor = totalLossPnl > 0 ? Number((totalWinPnl / totalLossPnl).toFixed(2)) : Number(totalWinPnl.toFixed(2));

    return {
      tradesCount: total,
      winRatePct,
      netPnl,
      profitFactor,
    };
  };

  const len = completedTrades.length;

  return {
    last10Trades: getSliceMetrics(completedTrades.slice(Math.max(0, len - 10))),
    last20Trades: getSliceMetrics(completedTrades.slice(Math.max(0, len - 20))),
    last50Trades: getSliceMetrics(completedTrades.slice(Math.max(0, len - 50))),
    last100Trades: getSliceMetrics(completedTrades.slice(Math.max(0, len - 100))),
    recent5DaysPnL: dailyPnLList.slice(-5),
    recent10DaysPnL: dailyPnLList.slice(-10),
  };
}
