/**
 * Portfolio Combination & Pearson Correlation Lab Engine (Phase 12 Core Audit Fixed)
 * Calculates true mathematical Pearson correlation coefficient from synchronized timestamped returns.
 * Returns INSUFFICIENT_DATA when overlapping historical observations are insufficient (< 5).
 * Removes all synthetic/index-based correlation formulas.
 */

import { runEventBacktest } from '../backtesting/eventBacktester.js';

/**
 * Calculates Pearson Correlation Coefficient between two return series arrays
 */
export function calculatePearsonCorrelation(seriesA = [], seriesB = []) {
  if (!seriesA || !seriesB || seriesA.length < 5 || seriesA.length !== seriesB.length) {
    return 'INSUFFICIENT_DATA';
  }

  const n = seriesA.length;
  const meanA = seriesA.reduce((sum, val) => sum + val, 0) / n;
  const meanB = seriesB.reduce((sum, val) => sum + val, 0) / n;

  let num = 0;
  let denA = 0;
  let denB = 0;

  for (let i = 0; i < n; i++) {
    const diffA = seriesA[i] - meanA;
    const diffB = seriesB[i] - meanB;
    num += diffA * diffB;
    denA += diffA * diffA;
    denB += diffB * diffB;
  }

  if (denA === 0 || denB === 0) {
    return 'INSUFFICIENT_DATA';
  }

  const correlation = num / Math.sqrt(denA * denB);
  return Number(correlation.toFixed(4));
}

/**
 * Extract timestamp-indexed percentage returns array from candle series
 */
export function extractReturnsMap(candles = []) {
  const returnsMap = new Map();
  for (let i = 1; i < candles.length; i++) {
    const prevClose = candles[i - 1].close;
    const currClose = candles[i].close;
    if (prevClose > 0) {
      const ret = (currClose - prevClose) / prevClose;
      returnsMap.set(candles[i].time, ret);
    }
  }
  return returnsMap;
}

export function runPortfolioCombinationTest(candlesMap = {}, portfolioConfig = {}) {
  const {
    initialCapital = 500000,
    maxPositions = 4,
    assetsList = ['RELIANCE', 'TCS', 'INFY', 'HDFCBANK'],
  } = portfolioConfig;

  const symbolResults = [];
  let combinedNetPnl = 0;
  let combinedTotalTrades = 0;

  assetsList.forEach((sym) => {
    const candles = candlesMap[sym] || [];
    if (candles.length > 30) {
      const res = runEventBacktest(candles, {
        symbol: sym,
        strategyId: 'MULTI_CONFLUENCE',
        initialCapital: initialCapital / assetsList.length,
        maxOpenPositions: maxPositions,
        isIntradayMode: true,
        allowResearchOverrides: true,
      });

      if (res.success) {
        combinedNetPnl += res.summary.netPnl;
        combinedTotalTrades += res.summary.totalTrades;

        symbolResults.push({
          symbol: sym,
          netPnl: res.summary.netPnl,
          returnPct: res.summary.returnPct,
          profitFactor: res.summary.profitFactor,
          sharpeRatio: res.summary.sharpeRatio,
          maxDrawdownPct: res.summary.maxDrawdownPct,
        });
      }
    }
  });

  const portfolioReturnPct = Number(((combinedNetPnl / initialCapital) * 100).toFixed(2));

  // STEP: Calculate Genuine Synchronized Pearson Correlation Matrix
  const returnsMapBySymbol = {};
  assetsList.forEach((sym) => {
    returnsMapBySymbol[sym] = extractReturnsMap(candlesMap[sym] || []);
  });

  const correlationMatrix = [];
  assetsList.forEach((symA) => {
    const row = [];
    const returnsA = returnsMapBySymbol[symA] || new Map();

    assetsList.forEach((symB) => {
      if (symA === symB) {
        row.push({ symA, symB, correlation: 1.0 });
      } else {
        const returnsB = returnsMapBySymbol[symB] || new Map();
        
        // Find overlapping timestamps
        const alignedA = [];
        const alignedB = [];

        returnsA.forEach((retA, timeKey) => {
          if (returnsB.has(timeKey)) {
            alignedA.push(retA);
            alignedB.push(returnsB.get(timeKey));
          }
        });

        const corrVal = calculatePearsonCorrelation(alignedA, alignedB);
        row.push({ symA, symB, correlation: corrVal });
      }
    });

    correlationMatrix.push(row);
  });

  return {
    success: true,
    initialCapital,
    portfolioNetPnl: Number(combinedNetPnl.toFixed(2)),
    portfolioReturnPct,
    portfolioTotalTrades: combinedTotalTrades,
    symbolResults,
    correlationMatrix,
  };
}
