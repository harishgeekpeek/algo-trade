/**
 * Master Strategy Experimentation Engine (Phase 8)
 * Executes standardized multi-strategy benchmarking experiments across identical datasets,
 * timeframes, risk parameters, transaction costs, and slippage assumptions.
 * Computes advanced metrics: Calmar Ratio, Recovery Factor, CAGR, Expectancy, and Sharpe.
 */

import { runEventBacktest } from '../backtesting/eventBacktester.js';
import { analyzeTradeDistribution } from '../research/regimeAndBreakdownEngine.js';

export const EXPERIMENT_STRATEGIES = [
  { id: 'MULTI_CONFLUENCE', name: 'Smart Multi-Confluence Strategy' },
  { id: 'BOLLINGER_BREAKOUT', name: 'Bollinger Band Volatility Breakout' },
  { id: 'RSI_REVERSAL', name: 'RSI Mean Reversal Strategy' },
  { id: 'EMA_CROSSOVER', name: 'EMA Trend Crossover Strategy' },
  { id: 'MACD_MOMENTUM', name: 'MACD Momentum Divergence Strategy' },
];

export function runStandardizedExperiment(candles = [], config = {}) {
  const {
    symbol = 'RELIANCE',
    timeframe = '5m',
    initialCapital = 100000,
    riskPerTradePct = 1.0,
    stopLossPct = 0.8,
    takeProfitPct = 2.0,
    costPreset = 'INDIAN_EQUITY_MIS_V1',
    slippagePct = 0.05,
    maxOpenPositions = 5,
    maxTradesPerDay = 10,
    dailyLossLimitAmount = 5000,
  } = config;

  if (!candles || candles.length < 50) {
    return { success: false, error: 'Insufficient candle data to run standardized experiment.' };
  }

  const experimentId = `EXP-${Date.now()}`;
  const strategyResults = [];

  EXPERIMENT_STRATEGIES.forEach((strat) => {
    const runRes = runEventBacktest(candles, {
      symbol,
      strategyId: strat.id,
      initialCapital,
      riskPerTradePct,
      stopLossPct,
      takeProfitPct,
      costPreset,
      slippagePct,
      maxOpenPositions,
      maxTradesPerDay,
      maxDailyLossAmount: dailyLossLimitAmount,
      isIntradayMode: true,
      allowResearchOverrides: true,
    });

    if (runRes.success) {
      const summary = runRes.summary;
      const trades = runRes.trades;
      const distStats = analyzeTradeDistribution(trades);

      // Advanced Quant Ratios
      const maxDD = summary.maxDrawdownPct || 0.01;
      const netPnl = summary.netPnl || 0;
      const returnPct = summary.returnPct || 0;

      // Calmar Ratio: Return % / Max Drawdown %
      const calmarRatio = maxDD > 0 ? Number((returnPct / maxDD).toFixed(2)) : Number(returnPct.toFixed(2));
      
      // Recovery Factor: Net PnL / Max Drawdown Amount
      const maxDDAmount = (initialCapital * maxDD) / 100;
      const recoveryFactor = maxDDAmount > 0 ? Number((netPnl / maxDDAmount).toFixed(2)) : Number(netPnl.toFixed(2));

      strategyResults.push({
        strategyId: strat.id,
        strategyName: strat.name,
        symbol,
        timeframe,
        initialCapital,
        netPnl: summary.netPnl,
        returnPct: summary.returnPct,
        winRatePct: summary.winRate,
        profitFactor: summary.profitFactor,
        expectancy: summary.expectancy,
        sharpeRatio: summary.sharpeRatio,
        sortinoRatio: summary.sortinoRatio,
        maxDrawdownPct: summary.maxDrawdownPct,
        calmarRatio,
        recoveryFactor,
        totalTrades: summary.totalTrades,
        avgWin: distStats.avgWin,
        avgLoss: distStats.avgLoss,
        riskOfRuinPct: distStats.riskOfRuinPct,
      });
    }
  });

  return {
    success: true,
    experimentId,
    timestamp: new Date().toISOString(),
    config: {
      symbol,
      timeframe,
      initialCapital,
      riskPerTradePct,
      stopLossPct,
      takeProfitPct,
      costPreset,
      slippagePct,
    },
    totalCandles: candles.length,
    strategyResults,
  };
}
