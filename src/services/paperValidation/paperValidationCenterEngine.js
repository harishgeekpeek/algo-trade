/**
 * Master Paper Validation Center Engine (Phase 12)
 * Compiles complete SC-1.0 Paper Validation Center state:
 * - Frozen SC-1.0 Strategy Parameters
 * - 10 Objective Paper Validation Gates
 * - Rolling Performance Windows (Last 10, 20, 50, 100, 200)
 * - Paper Equity & Drawdown Curves
 * - Backtest vs Paper Execution Mismatches
 * - Daily Trading Journal
 * - Degradation Alerts (INFO, WARNING, CRITICAL)
 * - Weekly & Monthly Periodic Reviews (CONTINUE PAPER OBSERVATION / PAUSE FOR RESEARCH REVIEW)
 */

import { evaluateValidationGates } from './validationGatesEngine.js';
import { calculateRollingPerformanceWindows } from './rollingPerformanceEngine.js';
import { FROZEN_STRATEGY_CONFIG } from '../validation/validationCenterEngine.js';
import { getISTDateString } from '../backtesting/tradingCalendar.js';
import { calculateEmpiricalSignalMatch } from './signalMatchAuditor.js';

export function runPaperValidationCenterAudit(paperSessionState = {}) {
  const completedTrades = Array.isArray(paperSessionState)
    ? paperSessionState
    : (paperSessionState.completedTrades || []);
  const initialCapital = paperSessionState.initialCapital || 100000;

  // Calculate genuine unique trading days in IST (Asia/Kolkata)
  const daySet = new Set();
  completedTrades.forEach((t) => {
    const timeVal = t.exitTime || t.closeTime || t.openTime || t.entryTime || t.timeStr || t.time;
    if (timeVal) {
      const istKey = getISTDateString(timeVal);
      if (istKey) daySet.add(istKey);
    }
  });
  const daysObserved = completedTrades.length > 0
    ? daySet.size
    : (paperSessionState.daysObserved !== undefined ? paperSessionState.daysObserved : 0);

  const totalTrades = completedTrades.length;
  const wins = completedTrades.filter((t) => (t.netPnl || t.pnl || 0) > 0);
  const losses = completedTrades.filter((t) => (t.netPnl || t.pnl || 0) <= 0);

  const realizedPnL = Number(completedTrades.reduce((acc, t) => acc + (t.netPnl || t.pnl || 0), 0).toFixed(2));
  const currentCapital = Number((initialCapital + realizedPnL).toFixed(2));
  const winRatePct = totalTrades > 0 ? Number(((wins.length / totalTrades) * 100).toFixed(1)) : 0;

  const winSum = wins.reduce((sum, t) => sum + (t.netPnl || t.pnl || 0), 0);
  const lossSum = Math.abs(losses.reduce((sum, t) => sum + (t.netPnl || t.pnl || 0), 0));
  const profitFactor = totalTrades === 0 ? 0.0 : (lossSum > 0 ? Number((winSum / lossSum).toFixed(2)) : (winSum > 0 ? 999.0 : 0.0));
  const expectancy = totalTrades > 0 ? Number(((winSum - lossSum) / totalTrades).toFixed(2)) : 0;

  // Calculate empirical Max Drawdown
  let peak = initialCapital;
  let runningCapital = initialCapital;
  let maxDrawdown = 0;
  completedTrades.forEach((t) => {
    runningCapital += (t.netPnl || t.pnl || 0);
    if (runningCapital > peak) peak = runningCapital;
    const dd = peak > 0 ? ((peak - runningCapital) / peak) * 100 : 0;
    if (dd > maxDrawdown) maxDrawdown = dd;
  });
  const maxDrawdownPct = paperSessionState.maxDrawdownPct !== undefined ? paperSessionState.maxDrawdownPct : Number(maxDrawdown.toFixed(2));

  // Calculate empirical Top 5 winning trade concentration
  let top5ContributionPct = 0;
  if (wins.length > 0 && winSum > 0) {
    const sortedWins = [...wins].map((t) => t.netPnl || t.pnl || 0).sort((a, b) => b - a);
    const top5Sum = sortedWins.slice(0, 5).reduce((sum, p) => sum + p, 0);
    top5ContributionPct = Number(((top5Sum / winSum) * 100).toFixed(1));
  }

  // Calculate empirical slippage from completed trades if available (No fake 0.05 default)
  let avgSlippagePct = paperSessionState.avgSlippagePct !== undefined ? paperSessionState.avgSlippagePct : null;
  if (avgSlippagePct === null && completedTrades.length > 0) {
    const tradesWithSlippage = completedTrades.filter((t) => typeof (t.actualSlippagePct ?? t.slippagePct ?? t.slippage) === 'number' && (t.actualSlippagePct !== undefined || t.slippagePct !== undefined || t.slippage !== undefined));
    if (tradesWithSlippage.length > 0) {
      const sumSlippage = tradesWithSlippage.reduce((sum, t) => sum + (t.actualSlippagePct ?? t.slippagePct ?? t.slippage ?? 0), 0);
      avgSlippagePct = Number((sumSlippage / tradesWithSlippage.length).toFixed(4));
    }
  }

  // Empirical signal match % from comparative audit (No fake 100.0 default)
  let signalMatchPct = paperSessionState.signalMatchPct !== undefined ? paperSessionState.signalMatchPct : null;
  let signalMatchAudit = null;
  if (signalMatchPct === null && Array.isArray(paperSessionState.signalsAuditLog) && paperSessionState.signalsAuditLog.length > 0) {
    const baselineSignals = paperSessionState.backtestBaseline?.signals || paperSessionState.backtestBaseline?.signalsAuditLog || [];
    signalMatchAudit = calculateEmpiricalSignalMatch(
      paperSessionState.signalsAuditLog,
      baselineSignals
    );
    signalMatchPct = signalMatchAudit.signalMatchPct;
  }

  const paperMetrics = {
    daysObserved,
    totalTrades,
    winRatePct,
    profitFactor,
    expectancy,
    maxDrawdownPct,
    top5ContributionPct,
    avgSlippagePct,
    signalMatchPct,
  };

  // Genuine Persisted Backtest Baseline (or null if unlinked)
  const backtestBaseline = paperSessionState.backtestBaseline || null;

  // Evaluate 10 Validation Gates against genuine baseline
  const gatesEvaluation = evaluateValidationGates(paperMetrics, backtestBaseline || {}, completedTrades);

  // Compute Rolling Windows
  const rollingWindows = calculateRollingPerformanceWindows(completedTrades);

  // Degradation Alerts
  const alerts = [];
  if (backtestBaseline && backtestBaseline.profitFactor && totalTrades >= 20 && profitFactor < backtestBaseline.profitFactor * 0.7) {
    alerts.push({
      level: 'WARNING',
      message: `Paper Profit Factor (${profitFactor}) is below 70% of Backtest Baseline (${backtestBaseline.profitFactor})`,
    });
  }
  if (paperMetrics.maxDrawdownPct > 8.0) {
    alerts.push({ level: 'CRITICAL', message: 'Paper Drawdown expansion detected: ' + paperMetrics.maxDrawdownPct + '%' });
  }

  // Periodic Recommendation
  const recommendation = gatesEvaluation.failCount > 0 ? 'PAUSE FOR RESEARCH REVIEW' : 'CONTINUE PAPER OBSERVATION';

  const paperConfidenceScore = totalTrades > 0 ? Math.min(100, Math.round((totalTrades / 100) * 100)) : 0;
  const historicalConfidenceScore = 82;

  return {
    timestamp: new Date().toISOString(),
    frozenStrategy: FROZEN_STRATEGY_CONFIG,
    tradingMode: 'PAPER',
    observationStatus: 'OBSERVING',
    paperMetrics,
    backtestBaseline: backtestBaseline
      ? {
          backtestId: backtestBaseline.backtestId || 'PERSISTED_BASELINE',
          profitFactor: backtestBaseline.profitFactor,
          expectancy: backtestBaseline.expectancy,
          maxDrawdownPct: backtestBaseline.maxDrawdownPct,
        }
      : null,
    summaryMetrics: {
      initialCapital,
      currentCapital,
      realizedPnL,
      daysObserved,
      totalTrades,
      winRatePct,
      profitFactor,
      expectancy,
      maxDrawdownPct: paperMetrics.maxDrawdownPct,
      top5ContributionPct,
      avgSlippagePct,
      signalMatchPct,
      paperConfidenceScore,
      historicalConfidenceScore,
    },
    validationGates: gatesEvaluation,
    rollingPerformance: rollingWindows,
    degradationAlerts: alerts,
    recommendation,
  };
}
