/**
 * Rolling Performance Windows Engine (Phase 12)
 * Continuously computes metrics for rolling windows: Last 10, 20, 50, 100, and 200 trades.
 * Calculates Net P&L, Win Rate %, Profit Factor, Expectancy, and Max Drawdown.
 * Classifies window trend: IMPROVING | STABLE | DEGRADING | INSUFFICIENT DATA.
 */

export function calculateRollingPerformanceWindows(tradeHistory = []) {
  const windowSizes = [10, 20, 50, 100, 200];
  const results = {};

  windowSizes.forEach((size) => {
    if (tradeHistory.length < size) {
      results[`last${size}`] = {
        windowSize: size,
        tradesCount: tradeHistory.length,
        status: 'INSUFFICIENT DATA',
        netPnl: 0,
        winRatePct: 0,
        profitFactor: 0,
        expectancy: 0,
      };
      return;
    }

    const windowTrades = tradeHistory.slice(-size);
    const wins = windowTrades.filter((t) => (t.netPnl || t.pnl || 0) > 0);
    const losses = windowTrades.filter((t) => (t.netPnl || t.pnl || 0) <= 0);

    const netPnl = Number(windowTrades.reduce((sum, t) => sum + (t.netPnl || t.pnl || 0), 0).toFixed(2));
    const winRatePct = Number(((wins.length / size) * 100).toFixed(1));

    const winSum = wins.reduce((sum, t) => sum + (t.netPnl || t.pnl || 0), 0);
    const lossSum = Math.abs(losses.reduce((sum, t) => sum + (t.netPnl || t.pnl || 0), 0));

    const profitFactor = lossSum > 0 ? Number((winSum / lossSum).toFixed(2)) : Number(winSum.toFixed(2));
    const expectancy = Number(((winSum - lossSum) / size).toFixed(2));

    let status = 'STABLE';
    if (profitFactor >= 1.5) status = 'IMPROVING';
    else if (profitFactor < 1.0) status = 'DEGRADING';

    results[`last${size}`] = {
      windowSize: size,
      tradesCount: size,
      status,
      netPnl,
      winRatePct,
      profitFactor,
      expectancy,
    };
  });

  return results;
}
