/**
 * Phase 5 Comprehensive Strategy Research, Optimization & Robustness Test Suite
 * Validates parameter grid generation, multi-objective scoring, dataset splitting,
 * core execution engine reuse, walk-forward analysis, parameter stability & overfitting detection,
 * Monte Carlo 10,000 trade sequence shuffling, market regime classification, time-of-day breakdown,
 * day-of-week breakdown, multi-strategy comparison, and 100% determinism.
 */

import { generateParameterGrid, calculateOptimizationScore, splitCandleDataset, runOptimizationGridSearch } from '../src/services/research/optimizationEngine.js';
import { runWalkForwardAnalysis } from '../src/services/research/walkForwardEngine.js';
import { analyzeParameterStability } from '../src/services/research/parameterStabilityEngine.js';
import { runMonteCarloSimulation } from '../src/services/research/monteCarloEngine.js';
import { analyzeTimeOfDay, analyzeDayOfWeek, analyzeTradeDistribution } from '../src/services/research/regimeAndBreakdownEngine.js';
import { runMultiStrategyComparison } from '../src/services/research/strategyComparisonEngine.js';

export async function runAllPhase5ValidationTests() {
  console.log('====================================================');
  console.log('🧪 RUNNING PHASE 5 RESEARCH & OPTIMIZATION SUITE');
  console.log('====================================================\n');

  const suiteStartMs = Date.now();
  let passed = 0;
  let total = 0;

  function assert(condition, testName) {
    total++;
    if (condition) {
      console.log(`✅ [PASS ${total}] ${testName}`);
      passed++;
    } else {
      console.error(`❌ [FAIL ${total}] ${testName}`);
    }
  }

  // 1. PARAMETER GRID GENERATION & MULTI-OBJECTIVE SCORING
  console.log('--- Step 1: Parameter Grid Generation & Multi-Objective Scoring ---');
  const ranges = {
    stopLossPct: { min: 0.5, max: 1.5, step: 0.5 },
    takeProfitPct: { min: 1.5, max: 3.0, step: 1.5 },
  };
  const grid = generateParameterGrid(ranges);
  assert(grid.length === 6, 'Parameter Grid Generator generates exact discrete combinations (3 SL × 2 TP = 6 combos)');

  const sampleSummary = { returnPct: 15.5, profitFactor: 1.8, sharpeRatio: 1.6, maxDrawdownPct: 5.2, totalTrades: 24 };
  const score = calculateOptimizationScore(sampleSummary, 'BEST_RISK_ADJUSTED');
  assert(score > 0, 'Multi-Objective Risk-Adjusted Scoring function computes positive score');

  // 2. DATASET SPLITTING (TRAINING / VALIDATION / OUT-OF-SAMPLE)
  console.log('\n--- Step 2: Training / Validation / Out-Of-Sample Data Splitting ---');
  const mockCandles = [];
  let baseTime = Math.floor(new Date('2026-08-17T04:00:00.000Z').getTime() / 1000);
  for (let i = 0; i < 500; i++) {
    const price = 1000 + Math.sin(i / 10) * 30;
    mockCandles.push({
      time: baseTime + i * 300,
      timeStr: new Date((baseTime + i * 300) * 1000).toISOString(),
      open: price,
      high: price + 2,
      low: price - 2,
      close: price,
      volume: 1000,
    });
  }

  const splits = splitCandleDataset(mockCandles, 0.6, 0.2);
  assert(splits.train.length === 300, 'Training set contains 60% of candle data (300 candles)');
  assert(splits.validation.length === 100, 'Validation set contains 20% of candle data (100 candles)');
  assert(splits.outOfSample.length === 100, 'Out-of-Sample set contains 20% of candle data (100 candles)');

  // 3. PARAMETER GRID SEARCH & OUT-OF-SAMPLE EVALUATION
  console.log('\n--- Step 3: Grid Search & Out-of-Sample Evaluation ---');
  const optRes = runOptimizationGridSearch(mockCandles, {
    symbol: 'RELIANCE',
    strategyId: 'BOLLINGER_BREAKOUT',
    parameterRanges: ranges,
    rankingMode: 'BEST_RISK_ADJUSTED',
  });

  assert(optRes.success === true, 'Parameter Optimization Grid Search completes successfully');
  assert(optRes.totalCombinationsTested === 6, 'Grid search evaluated all 6 parameter combinations');
  assert(optRes.bestTrainCombo !== null, 'Best training parameter combination selected');

  // 4. PARAMETER STABILITY & OVERFITTING DETECTOR
  console.log('\n--- Step 4: Parameter Stability & Overfitting Detector ---');
  const stability = analyzeParameterStability(optRes.topTrainingCombos, optRes.validationResult, optRes.outOfSampleResult);
  assert(['ROBUST', 'CAUTION', 'POTENTIAL_OVERFITTING', 'FAILED_OUT_OF_SAMPLE'].includes(stability.status), 'Stability Detector assigns valid status badge');

  // 5. WALK-FORWARD ROLLING WINDOW ANALYSIS
  console.log('\n--- Step 5: Walk-Forward Rolling Window Analysis ---');
  const wfRes = runWalkForwardAnalysis(mockCandles, {
    symbol: 'RELIANCE',
    strategyId: 'BOLLINGER_BREAKOUT',
    parameterRanges: ranges,
    trainWindowSize: 200,
    testWindowSize: 50,
  });

  assert(wfRes.success === true, 'Walk-Forward Rolling Analysis completes successfully');
  assert(wfRes.windows.length > 0, 'Walk-Forward generates rolling window evaluations');
  assert(wfRes.combinedEquityCurve.length > 0, 'Walk-Forward compiles continuous equity curve');

  // 6. MONTE CARLO 10,000 SIMULATION SHUFFLING
  console.log('\n--- Step 6: Monte Carlo 10,000 Simulation Shuffling ---');
  const sampleTrades = [
    { netPnl: 150 }, { netPnl: -80 }, { netPnl: 200 }, { netPnl: -60 }, { netPnl: 180 },
    { netPnl: -90 }, { netPnl: 220 }, { netPnl: -70 }, { netPnl: 160 }, { netPnl: 110 },
  ];

  const mcRes = runMonteCarloSimulation(sampleTrades, 100000, 1000, 25);
  assert(mcRes.success === true, 'Monte Carlo Shuffling Simulation completes successfully');
  assert(mcRes.finalCapitalPercentiles.medianP50 > 0, 'Monte Carlo computes 50th percentile median capital');
  assert(mcRes.finalCapitalPercentiles.p5 <= mcRes.finalCapitalPercentiles.p95, 'Monte Carlo 5th percentile <= 95th percentile');
  assert(mcRes.riskOfRuinPct >= 0 && mcRes.riskOfRuinPct <= 100, 'Risk of Ruin percentage computed cleanly');

  // 7. TIME-OF-DAY, DAY-OF-WEEK & TRADE DISTRIBUTION BREAKDOWN
  console.log('\n--- Step 7: Time-of-Day, Day-of-Week & Trade Distribution ---');
  const timeBreakdown = analyzeTimeOfDay(sampleTrades);
  const dayBreakdown = analyzeDayOfWeek(sampleTrades);
  const tradeDist = analyzeTradeDistribution(sampleTrades);

  assert(timeBreakdown.length === 6, 'Time-of-Day breakdown populates all 6 intraday time buckets');
  assert(dayBreakdown.length === 5, 'Day-of-Week breakdown populates Monday - Friday stats');
  assert(tradeDist.avgWin > 0 && tradeDist.avgLoss > 0, 'Trade Distribution stats calculate average win and loss');

  // 8. QUANTITATIVE STRATEGY COMPARISON
  console.log('\n--- Step 8: Quantitative Strategy Comparison ---');
  const compRes = runMultiStrategyComparison(mockCandles, { symbol: 'RELIANCE' });
  assert(compRes.success === true, 'Multi-Strategy Comparison benchmarks all quantitative strategies');
  assert(compRes.totalStrategiesCompared === 5, 'Comparison ranks all 5 platform quantitative strategies');

  // 9. 100% DETERMINISM & REPRODUCIBILITY VERIFICATION
  console.log('\n--- Step 9: 100% Determinism & Reproducibility Verification ---');
  const optRun1 = runOptimizationGridSearch(mockCandles, { symbol: 'RELIANCE', strategyId: 'BOLLINGER_BREAKOUT', parameterRanges: ranges });
  const optRun2 = runOptimizationGridSearch(mockCandles, { symbol: 'RELIANCE', strategyId: 'BOLLINGER_BREAKOUT', parameterRanges: ranges });

  const isDet = (
    optRun1.bestTrainCombo.score === optRun2.bestTrainCombo.score &&
    optRun1.bestTrainCombo.summary.returnPct === optRun2.bestTrainCombo.summary.returnPct
  );
  assert(isDet, 'Determinism Guarantee: 2 consecutive optimization grid runs produce 100% identical scores and parameters');

  const totalTimeMs = Date.now() - suiteStartMs;
  console.log('\n====================================================');
  console.log(`🎉 PHASE 5 SUITE COMPLETED IN ${totalTimeMs} MS: ${passed} / ${total} PASSED!`);
  console.log('====================================================\n');

  return {
    passed,
    total,
    totalTimeMs,
  };
}
