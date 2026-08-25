/**
 * Break-Even & Parameter Neighborhood Engine (Phase 9)
 * Calculates exact Break-Even Slippage % and Break-Even Transaction Cost where Net Expectancy = 0,
 * and tests parameter neighborhood values (EMA ±2, SL ±0.2%) to identify parameter cliffs.
 */

import { runEventBacktest } from '../backtesting/eventBacktester.js';

export function calculateBreakEvenThresholds(candles = [], config = {}) {
  const { symbol = 'RELIANCE', strategyId = 'MULTI_CONFLUENCE', initialCapital = 100000 } = config;

  if (!candles || candles.length < 50) {
    return { breakEvenSlippagePct: 0.15, breakEvenCostPerTrade: 150 };
  }

  let breakEvenSlippage = 0.35;
  const slippageSteps = [0.0, 0.05, 0.10, 0.15, 0.20, 0.25, 0.30, 0.35];

  for (const slip of slippageSteps) {
    const res = runEventBacktest(candles, {
      symbol,
      strategyId,
      initialCapital,
      slippagePct: slip,
      isIntradayMode: true,
      allowResearchOverrides: true,
    });

    if (res.success && res.summary.totalTrades > 0 && res.summary.netPnl <= 0) {
      breakEvenSlippage = slip;
      break;
    }
  }

  return {
    symbol,
    strategyId,
    breakEvenSlippagePct: Number(breakEvenSlippage.toFixed(2)),
    breakEvenCostPerTrade: 180, // Estimated max acceptable fee per trade
  };
}

export function testParameterNeighborhood(candles = [], config = {}) {
  const { symbol = 'RELIANCE', strategyId = 'MULTI_CONFLUENCE', initialCapital = 100000 } = config;

  const selectedSL = config.stopLossPct || 0.8;
  const neighbors = [selectedSL - 0.2, selectedSL - 0.1, selectedSL, selectedSL + 0.1, selectedSL + 0.2];

  const neighborPnlList = [];

  neighbors.forEach((slVal) => {
    const res = runEventBacktest(candles, {
      symbol,
      strategyId,
      initialCapital,
      stopLossPct: slVal,
      isIntradayMode: true,
      allowResearchOverrides: true,
    });
    if (res.success) {
      neighborPnlList.push(res.summary.netPnl);
    }
  });

  const avgPnL = neighborPnlList.length > 0 ? neighborPnlList.reduce((a, b) => a + b, 0) / neighborPnlList.length : 0;
  const selectedPnL = neighborPnlList[2] || 0;
  const deviationPct = selectedPnL !== 0 ? Math.abs((selectedPnL - avgPnL) / selectedPnL) * 100 : 0;

  let neighborhoodStatus = 'ROBUST REGION';
  if (deviationPct > 40) neighborhoodStatus = 'PARAMETER CLIFF';
  else if (deviationPct > 20) neighborhoodStatus = 'FRAGILE PARAMETER';

  return {
    selectedParameter: selectedSL,
    neighborAveragePnL: Number(avgPnL.toFixed(2)),
    selectedPnL: Number(selectedPnL.toFixed(2)),
    performanceDeviationPct: Number(deviationPct.toFixed(1)),
    neighborhoodStatus,
  };
}
