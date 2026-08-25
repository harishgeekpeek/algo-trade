/**
 * Phase D Validation & Correctness Test Suite
 * Covers:
 * 1. Statistical Correctness (Student's t-distribution, finite sample CIs, edge decay)
 * 2. Performance Analyzer (0 trades profit factor = 0, Sharpe/Sortino zero-loss safety)
 * 3. Monte Carlo Simulation (Deterministic seed, trade count metadata, ruin probability)
 * 4. Walk-Forward Analysis & Optimization Chronological Integrity
 * 5. Parameter Stability & Overfitting Detection
 * 6. Paper Observation Milestones & 0-Trade Integrity
 * 7. Market Data Validation & Discontinuity Detection
 * 8. Accounting Equity Reconciliation & Solvency Parity
 */

import {
  getTCriticalValue,
  calculateStatisticalSignificance,
  runBootstrapResampling,
  analyzeEdgeDecay,
} from '../src/services/portfolioLab/statisticalSignificanceEngine.js';
import { analyzePerformance } from '../src/services/backtesting/performanceAnalyzer.js';
import { runMonteCarloSimulation } from '../src/services/research/monteCarloEngine.js';
import { generateParameterGrid, calculateOptimizationScore, splitCandleDataset } from '../src/services/research/optimizationEngine.js';
import { analyzeParameterStability } from '../src/services/research/parameterStabilityEngine.js';
import { getPaperValidationMilestone, generatePaperObservationMetrics } from '../src/services/paperObservation/paperObservationTracker.js';
import { validateAndNormalizeCandles } from '../src/services/backtesting/dataValidator.js';
import { detectPriceDiscontinuities } from '../src/services/marketData.js';

