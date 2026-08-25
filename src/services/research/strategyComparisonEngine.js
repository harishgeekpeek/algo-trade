/**
 * Multi-Strategy Quantitative Comparison Engine (Phase 5)
 * Runs all 5 platform quantitative strategies (MULTI_CONFLUENCE, EMA_CROSSOVER, RSI_REVERSAL, MACD_MOMENTUM, BOLLINGER_BREAKOUT)
 * on identical candle datasets via runEventBacktest and compares Net Return, Sharpe, Sortino, Profit Factor,
 * Max Drawdown, Win Rate, Expectancy, Total Trades, and Risk of Ruin.
 */

import { runEventBacktest } from '../backtesting/eventBacktester.js';
import { analyzeTradeDistribution } from './regimeAndBreakdownEngine.js';

export const QUANT_STRATEGIES = [
  { id: 'MULTI_CONFLUENCE', name: 'Smart Multi-Confluence Strategy' },
  { id: 'EMA_CROSSOVER', name: 'EMA Trend Crossover Strategy' },
  { id: 'RSI_REVERSAL', name: 'RSI Mean Reversal Strategy' },
  { id: 'MACD_MOMENTUM', name: 'MACD Momentum Divergence Strategy' },
  { id: 'BOLLINGER_BREAKOUT', name: 'Bollinger Band Volatility Breakout' },
];

export function runMultiStrategyComparison(candles = [], config = {}) {
  const { symbol = 'RELIANCE', initialCapital = 100000, costPreset = 'INDIAN_EQUITY_MIS_V1' } = config;

  if (!candles || candles.length < 50) {
    return { success: false, error: 'Insufficient candle data for multi-strategy comparison.' };
  }

  const comparisonResults = [];

  QUANT_STRATEGIES.forEach((strat) => {
    const runRes = runEventBacktest(candles, {
      symbol,
      strategyId: strat.id,
      initialCapital,
      costPreset: 'INDIAN_EQUITY_MIS_V1',
      isIntradayMode: true,
      allowResearchOverrides: true,
    });

    if (runRes.success) {
      const distStats = analyzeTradeDistribution(runRes.trades);

      comparisonResults.push({
        strategyId: strat.id,
        strategyName: strat.name,
        netReturnPct: runRes.summary.returnPct,
        netPnl: runRes.summary.netPnl,
        sharpeRatio: runRes.summary.sharpeRatio,
        sortinoRatio: runRes.summary.sortinoRatio,
        profitFactor: runRes.summary.profitFactor,
        maxDrawdownPct: runRes.summary.maxDrawdownPct,
        winRatePct: runRes.summary.winRate,
        expectancy: runRes.summary.expectancy,
        totalTrades: runRes.summary.totalTrades,
        riskOfRuinPct: distStats.riskOfRuinPct,
      });
    }
  });

  // Rank strategies by risk-adjusted Sharpe Ratio descending
  comparisonResults.sort((a, b) => b.sharpeRatio - a.sharpeRatio);

  return {
    success: true,
    symbol,
    totalStrategiesCompared: comparisonResults.length,
    comparisonResults,
  };
}
