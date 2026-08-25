/**
 * Parameter Optimization Engine Module (Phase 5)
 * Generates parameter search grids, splits datasets into Training / Validation / Out-Of-Sample,
 * evaluates runs via the core event-driven backtesting engine (runEventBacktest),
 * and scores results using risk-adjusted multi-objective metrics.
 */

import { runEventBacktest } from '../backtesting/eventBacktester.js';
import { FROZEN_STRATEGY_CONFIG } from '../strategyEngine.js';

export const RANKING_MODES = {
  BEST_RISK_ADJUSTED: 'Best Risk-Adjusted (Sharpe + Profit Factor - Drawdown Penalty)',
  BEST_SHARPE: 'Best Sharpe Ratio',
  BEST_SORTINO: 'Best Sortino Ratio',
  BEST_PROFIT_FACTOR: 'Best Profit Factor',
  BEST_RETURN: 'Best Net Return %',
};

/**
 * Generate discrete parameter combinations array from min, max, step definitions
 */
export function generateParameterGrid(parameterRanges = {}) {
  const keys = Object.keys(parameterRanges);
  if (keys.length === 0) return [{}];

  let combinations = [{}];

  keys.forEach((key) => {
    const { min = 1, max = 1, step = 1 } = parameterRanges[key];
    const values = [];

    for (let val = min; val <= max; val += step) {
      values.push(Number(val.toFixed(2)));
    }

    const nextCombos = [];
    combinations.forEach((combo) => {
      values.forEach((v) => {
        nextCombos.push({ ...combo, [key]: v });
      });
    });
    combinations = nextCombos;
  });

  return combinations;
}

/**
 * Calculate multi-objective score with drawdown and low-trade-count penalties
 */
export function calculateOptimizationScore(summary = {}, rankingMode = 'BEST_RISK_ADJUSTED') {
  const netReturnPct = summary.returnPct || 0;
  const profitFactor = summary.profitFactor || 0;
  const sharpe = summary.sharpeRatio || 0;
  const sortino = summary.sortinoRatio || 0;
  const maxDD = summary.maxDrawdownPct || 0;
  const totalTrades = summary.totalTrades || 0;

  if (totalTrades < 5) return -999; // Heavy penalty for fewer than 5 trades

  if (rankingMode === 'BEST_RETURN') return netReturnPct;
  if (rankingMode === 'BEST_SHARPE') return sharpe;
  if (rankingMode === 'BEST_SORTINO') return sortino;
  if (rankingMode === 'BEST_PROFIT_FACTOR') return profitFactor;

  // BEST_RISK_ADJUSTED (Default)
  const ddPenalty = Math.pow(maxDD / 10, 1.5);
  const tradeBonus = Math.min(1.5, Math.sqrt(totalTrades) / 5);
  const score = (sharpe * 2.0 + profitFactor * 1.5 + netReturnPct / 10) * tradeBonus - ddPenalty;

  return Number(score.toFixed(2));
}

/**
 * Split candles array into Training, Validation, and Out-of-Sample periods
 */
export function splitCandleDataset(candles = [], trainRatio = 0.6, valRatio = 0.2) {
  const total = candles.length;
  if (total < 100) {
    return { train: candles, validation: [], outOfSample: [] };
  }

  const trainEnd = Math.floor(total * trainRatio);
  const valEnd = Math.floor(total * (trainRatio + valRatio));

  return {
    train: candles.slice(0, trainEnd),
    validation: candles.slice(trainEnd, valEnd),
    outOfSample: candles.slice(valEnd),
  };
}

/**
 * Run Parameter Optimization Grid Search on Dataset
 */
export function runOptimizationGridSearch(candles = [], config = {}) {
  const {
    symbol = 'RELIANCE',
    strategyId = 'BOLLINGER_BREAKOUT',
    parameterRanges = {},
    rankingMode = 'BEST_RISK_ADJUSTED',
    trainRatio = 0.6,
    valRatio = 0.2,
    baseConfig = {},
  } = config;

  // SC-1.0 FROZEN STRATEGY PROTECTION
  // Parameter tuning on SC-1.0 is strictly prohibited to prevent misleading curve-fitting
  if (strategyId === 'MULTI_CONFLUENCE' || config.strategyVersion === 'SC-1.0') {
    return {
      success: false,
      error: 'SC-1.0 (Smart Multi-Confluence) is a FROZEN baseline strategy with immutable fixed parameters (EMA 20/50, RSI 14, MACD 12/26/9, SL 0.8%, TP 2.0%). Parameter tuning and optimization are strictly prohibited on frozen strategies. Optimization is reserved for experimental strategies (e.g., BOLLINGER_BREAKOUT, EMA_CROSSOVER, RSI_REVERSAL, MACD_MOMENTUM).',
      isFrozenStrategy: true,
      frozenConfig: FROZEN_STRATEGY_CONFIG,
      totalCombinationsTested: 0,
      topTrainingCombos: [],
      bestTrainCombo: null,
    };
  }

  const datasetSplits = splitCandleDataset(candles, trainRatio, valRatio);
  const gridCombos = generateParameterGrid(parameterRanges);

  const trainResults = [];

  // STEP 1: TRAINING PHASE (Optimize on Training Candles)
  gridCombos.forEach((params, idx) => {
    const runConfig = {
      ...baseConfig,
      symbol,
      strategyId,
      strategyParams: params,
      stopLossPct: params.stopLossPct || baseConfig.stopLossPct || 0.8,
      takeProfitPct: params.takeProfitPct || baseConfig.takeProfitPct || 2.0,
      isIntradayMode: true,
      allowResearchOverrides: true,
    };

    const res = runEventBacktest(datasetSplits.train, runConfig);
    if (res.success) {
      const score = calculateOptimizationScore(res.summary, rankingMode);
      trainResults.push({
        comboId: idx + 1,
        params,
        score,
        summary: res.summary,
        config: runConfig,
      });
    }
  });

  // Sort training results by optimization score descending
  trainResults.sort((a, b) => b.score - a.score);
  const bestTrainCombo = trainResults[0] || null;

  let valResult = null;
  let oosResult = null;

  // STEP 2: VALIDATION PHASE (Evaluate Best Parameter on Validation Set)
  if (bestTrainCombo && datasetSplits.validation.length > 30) {
    valResult = runEventBacktest(datasetSplits.validation, bestTrainCombo.config);
  }

  // STEP 3: OUT-OF-SAMPLE PHASE (Evaluate Best Parameter on Out-of-Sample Set)
  if (bestTrainCombo && datasetSplits.outOfSample.length > 30) {
    oosResult = runEventBacktest(datasetSplits.outOfSample, bestTrainCombo.config);
  }

  return {
    success: true,
    totalCombinationsTested: gridCombos.length,
    rankingMode,
    datasetStats: {
      trainCandles: datasetSplits.train.length,
      valCandles: datasetSplits.validation.length,
      oosCandles: datasetSplits.outOfSample.length,
    },
    topTrainingCombos: trainResults.slice(0, 10),
    bestTrainCombo,
    validationResult: valResult && valResult.trades ? { summary: valResult.summary, tradesCount: valResult.trades.length } : null,
    outOfSampleResult: oosResult && oosResult.trades ? { summary: oosResult.summary, tradesCount: oosResult.trades.length } : null,
  };
}