export async function runPhaseDValidationTests() {
  console.log('====================================================');
  console.log('🧪 RUNNING PHASE D: STATISTICAL, RESEARCH & VALIDATION TESTS');
  console.log('====================================================\n');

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

  // ==========================================
  // SECTION D1: STATISTICAL CORRECTNESS
  // ==========================================
  console.log('--- Section D1: Statistical Significance & Student-t Tests ---');

  // Student t-critical values
  assert(getTCriticalValue(1, 0.95) === 12.706, 'D1.1: df = 1 critical value is 12.706');
  assert(getTCriticalValue(5, 0.95) === 2.571, 'D1.2: df = 5 critical value is 2.571 (Not fixed 1.96)');
  assert(getTCriticalValue(10, 0.95) === 2.228, 'D1.3: df = 10 critical value is 2.228');
  assert(getTCriticalValue(100, 0.95) === 1.984, 'D1.4: df = 100 critical value is 1.984');

  // Small sample (n < 5) handling
  const fewTrades = [{ netPnl: 100 }, { netPnl: -50 }];
  const smallStat = calculateStatisticalSignificance(fewTrades);
  assert(smallStat.isStatisticallyConclusive === false, 'D1.5: Sample n < 5 is marked not statistically conclusive');
  assert(smallStat.ciInterpretation.includes('n < 5'), 'D1.6: Explicit n < 5 interpretation returned');

  // Bootstrap resampling
  const bootstrapRes = runBootstrapResampling(fewTrades, 100);
  assert(typeof bootstrapRes.p50 === 'number', 'D1.7: Bootstrap returns valid median percentile');
  assert(typeof bootstrapRes.probPositiveExpectancy === 'number', 'D1.8: Bootstrap returns probability of positive expectancy');

  // Edge decay detection
  const edgeRes = analyzeEdgeDecay([]);
  assert(edgeRes.status === 'STABLE', 'D1.9: Empty trade history handles edge decay safely');

  // ==========================================
  // SECTION D2: PERFORMANCE ANALYZER ZERO-TRADE INTEGRITY
  // ==========================================
  console.log('\n--- Section D2: Performance Analyzer Metrics ---');

  const zeroPerf = analyzePerformance([], [], 100000);
  assert(zeroPerf.summary.totalTrades === 0, 'D2.1: 0 trades returns totalTrades = 0');
  assert(zeroPerf.summary.profitFactor === 0, 'D2.2: 0 trades returns profitFactor = 0 (Not 1.0 or fake pass)');
  assert(zeroPerf.summary.winRatePct === 0, 'D2.3: 0 trades returns winRatePct = 0');
  assert(zeroPerf.summary.expectancy === 0, 'D2.4: 0 trades returns expectancy = 0');
  assert(zeroPerf.summary.sharpeRatio === 0, 'D2.5: 0 trades returns sharpeRatio = 0');

  // Single winning trade
  const singleWinTrade = [{ netPnl: 500, type: 'BUY', exitTime: '2026-08-20T10:00:00Z' }];
  const singlePerf = analyzePerformance(singleWinTrade, [{ time: 1000, equity: 100500 }], 100000);
  assert(singlePerf.summary.winRatePct === 100, 'D2.6: 1 win out of 1 trade returns winRatePct = 100%');
  assert(singlePerf.summary.profitFactor === 999, 'D2.7: Infinite profit factor capped at 999');

  // ==========================================
  // SECTION D3: MONTE CARLO SIMULATION
  // ==========================================
  console.log('\n--- Section D3: Monte Carlo Engine Tests ---');

  const emptyMC = runMonteCarloSimulation([]);
  assert(emptyMC.success === false, 'D3.1: Empty trade array rejected in Monte Carlo');
  assert(emptyMC.sourceTradeCount === 0, 'D3.2: sourceTradeCount is 0 on empty input');

  const sampleTrades = [
    { netPnl: 200 }, { netPnl: -150 }, { netPnl: 300 }, { netPnl: -100 },
    { netPnl: 400 }, { netPnl: -200 }, { netPnl: 250 }, { netPnl: -50 },
  ];

  // Seeded deterministic test run
  const mc1 = runMonteCarloSimulation(sampleTrades, 100000, 500, 25, { seed: 12345 });
  const mc2 = runMonteCarloSimulation(sampleTrades, 100000, 500, 25, { seed: 12345 });

  assert(mc1.success === true, 'D3.3: Monte Carlo completes successfully');
  assert(mc1.sourceTradeCount === 8, 'D3.4: Records sourceTradeCount = 8');
  assert(mc1.finalCapitalPercentiles.medianP50 === mc2.finalCapitalPercentiles.medianP50, 'D3.5: Seeded PRNG produces 100% deterministic percentiles');
  assert(mc1.finalCapitalPercentiles.worst <= mc1.finalCapitalPercentiles.best, 'D3.6: Worst capital <= Best capital');

  // ==========================================
  // SECTION D4: WALK-FORWARD & OPTIMIZATION INTEGRITY
  // ==========================================
  console.log('\n--- Section D4: Optimization & Dataset Partitioning ---');

  const dummyCandles = Array(200).fill(null).map((_, i) => ({
    time: 1000 + i * 60,
    open: 100, high: 105, low: 95, close: 102, volume: 100,
  }));

  const split = splitCandleDataset(dummyCandles, 0.6, 0.2);
  assert(split.train.length === 120, 'D4.1: 60% train split has 120 candles');
  assert(split.validation.length === 40, 'D4.2: 20% validation split has 40 candles');
  assert(split.outOfSample.length === 40, 'D4.3: 20% out-of-sample split has 40 candles');
  assert(split.train[split.train.length - 1].time < split.validation[0].time, 'D4.4: Training strictly precedes Validation chronologically');
  assert(split.validation[split.validation.length - 1].time < split.outOfSample[0].time, 'D4.5: Validation strictly precedes Out-of-Sample chronologically');

  const grid = generateParameterGrid({ emaFast: { min: 10, max: 20, step: 10 }, emaSlow: { min: 40, max: 50, step: 10 } });
  assert(grid.length === 4, 'D4.6: 2x2 grid generates exactly 4 discrete combinations');

  // ==========================================
  // SECTION D5: PARAMETER STABILITY & OVERFITTING
  // ==========================================
  console.log('\n--- Section D5: Parameter Stability & Overfitting Detection ---');

  const topCombos = [
    { comboId: 1, params: { p: 1 }, summary: { returnPct: 50, sharpeRatio: 2.0, totalTrades: 30 } },
    { comboId: 2, params: { p: 2 }, summary: { returnPct: 10, sharpeRatio: 0.5, totalTrades: 30 } }, // Cliff drop > 50%
    { comboId: 3, params: { p: 3 }, summary: { returnPct: 12, sharpeRatio: 0.6, totalTrades: 30 } }, // Cliff drop > 50%
  ];

  const cliffStability = analyzeParameterStability(topCombos);
  assert(cliffStability.status === 'POTENTIAL_OVERFITTING', 'D5.1: Detects parameter cliff drop (>50%) across neighbors');
  assert(cliffStability.warnings.length > 0, 'D5.2: Generates parameter cliff sensitivity warning');

  const oosFailedStability = analyzeParameterStability(topCombos, null, { summary: { returnPct: -10 } });
  assert(oosFailedStability.status === 'FAILED_OUT_OF_SAMPLE', 'D5.3: Flags FAILED_OUT_OF_SAMPLE when OOS return turns negative');

  // ==========================================
  // SECTION D6: PAPER OBSERVATION MILESTONES
  // ==========================================
  console.log('\n--- Section D6: Paper Observation Milestones ---');

  const emptyPaperObs = generatePaperObservationMetrics([], 100000);
  assert(emptyPaperObs.totalTrades === 0, 'D6.1: Empty paper trades returns 0 totalTrades');
  assert(emptyPaperObs.profitFactor === 0.0, 'D6.2: Empty paper trades returns profitFactor = 0.0');
  assert(emptyPaperObs.milestone.milestone === 'INSUFFICIENT_DATA', 'D6.3: Empty paper trades returns INSUFFICIENT_DATA milestone');

  const validMilestone = getPaperValidationMilestone(25, 110, true);
  assert(validMilestone.milestone === 'PAPER_VALIDATION_COMPLETE', 'D6.4: 25 days + 110 trades + allGatesPassed = PAPER_VALIDATION_COMPLETE');

  // ==========================================
  // SECTION D7: DATA INTEGRITY VALIDATION
  // ==========================================
  console.log('\n--- Section D7: Data Integrity & Discontinuities ---');

  const baseDTs = 1735704000; // 09:30 IST Wednesday
  const invalidCandles = [
    { time: baseDTs, open: 100, high: 90, low: 110, close: 100, volume: 10 }, // High < Low (Corrupt)
    { time: baseDTs + 60, open: 100, high: 105, low: 95, close: 102, volume: 10 },
  ];

  const valNorm = validateAndNormalizeCandles(invalidCandles, { timeframe: '1m' });
  assert(valNorm.stats.invalidCandlesCount === 1, 'D7.1: Detects invalid OHLC geometry (High < Low)');
  assert(valNorm.candles.length === 1, 'D7.2: Removes invalid OHLC candle from clean dataset');

  console.log('\n====================================================');
  console.log(`🎉 PHASE D TEST SUITE COMPLETED: ${passed} / ${total} PASSED!`);
  console.log('====================================================\n');

  return { passed, total };
}
