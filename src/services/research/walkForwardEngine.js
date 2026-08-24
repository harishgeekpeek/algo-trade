/**
 * Walk-Forward Analysis Engine (Phase 5)
 * Executes rolling train/test window analysis over historical candle datasets,
 * optimizes parameters on in-sample train windows, tests on out-of-sample test windows,
 * and compiles a continuous Walk-Forward Equity Curve.
 */

import { runEventBacktest } from '../backtesting/eventBacktester.js';
import { runOptimizationGridSearch } from './optimizationEngine.js';
import { FROZEN_STRATEGY_CONFIG } from '../strategyEngine.js';

export function runWalkForwardAnalysis(candles = [], config = {}) {
  const {
    symbol = 'RELIANCE',
    strategyId = 'BOLLINGER_BREAKOUT',
    parameterRanges = {},
    rankingMode = 'BEST_RISK_ADJUSTED',
    trainWindowSize = 500, // Number of candles for training window
    testWindowSize = 100,  // Number of candles for testing window
    baseConfig = {},
  } = config;

  // SC-1.0 FROZEN STRATEGY PROTECTION
  if (strategyId === 'MULTI_CONFLUENCE' || config.strategyVersion === 'SC-1.0') {
    return {
      success: false,
      error: 'SC-1.0 (Smart Multi-Confluence) is a FROZEN baseline strategy with immutable fixed parameters (EMA 20/50, RSI 14, MACD 12/26/9, SL 0.8%, TP 2.0%). Parameter tuning and optimization are strictly prohibited on frozen strategies during evidence collection. Use experimental strategies (e.g. BOLLINGER_BREAKOUT, EMA_CROSSOVER) for parameter optimization.',
      isFrozenStrategy: true,
      frozenConfig: FROZEN_STRATEGY_CONFIG,
    };
  }

  if (candles.length < trainWindowSize + testWindowSize) {
    return { success: false, error: 'Insufficient candle data for Walk-Forward analysis.' };
  }

  const windows = [];
  let combinedEquityCurve = [{ time: candles[0].time, equity: baseConfig.initialCapital || 100000 }];
  let runningCapital = baseConfig.initialCapital || 100000;
  const allWalkForwardTrades = [];

  let startIdx = 0;
  let windowNumber = 1;

  while (startIdx + trainWindowSize + testWindowSize <= candles.length) {
    const trainEnd = startIdx + trainWindowSize;
    const testEnd = trainEnd + testWindowSize;

    const trainSlice = candles.slice(startIdx, trainEnd);
    const testSlice = candles.slice(trainEnd, testEnd);

    // Optimize on Training Window
    const optRes = runOptimizationGridSearch(trainSlice, {
      symbol,
      strategyId,
      parameterRanges,
      rankingMode,
      trainRatio: 0.8,
      valRatio: 0.2,
      baseConfig,
    });

    const selectedParams = optRes.bestTrainCombo ? optRes.bestTrainCombo.params : {};
    const runConfig = {
      ...baseConfig,
      symbol,
      strategyId,
      strategyParams: selectedParams,
      initialCapital: runningCapital,
      isIntradayMode: false,
    };

    // Evaluate on Out-of-Sample Test Window
    const testRes = runEventBacktest(testSlice, runConfig);

    if (testRes.success) {
      runningCapital = testRes.summary.finalCapital;
      allWalkForwardTrades.push(...testRes.trades);

      testRes.equityCurve.forEach((e) => {
        combinedEquityCurve.push({ time: e.time, equity: e.equity });
      });

      windows.push({
        windowNumber,
        trainPeriodStr: `${trainSlice[0].timeStr} to ${trainSlice[trainSlice.length - 1].timeStr}`,
        testPeriodStr: `${testSlice[0].timeStr} to ${testSlice[testSlice.length - 1].timeStr}`,
        selectedParams,
        trainReturnPct: optRes.bestTrainCombo ? optRes.bestTrainCombo.summary.returnPct : 0,
        testReturnPct: testRes.summary.returnPct,
        testTradesCount: testRes.trades.length,
        testWinRate: testRes.summary.winRate,
        testMaxDD: testRes.summary.maxDrawdownPct,
        testSharpe: testRes.summary.sharpeRatio,
      });
    }

    startIdx += testWindowSize; // Slide window forward
    windowNumber++;
  }

  const finalReturnPct = Number((((runningCapital - (baseConfig.initialCapital || 100000)) / (baseConfig.initialCapital || 100000)) * 100).toFixed(2));

  return {
    success: true,
    totalWindows: windows.length,
    windows,
    finalCapital: Number(runningCapital.toFixed(2)),
    finalReturnPct,
    totalWalkForwardTrades: allWalkForwardTrades.length,
    combinedEquityCurve,
  };
}
