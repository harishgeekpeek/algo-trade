/**
 * Performance Analyzer Module (Phase 12 Core Audit Fixed)
 * Computes quantitative performance metrics, Sharpe/Sortino ratios, expectancy,
 * drawdown series, daily P&L breakdowns, BUY-only vs SELL-only breakdowns, and Buy & Hold benchmark comparisons.
 * Standardized on trade direction `side: 'BUY' | 'SELL'`.
 */

export function analyzePerformance(trades = [], equityCurve = [], initialCapital = 100000, candles = []) {
  const totalTrades = trades.length;
  const sumTradeNetPnl = Number(trades.reduce((acc, t) => acc + (Number(t.netPnl) || 0), 0).toFixed(2));
  const finalCapital = trades.length > 0
    ? Number((initialCapital + sumTradeNetPnl).toFixed(2))
    : (equityCurve.length > 0 ? Number(equityCurve[equityCurve.length - 1].equity.toFixed(2)) : initialCapital);
  const netPnl = Number((finalCapital - initialCapital).toFixed(2));
  const returnPct = Number(((netPnl / initialCapital) * 100).toFixed(4));

  const winningTrades = trades.filter((t) => t.netPnl > 0);
  const losingTrades = trades.filter((t) => t.netPnl <= 0);

  const winCount = winningTrades.length;
  const lossCount = losingTrades.length;
  const winRatePct = totalTrades > 0 ? (winCount / totalTrades) * 100 : 0;

  const totalGrossProfit = winningTrades.reduce((acc, t) => acc + t.netPnl, 0);
  const totalGrossLoss = Math.abs(losingTrades.reduce((acc, t) => acc + t.netPnl, 0));

  const avgWin = winCount > 0 ? totalGrossProfit / winCount : 0;
  const avgLoss = lossCount > 0 ? totalGrossLoss / lossCount : 0;

  const profitFactor = totalTrades === 0
    ? 0
    : totalGrossLoss > 0
    ? totalGrossProfit / totalGrossLoss
    : totalGrossProfit > 0
    ? 999
    : 0;
  const expectancy = totalTrades > 0 ? (winRatePct / 100 * avgWin) - ((100 - winRatePct) / 100 * avgLoss) : 0;

  // Streak calculations
  let maxConsecutiveWins = 0;
  let maxConsecutiveLosses = 0;
  let currWins = 0;
  let currLosses = 0;

  trades.forEach((t) => {
    if (t.netPnl > 0) {
      currWins++;
      currLosses = 0;
      maxConsecutiveWins = Math.max(maxConsecutiveWins, currWins);
    } else {
      currLosses++;
      currWins = 0;
      maxConsecutiveLosses = Math.max(maxConsecutiveLosses, currLosses);
    }
  });

  // Holding duration & Slippage calculation
  const totalHoldingSec = trades.reduce((acc, t) => acc + (t.holdingDurationSec || 0), 0);
  const avgHoldingSec = totalTrades > 0 ? totalHoldingSec / totalTrades : 0;
  const totalSlippageAmount = Number(trades.reduce((acc, t) => acc + (t.actualSlippageAmount ?? t.slippage ?? 0), 0).toFixed(2));

  // Drawdown & Equity Series
  let peak = initialCapital;
  let maxDrawdownPct = 0;
  let totalDrawdownSum = 0;

  const drawdownCurve = equityCurve.map((pt) => {
    if (pt.equity > peak) peak = pt.equity;
    const dd = peak > 0 ? ((peak - pt.equity) / peak) * 100 : 0;
    totalDrawdownSum += dd;
    if (dd > maxDrawdownPct) maxDrawdownPct = dd;
    return { time: pt.time, drawdown: Number(dd.toFixed(2)) };
  });

  // Cross-verify with closed trade balance progression so no intra-session drawdown is missed
  let runningBal = initialCapital;
  let tradePeak = initialCapital;
  trades.forEach((t) => {
    runningBal += (Number(t.netPnl) || 0);
    if (runningBal > tradePeak) tradePeak = runningBal;
    const tradeDd = tradePeak > 0 ? ((tradePeak - runningBal) / tradePeak) * 100 : 0;
    if (tradeDd > maxDrawdownPct) maxDrawdownPct = tradeDd;
  });

  const avgDrawdownPct = equityCurve.length > 0 ? totalDrawdownSum / equityCurve.length : 0;

  // Daily P&L aggregation
  const dailyPnLMap = new Map();
  trades.forEach((t) => {
    const day = t.exitTime ? t.exitTime.split('T')[0] : 'UNKNOWN';
    dailyPnLMap.set(day, (dailyPnLMap.get(day) || 0) + t.netPnl);
  });

  const dailyPnLSeries = Array.from(dailyPnLMap.entries()).map(([date, pnl]) => ({
    date,
    pnl: Number(pnl.toFixed(2)),
  }));

  // Daily returns for Sharpe & Sortino ratios (Risk-free rate = 5% annual -> 0.02% daily)
  const dailyReturns = dailyPnLSeries.map((d) => d.pnl / initialCapital);
  const meanReturn = dailyReturns.length > 0 ? dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length : 0;

  const variance = dailyReturns.length > 0
    ? dailyReturns.reduce((acc, r) => acc + Math.pow(r - meanReturn, 2), 0) / dailyReturns.length
    : 0;
  const stdDev = Math.sqrt(variance);

  const downsideReturns = dailyReturns.filter((r) => r < 0);
  const downsideVariance = downsideReturns.length > 0
    ? downsideReturns.reduce((acc, r) => acc + Math.pow(r, 2), 0) / downsideReturns.length
    : 0;
  const downsideStdDev = Math.sqrt(downsideVariance);

  const annualFactor = Math.sqrt(252);
  const sharpeRatio = stdDev > 0 ? Number(((meanReturn / stdDev) * annualFactor).toFixed(2)) : 0;
  const sortinoRatio = downsideStdDev > 0 ? Number(((meanReturn / downsideStdDev) * annualFactor).toFixed(2)) : 0;

  // BUY-only vs SELL-only breakdowns (Standardized on canonical `side`)
  const buyTrades = trades.filter((t) => (t.side || t.type) === 'BUY');
  const sellTrades = trades.filter((t) => (t.side || t.type) === 'SELL');

  const calcSideSummary = (sideTrades) => {
    const count = sideTrades.length;
    if (count === 0) return { count: 0, winningTrades: 0, losingTrades: 0, winRatePct: 0, netPnl: 0, profitFactor: 0 };

    const wins = sideTrades.filter((t) => t.netPnl > 0);
    const losses = sideTrades.filter((t) => t.netPnl <= 0);
    const grossProfit = wins.reduce((acc, t) => acc + t.netPnl, 0);
    const grossLoss = Math.abs(losses.reduce((acc, t) => acc + t.netPnl, 0));
    const sideNetPnl = sideTrades.reduce((acc, t) => acc + t.netPnl, 0);

    return {
      count,
      winningTrades: wins.length,
      losingTrades: losses.length,
      winRatePct: Number(((wins.length / count) * 100).toFixed(1)),
      netPnl: Number(sideNetPnl.toFixed(2)),
      profitFactor: grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : (grossProfit > 0 ? 999 : 0),
    };
  };

  const buyPerformance = calcSideSummary(buyTrades);
  const sellPerformance = calcSideSummary(sellTrades);

  // Benchmark Comparison (Buy & Hold on candles)
  let benchmarkReturnPct = 0;
  let benchmarkEquityCurve = [];

  if (candles && candles.length > 0) {
    const startPrice = candles[0].close;
    const endPrice = candles[candles.length - 1].close;
    benchmarkReturnPct = ((endPrice - startPrice) / startPrice) * 100;

    benchmarkEquityCurve = candles.map((c) => ({
      time: c.time,
      equity: Number((initialCapital * (c.close / startPrice)).toFixed(2)),
    }));
  }

  return {
    summary: {
      initialCapital,
      finalCapital: Number(finalCapital.toFixed(2)),
      netPnl: Number(netPnl.toFixed(2)),
      returnPct: Number(returnPct.toFixed(2)),
      totalTrades,
      winningTrades: winCount,
      losingTrades: lossCount,
      winRatePct: Number(winRatePct.toFixed(1)),
      avgWin: Number(avgWin.toFixed(2)),
      avgLoss: Number(avgLoss.toFixed(2)),
      profitFactor: Number(profitFactor.toFixed(2)),
      expectancy: Number(expectancy.toFixed(2)),
      maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
      avgDrawdownPct: Number(avgDrawdownPct.toFixed(2)),
      maxConsecutiveWins,
      maxConsecutiveLosses,
      avgHoldingSec: Math.round(avgHoldingSec),
      totalSlippageAmount,
      sharpeRatio,
      sortinoRatio,
      benchmarkReturnPct: Number(benchmarkReturnPct.toFixed(2)),
      buyPerformance,
      sellPerformance,
    },
    buyPerformance,
    sellPerformance,
    drawdownCurve,
    dailyPnLSeries,
    benchmarkEquityCurve,
  };
}
