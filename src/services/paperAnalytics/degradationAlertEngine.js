/**
 * Performance Degradation & Analytics Alert Engine (Phase 7)
 * Detects divergence between recent live paper performance and historical backtest expectations.
 * Generates non-trading analytics alerts:
 * - PROFIT_FACTOR_WARNING
 * - MAX_DRAWDOWN_WARNING
 * - NEGATIVE_EXPECTANCY
 * - BACKTEST_PAPER_DIVERGENCE
 * - SIGNAL_MISMATCH
 * - STRATEGY_UNHEALTHY
 */

export function detectPerformanceDegradation(paperMetrics = {}, backtestMetrics = {}) {
  const alerts = [];

  const paperPF = paperMetrics.profitFactor || 0;
  const backtestPF = backtestMetrics.profitFactor || 0;

  // Alert 1: Profit Factor Drop
  if (backtestPF > 0 && paperPF < backtestPF * 0.6) {
    alerts.push({
      type: 'PROFIT_FACTOR_WARNING',
      severity: 'HIGH',
      message: `Paper Profit Factor (${paperPF}) dropped significantly below historical backtest expectation (${backtestPF}).`,
    });
  }

  // Alert 2: Max Drawdown Warning
  const paperDD = paperMetrics.maxDrawdownPct || 0;
  const backtestDD = backtestMetrics.maxDrawdownPct || 0;
  if (paperDD > Math.max(15, backtestDD * 1.5)) {
    alerts.push({
      type: 'MAX_DRAWDOWN_WARNING',
      severity: 'CRITICAL',
      message: `Paper Max Drawdown (-${paperDD}%) exceeded historical backtest drawdown range (-${backtestDD}%).`,
    });
  }

  // Alert 3: Negative Expectancy
  const expectancy = paperMetrics.expectancy || 0;
  if (expectancy < 0) {
    alerts.push({
      type: 'NEGATIVE_EXPECTANCY',
      severity: 'HIGH',
      message: `Paper trading expectancy is negative (₹${expectancy} per trade).`,
    });
  }

  // Alert 4: Backtest vs Paper P&L Divergence
  const pnlDiffPct = paperMetrics.pnlDifferencePct || 0;
  if (pnlDiffPct > 20) {
    alerts.push({
      type: 'BACKTEST_PAPER_DIVERGENCE',
      severity: 'MEDIUM',
      message: `Paper net P&L diverged by ${pnlDiffPct}% from backtest expectations.`,
    });
  }

  // Alert 5: Signal Mismatch Rate
  const signalMatch = Number.isFinite(paperMetrics.signalMatchPct) ? paperMetrics.signalMatchPct : null;
  if (signalMatch !== null && signalMatch < 95) {
    alerts.push({
      type: 'SIGNAL_MISMATCH',
      severity: 'MEDIUM',
      message: `Signal mismatch detected (${(100 - signalMatch).toFixed(1)}% mismatch rate).`,
    });
  }

  return {
    hasAlerts: alerts.length > 0,
    alertsCount: alerts.length,
    alerts,
  };
}
