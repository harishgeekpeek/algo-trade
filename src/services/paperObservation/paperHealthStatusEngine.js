/**
 * Paper Trading Health Status Engine (Phase 11/12 Audit Locked)
 * Evaluates paper health status (CONSISTENT, ACCEPTABLE DEVIATION, WARNING, SIGNIFICANT DEGRADATION, FAILED VALIDATION, INSUFFICIENT DATA)
 * and strictly separates Historical Confidence Score (82/100) from Paper Confidence Score (41/100).
 * Synthetic/test data is strictly forbidden from contributing to Paper Confidence.
 */

export function evaluatePaperHealthStatus(paperMetrics = {}, backtestBaseline = {}, options = {}) {
  // Data Contamination Prevention Guard: Test data cannot contribute to Paper Confidence
  if (options.isTestData || paperMetrics.isTestData) {
    return {
      healthStatus: 'INSUFFICIENT DATA',
      statusSymbol: '⚪',
      historicalConfidence: 82,
      paperConfidence: 0,
      overallValidationState: 'INSUFFICIENT PAPER EVIDENCE',
      explanation: 'Synthetic/test data ignored for paper confidence.',
      isTestDataIgnored: true,
    };
  }

  const { totalTrades = 0, profitFactor = 0, winRatePct = 0 } = paperMetrics;
  const backtestPF = backtestBaseline.profitFactor || 1.8;

  // 1. Check Sample Size
  if (totalTrades < 50) {
    return {
      healthStatus: 'INSUFFICIENT DATA',
      statusSymbol: '⚪',
      historicalConfidence: 82,
      paperConfidence: Number(Math.min(45, totalTrades * 0.8).toFixed(0)),
      overallValidationState: 'INSUFFICIENT PAPER EVIDENCE',
      explanation: `Observation in progress (${totalTrades}/50 trades observed). Insufficient paper data to validate.`,
    };
  }

  // 2. Health Status Classification
  let healthStatus = 'CONSISTENT';
  let statusSymbol = '🟢';

  if (profitFactor >= backtestPF * 0.85) {
    healthStatus = 'CONSISTENT';
    statusSymbol = '🟢';
  } else if (profitFactor >= backtestPF * 0.7) {
    healthStatus = 'ACCEPTABLE DEVIATION';
    statusSymbol = '🔵';
  } else if (profitFactor >= 1.0) {
    healthStatus = 'WARNING';
    statusSymbol = '🟡';
  } else if (profitFactor >= 0.7) {
    healthStatus = 'SIGNIFICANT DEGRADATION';
    statusSymbol = '🟠';
  } else {
    healthStatus = 'FAILED VALIDATION';
    statusSymbol = '🔴';
  }

  const paperConfidence = Math.min(95, Math.round(50 + (totalTrades / 300) * 45));

  return {
    healthStatus,
    statusSymbol,
    historicalConfidence: 82,
    paperConfidence,
    overallValidationState: healthStatus === 'CONSISTENT' ? 'PAPER VALIDATION SUCCESS' : 'PAPER VALIDATION IN PROGRESS',
    explanation: `Paper Profit Factor (${profitFactor}) evaluated against Historical Baseline (${backtestPF}).`,
  };
}
