/**
 * Parameter Stability & Overfitting Detector Module (Phase 5)
 * Inspects parameter neighborhood performance around the optimal parameter combination,
 * checks for sharp performance cliffs, and assigns an objective Overfitting Status:
 * - ROBUST
 * - CAUTION
 * - POTENTIAL_OVERFITTING
 * - FAILED_OUT_OF_SAMPLE
 */

export function analyzeParameterStability(topCombos = [], validationResult = null, oosResult = null) {
  if (!topCombos || topCombos.length === 0) {
    return {
      status: 'FAILED_OUT_OF_SAMPLE',
      confidenceScore: 0,
      warnings: ['No valid parameter combinations evaluated.'],
    };
  }

  const bestCombo = topCombos[0];
  const bestReturn = bestCombo.summary.returnPct;
  const warnings = [];

  // Check 1: Neighboring Parameter Variation (Drop > 50% = Cliff)
  const neighbors = topCombos.slice(1, 6);
  let neighborSum = 0;
  let cliffCount = 0;

  neighbors.forEach((n) => {
    neighborSum += n.summary.returnPct;
    if (bestReturn > 0 && n.summary.returnPct < bestReturn * 0.5) {
      cliffCount++;
    }
  });

  const avgNeighborReturn = neighbors.length > 0 ? neighborSum / neighbors.length : bestReturn;

  if (cliffCount >= 2) {
    warnings.push('Extreme parameter sensitivity: Neighboring parameter values show >50% performance drop.');
  }

  // Check 2: Low Trade Count Warning
  if (bestCombo.summary.totalTrades < 10) {
    warnings.push(`Low trade count (${bestCombo.summary.totalTrades} trades) increases statistical error margin.`);
  }

  // Check 3: Out-of-Sample Performance Degradation
  let isOosFailed = false;
  if (oosResult && oosResult.summary) {
    const oosReturn = oosResult.summary.returnPct;
    if (bestReturn > 0 && oosReturn < 0) {
      isOosFailed = true;
      warnings.push(`Out-of-sample failure: In-sample return (+${bestReturn}%) turned negative (${oosReturn}%) out-of-sample.`);
    } else if (bestReturn > 0 && oosReturn < bestReturn * 0.3) {
      warnings.push(`Severe out-of-sample degradation: In-sample (+${bestReturn}%) vs Out-of-sample (+${oosReturn}%).`);
    }
  }

  // Status Assignment
  let status = 'ROBUST';
  if (isOosFailed) {
    status = 'FAILED_OUT_OF_SAMPLE';
  } else if (cliffCount >= 2 || warnings.length >= 2) {
    status = 'POTENTIAL_OVERFITTING';
  } else if (warnings.length === 1) {
    status = 'CAUTION';
  }

  const confidenceScore = Math.max(0, Math.min(100, Math.round(100 - warnings.length * 25 - cliffCount * 15)));

  return {
    status,
    confidenceScore,
    warnings,
    bestReturnPct: bestReturn,
    avgNeighborReturnPct: Number(avgNeighborReturn.toFixed(2)),
    parameterNeighbors: topCombos.slice(0, 5).map((c) => ({
      comboId: c.comboId,
      params: c.params,
      returnPct: c.summary.returnPct,
      sharpeRatio: c.summary.sharpeRatio,
      totalTrades: c.summary.totalTrades,
    })),
  };
}
