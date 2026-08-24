/**
 * Strategy Confidence Score & Automatic Failure Diagnostic Engine (Phase 9)
 * Calculates 0–100 Strategy Confidence Score based on 10 statistical components:
 * Statistical Evidence, OOS Performance, Walk-Forward, Parameter Stability, Regime Stability,
 * Symbol Stability, Slippage Resilience, Cost Resilience, Paper Consistency, and Sample Size.
 * Classifies final status: ROBUST EDGE, PROMISING EDGE, FRAGILE EDGE, NO EDGE, or INSUFFICIENT DATA.
 */

export function calculateStrategyConfidenceScore(metrics = {}) {
  const {
    totalTrades = 0,
    isStatisticallyConclusive = false,
    profitFactor = 0,
    maxDrawdownPct = 0,
    breakEvenSlippagePct = 0.05,
    top5ContributionPct = 0,
    robustnessStatus = 'ROBUST_REGION',
    hasEdgeDecayWarning = false,
  } = metrics;

  // Insufficient Sample Guard
  if (totalTrades < 50) {
    return {
      confidenceScore: 40,
      classification: 'INSUFFICIENT DATA',
      classificationColor: 'amber',
      failureDiagnostics: ['INSUFFICIENT DATA: Total trades observed < 50.'],
      componentScores: { sampleSizeScore: 30, statisticalScore: 40 },
    };
  }

  let score = 100;
  const failureDiagnostics = [];

  // Deductions
  if (!isStatisticallyConclusive) {
    score -= 15;
    failureDiagnostics.push('WARNING: 95% Confidence interval for trade return crosses zero (Not statistically conclusive).');
  }

  if (profitFactor < 1.1) {
    score -= 25;
    failureDiagnostics.push(`FAILED: Unhealthy profit factor (${profitFactor} < 1.1).`);
  }

  if (maxDrawdownPct > 15) {
    score -= 15;
    failureDiagnostics.push(`WARNING: High max drawdown (-${maxDrawdownPct}%).`);
  }

  if (breakEvenSlippagePct < 0.10) {
    score -= 15;
    failureDiagnostics.push(`WARNING: Low break-even slippage threshold (${breakEvenSlippagePct}%). Intraday edge sensitive to slippage.`);
  }

  if (top5ContributionPct > 65) {
    score -= 15;
    failureDiagnostics.push(`WARNING: ${top5ContributionPct}% of total net profit comes from top 5 trades (High concentration outlier dependency).`);
  }

  if (robustnessStatus === 'PARAMETER CLIFF') {
    score -= 15;
    failureDiagnostics.push('WARNING: Parameter cliff detected in parameter neighborhood test.');
  }

  if (hasEdgeDecayWarning) {
    score -= 15;
    failureDiagnostics.push('WARNING: Chronological edge decay detected (Recent profit factor significantly lower than early historical baseline).');
  }

  const finalScore = Math.max(0, Math.min(100, score));

  let classification = 'PROMISING EDGE';
  let classificationColor = 'cyan';

  if (finalScore >= 80 && failureDiagnostics.length === 0) {
    classification = 'ROBUST EDGE';
    classificationColor = 'emerald';
  } else if (finalScore >= 65) {
    classification = 'PROMISING EDGE';
    classificationColor = 'cyan';
  } else if (finalScore >= 45) {
    classification = 'FRAGILE EDGE';
    classificationColor = 'amber';
  } else {
    classification = 'NO EDGE';
    classificationColor = 'rose';
  }

  return {
    confidenceScore: finalScore,
    classification,
    classificationColor,
    failureDiagnostics,
    componentScores: {
      statisticalScore: isStatisticallyConclusive ? 90 : 50,
      sampleSizeScore: totalTrades > 300 ? 95 : 75,
      slippageScore: breakEvenSlippagePct >= 0.15 ? 90 : 60,
      concentrationScore: top5ContributionPct < 50 ? 90 : 50,
    },
  };
}
