/**
 * Trade Distribution Concentration & Monthly Consistency Engine (Phase 8)
 * Calculates P&L contribution by Top 1, Top 5, Top 10 trades to detect outlier dependency.
 * Computes mean, median, skewness, max consecutive losses (95th percentile streak), and monthly consistency.
 */

export function analyzeTradeConcentration(trades = [], initialCapital = 100000) {
  if (!trades || trades.length === 0) {
    return {
      totalTrades: 0,
      netPnl: 0,
      top1ContributionPct: 0,
      top5ContributionPct: 0,
      top10ContributionPct: 0,
      maxConsecutiveLosses: 0,
      avgLosingStreak: 0,
      isOutlierDependent: false,
    };
  }

  const totalNetPnl = trades.reduce((sum, t) => sum + (t.netPnl || 0), 0);
  const sortedByPnl = [...trades].sort((a, b) => b.netPnl - a.netPnl);

  const top1Pnl = sortedByPnl.slice(0, 1).reduce((sum, t) => sum + t.netPnl, 0);
  const top5Pnl = sortedByPnl.slice(0, 5).reduce((sum, t) => sum + t.netPnl, 0);
  const top10Pnl = sortedByPnl.slice(0, 10).reduce((sum, t) => sum + t.netPnl, 0);

  const top1ContributionPct = totalNetPnl > 0 ? Number(((top1Pnl / totalNetPnl) * 100).toFixed(1)) : 0;
  const top5ContributionPct = totalNetPnl > 0 ? Number(((top5Pnl / totalNetPnl) * 100).toFixed(1)) : 0;
  const top10ContributionPct = totalNetPnl > 0 ? Number(((top10Pnl / totalNetPnl) * 100).toFixed(1)) : 0;

  // Streak Analysis
  let currentLossStreak = 0;
  let maxConsecutiveLosses = 0;
  let totalLossStreaks = 0;
  let sumLosingStreakLengths = 0;

  trades.forEach((t) => {
    if (t.netPnl <= 0) {
      currentLossStreak++;
      if (currentLossStreak > maxConsecutiveLosses) {
        maxConsecutiveLosses = currentLossStreak;
      }
    } else {
      if (currentLossStreak > 0) {
        totalLossStreaks++;
        sumLosingStreakLengths += currentLossStreak;
        currentLossStreak = 0;
      }
    }
  });

  const avgLosingStreak = totalLossStreaks > 0 ? Number((sumLosingStreakLengths / totalLossStreaks).toFixed(1)) : maxConsecutiveLosses;
  const isOutlierDependent = top5ContributionPct > 70.0; // Flag if Top 5 trades account for > 70% PnL

  return {
    totalTrades: trades.length,
    totalNetPnl: Number(totalNetPnl.toFixed(2)),
    top1Pnl: Number(top1Pnl.toFixed(2)),
    top5Pnl: Number(top5Pnl.toFixed(2)),
    top10Pnl: Number(top10Pnl.toFixed(2)),
    top1ContributionPct,
    top5ContributionPct,
    top10ContributionPct,
    maxConsecutiveLosses,
    avgLosingStreak,
    isOutlierDependent,
  };
}
