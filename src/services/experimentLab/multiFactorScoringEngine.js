/**
 * Multi-Factor Risk-Adjusted Strategy Scoring & Scorecard Classifier (Phase 8)
 * Computes multi-factor scores (Overall Score, Risk Score, Consistency Score, Robustness Score, Paper Score)
 * and classifies final strategy status: ROBUST, PROMISING, FRAGILE, or INSUFFICIENT DATA.
 */

export function calculateMultiFactorScore(metrics = {}, config = {}) {
  const {
    profitFactorWeight = 0.25,
    sharpeWeight = 0.25,
    drawdownWeight = 0.20,
    consistencyWeight = 0.15,
    robustnessWeight = 0.15,
  } = config;

  const totalTrades = metrics.totalTrades || 0;
  const daysObserved = metrics.daysObserved || 0;

  // Minimum Data Guard
  if (totalTrades < 50 || daysObserved < 10) {
    return {
      overallScore: 40,
      riskScore: 40,
      consistencyScore: 40,
      robustnessScore: 40,
      paperScore: 40,
      classification: 'INSUFFICIENT_DATA',
      classificationColor: 'amber',
      isRobust: false,
    };
  }

  const pf = metrics.profitFactor || 0;
  const sharpe = metrics.sharpeRatio || 0;
  const maxDD = metrics.maxDrawdownPct || 0;
  const winRate = metrics.winRatePct || 0;
  const isOutlierDependent = metrics.isOutlierDependent || false;
  const isFragileRegion = metrics.robustnessStatus === 'FRAGILE_REGION';

  // Component Scores (0 to 100)
  const pfScore = Math.min(100, Math.max(0, (pf / 2.0) * 100));
  const sharpeScore = Math.min(100, Math.max(0, (sharpe / 2.5) * 100));
  const ddScore = Math.min(100, Math.max(0, 100 - maxDD * 4));
  const consistencyScore = Math.min(100, Math.max(0, winRate * 1.5));
  const robustnessScore = isFragileRegion ? 30 : isOutlierDependent ? 45 : 85;

  const overallScore = Number(
    (
      pfScore * profitFactorWeight +
      sharpeScore * sharpeWeight +
      ddScore * drawdownWeight +
      consistencyScore * consistencyWeight +
      robustnessScore * robustnessWeight
    ).toFixed(1)
  );

  let classification = 'PROMISING';
  let classificationColor = 'cyan';

  if (overallScore >= 80 && !isOutlierDependent && !isFragileRegion && maxDD < 12.0) {
    classification = 'ROBUST';
    classificationColor = 'emerald';
  } else if (overallScore >= 65) {
    classification = 'PROMISING';
    classificationColor = 'cyan';
  } else {
    classification = 'FRAGILE';
    classificationColor = 'rose';
  }

  return {
    overallScore,
    riskScore: Number(ddScore.toFixed(1)),
    consistencyScore: Number(consistencyScore.toFixed(1)),
    robustnessScore: Number(robustnessScore.toFixed(1)),
    paperScore: Number(pfScore.toFixed(1)),
    classification,
    classificationColor,
    isRobust: classification === 'ROBUST',
  };
}
