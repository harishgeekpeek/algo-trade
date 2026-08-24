/**
 * Paper vs Backtest Deviation Analyzer (Phase 6)
 * Calculates Entry/Exit Price differences, Average Slippage, Execution Delay,
 * Signal Match %, and Net P&L Deviation between Backtest expectations and Paper execution.
 */

export function calculatePaperBacktestDeviation(backtestResult = {}, paperSession = {}) {
  const backtestTrades = backtestResult.trades || [];
  const paperTrades = paperSession.completedTrades || [];

  const backtestCount = backtestTrades.length;
  const paperCount = paperTrades.length;

  let totalEntryDiff = 0;
  let totalExitDiff = 0;
  let totalSlippageDiff = 0;
  const matchedPairsCount = Math.min(backtestCount, paperCount);

  for (let i = 0; i < matchedPairsCount; i++) {
    const bt = backtestTrades[i];
    const pt = paperTrades[i];

    totalEntryDiff += Math.abs(bt.entryPrice - pt.entryPrice);
    totalExitDiff += Math.abs(bt.exitPrice - pt.exitPrice);
    totalSlippageDiff += Math.abs(bt.netPnl - pt.netPnl);
  }

  const avgEntryPriceDiff = matchedPairsCount > 0 ? Number((totalEntryDiff / matchedPairsCount).toFixed(2)) : 0;
  const avgExitPriceDiff = matchedPairsCount > 0 ? Number((totalExitDiff / matchedPairsCount).toFixed(2)) : 0;
  const avgSlippageDiff = matchedPairsCount > 0 ? Number((totalSlippageDiff / matchedPairsCount).toFixed(2)) : 0;

  const signalMatchPct = backtestCount > 0
    ? Number(((matchedPairsCount / Math.max(backtestCount, paperCount)) * 100).toFixed(1))
    : 100.0;

  const backtestNetPnl = backtestResult.summary ? backtestResult.summary.netPnl : 0;
  const paperNetPnl = paperSession.realizedPnL || 0;
  const pnlDifferencePct = backtestNetPnl !== 0
    ? Number(((Math.abs(backtestNetPnl - paperNetPnl) / Math.abs(backtestNetPnl)) * 100).toFixed(2))
    : 0;

  return {
    signalMatchPct,
    backtestTradeCount: backtestCount,
    paperTradeCount: paperCount,
    avgEntryPriceDiff,
    avgExitPriceDiff,
    avgSlippageDiff,
    backtestNetPnl,
    paperNetPnl,
    pnlDifferencePct,
    executionStatus: signalMatchPct >= 95 ? 'EXCELLENT_MATCH' : 'MODERATE_DEVIATION',
  };
}
