/**
 * Monte Carlo Simulation Engine Module (Phase 5)
 * Shuffles completed trade sequence (default: 10,000 iterations) while preserving
 * empirical trade distribution to calculate final capital percentiles (5th, 25th, 50th, 75th, 95th),
 * maximum drawdown distribution, probability of loss, and risk of ruin.
 */

export function runMonteCarloSimulation(trades = [], initialCapital = 100000, numSimulations = 10000, maxAcceptableDrawdownPct = 25, options = {}) {
  if (!trades || trades.length === 0) {
    return {
      success: false,
      error: 'No trades available to run Monte Carlo simulation.',
      sourceTradeCount: 0,
    };
  }

  const pnlList = trades.map((t) => t.netPnl || 0);
  const finalCapitals = [];
  const maxDrawdowns = [];
  let lossCount = 0;
  let ruinCount = 0;

  // Optional deterministic PRNG for test repeatability
  let seedVal = typeof options.seed === 'number' ? options.seed : null;
  const randomFunc = seedVal !== null
    ? () => {
        seedVal = (seedVal * 9301 + 49297) % 233280;
        return seedVal / 233280;
      }
    : Math.random;

  for (let sim = 0; sim < numSimulations; sim++) {
    // Fisher-Yates trade sequence shuffle
    const shuffled = [...pnlList];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(randomFunc() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    let cap = initialCapital;
    let peak = initialCapital;
    let maxDD = 0;
    let isRuined = false;

    for (let k = 0; k < shuffled.length; k++) {
      cap += shuffled[k];
      if (cap > peak) peak = cap;
      const dd = peak > 0 ? ((peak - cap) / peak) * 100 : 0;
      if (dd > maxDD) maxDD = dd;
      if (dd >= maxAcceptableDrawdownPct) isRuined = true;
    }

    finalCapitals.push(cap);
    maxDrawdowns.push(maxDD);

    if (cap < initialCapital) lossCount++;
    if (isRuined) ruinCount++;
  }

  // Sort results for percentiles
  finalCapitals.sort((a, b) => a - b);
  maxDrawdowns.sort((a, b) => a - b);

  const getPercentile = (arr, p) => arr[Math.floor((p / 100) * arr.length)] || arr[0];

  return {
    success: true,
    numSimulations,
    sourceTradeCount: trades.length,
    initialCapital,
    finalCapitalPercentiles: {
      p5: Number(getPercentile(finalCapitals, 5).toFixed(2)),
      p25: Number(getPercentile(finalCapitals, 25).toFixed(2)),
      medianP50: Number(getPercentile(finalCapitals, 50).toFixed(2)),
      p75: Number(getPercentile(finalCapitals, 75).toFixed(2)),
      p95: Number(getPercentile(finalCapitals, 95).toFixed(2)),
      worst: Number(finalCapitals[0].toFixed(2)),
      best: Number(finalCapitals[finalCapitals.length - 1].toFixed(2)),
    },
    maxDrawdownPercentiles: {
      p5: Number(getPercentile(maxDrawdowns, 5).toFixed(2)),
      medianP50: Number(getPercentile(maxDrawdowns, 50).toFixed(2)),
      p95: Number(getPercentile(maxDrawdowns, 95).toFixed(2)),
      worst: Number(maxDrawdowns[maxDrawdowns.length - 1].toFixed(2)),
    },
    probabilityOfLossPct: Number(((lossCount / numSimulations) * 100).toFixed(2)),
    riskOfRuinPct: Number(((ruinCount / numSimulations) * 100).toFixed(2)),
    maxAcceptableDrawdownPct,
  };
}
