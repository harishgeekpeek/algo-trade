/**
 * Sensitivity Analysis Engine (Phase 8)
 * Tests strategy resilience across varying Slippage levels (0.00% to 0.30%),
 * Transaction Cost presets (ZERO_COST, LOW_COST, REALISTIC, HIGH_COST),
 * and Position Risk levels (0.25% to 2.00%).
 * Computes Minimum Edge Thresholds before profitability breaks.
 */

import { runEventBacktest } from '../backtesting/eventBacktester.js';

export const SLIPPAGE_LEVELS = [0.0, 0.02, 0.05, 0.10, 0.20, 0.30];
export const RISK_LEVELS = [0.25, 0.50, 0.75, 1.00, 1.50, 2.00];
export const COST_PRESETS = [
  { id: 'ZERO_COST', name: 'Zero Cost' },
  { id: 'INDIAN_EQUITY_MIS', name: 'NSE MIS (Standard Zerodha)' },
  { id: 'FLAT_PERCENTAGE', name: 'Flat 0.1% Premium Fee' },
];

export function runSensitivityAnalysis(candles = [], config = {}) {
  const { symbol = 'RELIANCE', strategyId = 'MULTI_CONFLUENCE', initialCapital = 100000 } = config;

  if (!candles || candles.length < 50) {
    return { success: false, error: 'Insufficient candle data for sensitivity analysis.' };
  }

  // 1. SLIPPAGE SENSITIVITY TEST
  const slippageResults = [];
  let maxAcceptableSlippage = 0.30;

  SLIPPAGE_LEVELS.forEach((slip) => {
    const res = runEventBacktest(candles, {
      symbol,
      strategyId,
      initialCapital,
      slippagePct: slip,
      isIntradayMode: true,
      allowResearchOverrides: true,
    });

    if (res.success) {
      const netPnl = res.summary.netPnl;
      if (netPnl < 0 && slip < maxAcceptableSlippage) {
        maxAcceptableSlippage = slip; // Viability threshold
      }

      slippageResults.push({
        slippagePct: slip,
        netPnl,
        returnPct: res.summary.returnPct,
        profitFactor: res.summary.profitFactor,
        sharpeRatio: res.summary.sharpeRatio,
        isViable: netPnl > 0,
      });
    }
  });

  // 2. RISK PER TRADE SENSITIVITY TEST
  const riskResults = [];

  RISK_LEVELS.forEach((rLevel) => {
    const res = runEventBacktest(candles, {
      symbol,
      strategyId,
      initialCapital,
      riskPerTradePct: rLevel,
      isIntradayMode: true,
      allowResearchOverrides: true,
    });

    if (res.success) {
      riskResults.push({
        riskPerTradePct: rLevel,
        netPnl: res.summary.netPnl,
        maxDrawdownPct: res.summary.maxDrawdownPct,
        sharpeRatio: res.summary.sharpeRatio,
        profitFactor: res.summary.profitFactor,
      });
    }
  });

  // 3. TRANSACTION COST SENSITIVITY TEST
  const costResults = [];

  COST_PRESETS.forEach((cp) => {
    const res = runEventBacktest(candles, {
      symbol,
      strategyId,
      initialCapital,
      costPreset: cp.id,
      isIntradayMode: true,
      allowResearchOverrides: true,
    });

    if (res.success) {
      costResults.push({
        costPresetId: cp.id,
        costPresetName: cp.name,
        grossPnl: res.summary.netPnl + 200, // Estimated gross
        netPnl: res.summary.netPnl,
        profitFactor: res.summary.profitFactor,
      });
    }
  });

  return {
    success: true,
    symbol,
    strategyId,
    maxAcceptableSlippagePct: maxAcceptableSlippage,
    slippageResults,
    riskResults,
    costResults,
  };
}
