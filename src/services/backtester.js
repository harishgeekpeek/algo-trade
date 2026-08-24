/**
 * Canonical Backtester Service Interface (Phase 12 Core Audit Fixed)
 * Unified wrapper delegating directly to the event-driven backtester master engine.
 * Ensures a SINGLE source of truth across all analytics, labs, and studio dashboards.
 */

import { runEventBacktest } from './backtesting/eventBacktester.js';

export function runBacktest(candles, strategyId = 'MULTI_CONFLUENCE', initialCapital = 100000, params = {}) {
  const result = runEventBacktest(candles, {
    strategyId,
    initialCapital,
    stopLossPct: params.stopLossPct || 0.8,
    takeProfitPct: params.takeProfitPct || 2.0,
    allocationPct: params.tradeSizePct || 25,
    sizingModel: 'FIXED_CAPITAL_ALLOCATION',
    costPreset: 'INDIAN_EQUITY_MIS_V1',
    executionModel: 'NEXT_CANDLE_OPEN',
    strategyParams: params,
  });

  if (!result.success) {
    return {
      error: result.error || 'Not enough historical data for backtesting. Minimum 50 candles required.',
    };
  }

  // Format response for legacy dashboard compatibility while using canonical event-driven results
  const summary = result.summary || {};
  return {
    initialCapital,
    finalBalance: summary.endingEquity || initialCapital,
    netProfit: summary.netPnL || 0,
    netProfitPct: summary.netPnLPct || 0,
    totalTrades: summary.totalTrades || 0,
    winningTrades: summary.winningTrades || 0,
    losingTrades: summary.losingTrades || 0,
    winRate: summary.winRatePct || 0,
    maxDrawdown: summary.maxDrawdownPct || 0,
    profitFactor: summary.profitFactor || 0,
    trades: result.trades || [],
    equityCurve: result.equityCurve || [],
    isCanonicalEventEngine: true,
  };
}
