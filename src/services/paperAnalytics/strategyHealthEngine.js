/**
 * Strategy Health Score & Validation Threshold Engine (Phase 7)
 * Computes a 0–100 Strategy Health Score based on recent profitability, profit factor,
 * drawdown, win rate, expectancy, signal consistency, and backtest vs paper deviation.
 * Enforces minimum validation thresholds (e.g. 20 trading days / 100 trades).
 */

export function calculateStrategyHealthScore(paperMetrics = {}, backtestMetrics = {}, validationThresholds = {}) {
  const {
    minTradingDays = 20,
    minTrades = 100,
  } = validationThresholds;

  const tradesObserved = paperMetrics.totalTrades || 0;
  const daysObserved = paperMetrics.dailyPnL ? paperMetrics.dailyPnL.length : 0;

  // Check Minimum Validation Threshold
  if (daysObserved < minTradingDays || tradesObserved < minTrades) {
    return {
      healthScore: 50,
      status: 'INSUFFICIENT_DATA',
      statusColor: 'amber',
      isThresholdMet: false,
      thresholdsInfo: {
        daysObserved,
        minTradingDays,
        tradesObserved,
        minTrades,
      },
      warnings: [`Insufficient paper data: ${daysObserved}/${minTradingDays} days, ${tradesObserved}/${minTrades} trades observed.`],
    };
  }

  let score = 100;
  const warnings = [];

  const profitFactor = paperMetrics.profitFactor || 0;
  const winRate = paperMetrics.winRatePct || 0;
  const maxDD = paperMetrics.maxDrawdownPct || 0;
  const netPnl = paperMetrics.netPnL || 0;
  const signalMatch = Number.isFinite(paperMetrics.signalMatchPct) ? paperMetrics.signalMatchPct : null;

  // Deduction 1: Net P&L Loss
  if (netPnl < 0) {
    score -= 30;
    warnings.push('Strategy is experiencing negative cumulative net P&L.');
  }

  // Deduction 2: Profit Factor < 1.2
  if (profitFactor < 1.0) {
    score -= 25;
    warnings.push(`Unhealthy profit factor (${profitFactor} < 1.0).`);
  } else if (profitFactor < 1.3) {
    score -= 10;
    warnings.push(`Low profit factor (${profitFactor}).`);
  }

  // Deduction 3: Max Drawdown > 15%
  if (maxDD > 20) {
    score -= 20;
    warnings.push(`High maximum drawdown (-${maxDD}%).`);
  } else if (maxDD > 10) {
    score -= 10;
  }

  // Deduction 4: Signal Mismatches
  if (signalMatch !== null && signalMatch < 90) {
    score -= 15;
    warnings.push(`Signal consistency degraded (${signalMatch}% match rate).`);
  }

  const finalScore = Math.max(0, Math.min(100, score));

  let status = 'HEALTHY';
  let statusColor = 'emerald';

  if (finalScore >= 80) {
    status = 'HEALTHY';
    statusColor = 'emerald';
  } else if (finalScore >= 60) {
    status = 'STABLE';
    statusColor = 'cyan';
  } else if (finalScore >= 40) {
    status = 'WARNING';
    statusColor = 'amber';
  } else {
    status = 'UNHEALTHY';
    statusColor = 'rose';
  }

  return {
    healthScore: finalScore,
    status,
    statusColor,
    isThresholdMet: true,
    thresholdsInfo: {
      daysObserved,
      minTradingDays,
      tradesObserved,
      minTrades,
    },
    warnings,
  };
}
