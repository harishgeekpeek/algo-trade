/**
 * Parameter Robustness Heatmap Engine (Phase 8)
 * Generates 2D Parameter Heatmaps (e.g., Stop Loss % × Take Profit %, EMA Fast × EMA Slow)
 * to identify ROBUST REGIONS, FRAGILE REGIONS, and PARAMETER CLIFFS.
 */

import { runEventBacktest } from '../backtesting/eventBacktester.js';

export function generateParameterHeatmap(candles = [], config = {}) {
  const {
    symbol = 'RELIANCE',
    strategyId = 'MULTI_CONFLUENCE',
    initialCapital = 100000,
    paramXName = 'stopLossPct',
    paramXValues = [0.4, 0.6, 0.8, 1.0, 1.2, 1.5],
    paramYName = 'takeProfitPct',
    paramYValues = [1.0, 1.5, 2.0, 2.5, 3.0, 4.0],
  } = config;

  if (!candles || candles.length < 50) {
    return { success: false, error: 'Insufficient candle data for parameter heatmap.' };
  }

  const matrix = [];
  let totalProfitableCells = 0;
  let maxPnl = -Infinity;
  let minPnl = Infinity;

  paramYValues.forEach((yVal) => {
    const row = [];
    paramXValues.forEach((xVal) => {
      const runConfig = {
        symbol,
        strategyId,
        initialCapital,
        [paramXName]: xVal,
        [paramYName]: yVal,
        isIntradayMode: true,
        allowResearchOverrides: true,
      };

      const res = runEventBacktest(candles, runConfig);
      const netPnl = res.success ? res.summary.netPnl : 0;
      const profitFactor = res.success ? res.summary.profitFactor : 0;

      if (netPnl > 0) totalProfitableCells++;
      if (netPnl > maxPnl) maxPnl = netPnl;
      if (netPnl < minPnl) minPnl = netPnl;

      row.push({
        x: xVal,
        y: yVal,
        netPnl,
        profitFactor,
        isProfitable: netPnl > 0,
      });
    });
    matrix.push(row);
  });

  const totalCells = paramXValues.length * paramYValues.length;
  const profitableRatio = totalCells > 0 ? Number(((totalProfitableCells / totalCells) * 100).toFixed(1)) : 0;

  // Region Classification
  let robustnessStatus = 'ROBUST_REGION';
  if (profitableRatio < 30) robustnessStatus = 'FRAGILE_REGION';
  else if (profitableRatio < 60) robustnessStatus = 'PARAMETER_CLIFF';

  return {
    success: true,
    symbol,
    strategyId,
    paramXName,
    paramYName,
    paramXValues,
    paramYValues,
    robustnessStatus,
    profitableRatioPct: profitableRatio,
    maxPnl,
    minPnl,
    matrix,
  };
}
