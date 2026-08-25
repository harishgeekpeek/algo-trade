/**
 * Paper Session Scorecard Generator (Phase 7)
 * Compiles a structured, objective Paper Session Scorecard comparing Paper Trading performance
 * against Backtest expectations, Strategy Health Score, Signal Match %, and Status.
 */

import { calculateStrategyHealthScore } from './strategyHealthEngine.js';
import { detectPerformanceDegradation } from './degradationAlertEngine.js';

export function generatePaperSessionScorecard(paperMetrics = {}, backtestMetrics = {}) {
  const health = calculateStrategyHealthScore(paperMetrics, backtestMetrics);
  const degradation = detectPerformanceDegradation(paperMetrics, backtestMetrics);

  const backtestPF = backtestMetrics.profitFactor || 0;
  const paperPF = paperMetrics.profitFactor || 0;
  const pfDiffPct = backtestPF !== 0 ? Number((((paperPF - backtestPF) / backtestPF) * 100).toFixed(2)) : 0;

  return {
    strategyName: paperMetrics.strategyName || 'Smart Confluence',
    paperDurationDays: paperMetrics.dailyPnL ? paperMetrics.dailyPnL.length : 0,
    totalTrades: paperMetrics.totalTrades || 0,
    winRatePct: paperMetrics.winRatePct || 0,
    profitFactor: paperPF,
    expectancy: paperMetrics.expectancy || 0,
    netPnL: paperMetrics.netPnL || 0,
    maxDrawdownPct: paperMetrics.maxDrawdownPct || 0,
    backtestProfitFactor: backtestPF,
    backtestMaxDrawdownPct: backtestMetrics.maxDrawdownPct || 0,
    backtestId: backtestMetrics.backtestId || null,
    paperProfitFactor: paperPF,
    backtestPaperDeviationPct: pfDiffPct,
    signalMatchPct: Number.isFinite(paperMetrics.signalMatchPct) ? paperMetrics.signalMatchPct : null,
    healthScore: health.healthScore,
    status: health.status,
    statusColor: health.statusColor,
    isThresholdMet: health.isThresholdMet,
    alerts: degradation.alerts,
  };
}
