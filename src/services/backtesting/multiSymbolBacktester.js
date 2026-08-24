/**
 * Multi-Symbol Portfolio Backtester Module (Phase 4)
 * Orchestrates portfolio-level intraday backtesting across multiple symbols simultaneously
 * (e.g. NIFTY, BANKNIFTY, RELIANCE, TCS, INFY, HDFCBANK) with shared portfolio capital allocation,
 * portfolio max position limits, daily loss limits, and combined equity curve calculations.
 */

import { validateAndNormalizeCandles } from './dataValidator.js';
import { calculateTransactionCosts } from './transactionCostEngine.js';
import { calculatePositionSize } from './positionSizer.js';
import { RiskEngine } from './riskEngine.js';
import { ExecutionSimulator } from './executionSimulator.js';
import { PositionManager } from './positionManager.js';
import { analyzePerformance } from './performanceAnalyzer.js';
import { evaluateStrategy } from '../strategyEngine.js';

export function runMultiSymbolPortfolioBacktest(symbolsCandlesMap = {}, config = {}) {
  const {
    strategyId = 'MULTI_CONFLUENCE',
    strategyParams = {},
    timeframe = '5m',
    initialCapital = 1000000, // ₹10 Lakh Portfolio Capital
    sizingModel = 'FIXED_CAPITAL_ALLOCATION',
    allocationPct = 10,
    riskPerTradePct = 1.0,
    stopLossPct = 0.8,
    takeProfitPct = 2.0,
    costPreset = 'INDIAN_EQUITY_MIS',
    executionModel = 'NEXT_CANDLE_OPEN',
    slippagePct = 0.05,
    collisionMode = 'CONSERVATIVE',
    isIntradayMode = true,
    lastEntryTimeStr = '15:00',
    squareOffTimeStr = '15:15',
    maxOpenPositions = 5,
    maxTradesPerDay = 20,
    maxDailyLossAmount = 20000,
  } = config;

  const symbols = Object.keys(symbolsCandlesMap);
  if (symbols.length === 0) {
    return { success: false, error: 'No symbols provided for multi-symbol portfolio backtest.' };
  }

  // STEP 1: VALIDATE & NORMALIZE CANDLES FOR ALL SYMBOLS
  const validatedMap = {};
  const dataQualityMap = {};
  let masterTimestampsSet = new Set();

  symbols.forEach((sym) => {
    const val = validateAndNormalizeCandles(symbolsCandlesMap[sym]);
    if (val.isValid) {
      validatedMap[sym] = val.candles;
      dataQualityMap[sym] = val.stats;
      val.candles.forEach((c) => masterTimestampsSet.add(c.time));
    }
  });

  const sortedMasterTimestamps = Array.from(masterTimestampsSet).sort((a, b) => a - b);
  if (sortedMasterTimestamps.length < 25) {
    return { success: false, error: 'Insufficient multi-symbol timestamp coverage.' };
  }

  // Build timestamp lookup index for fast O(1) candle access per symbol
  const candleIndexMap = {};
  Object.keys(validatedMap).forEach((sym) => {
    candleIndexMap[sym] = new Map(validatedMap[sym].map((c) => [c.time, c]));
  });

  // STEP 2: INITIALIZE PORTFOLIO ENGINES
  const riskEngine = new RiskEngine({
    maxOpenPositions,
    maxTradesPerDay,
    maxDailyLossAmount,
    lastEntryTimeStr,
    squareOffTimeStr,
    isIntradayMode,
  });

  const executionSim = new ExecutionSimulator({ executionModel, slippagePct, collisionMode });
  const posManager = new PositionManager();

  let portfolioCapital = initialCapital;
  const equityCurve = [];
  const pendingOrders = []; // List of pending multi-symbol orders
  const lastExitTimestamps = new Map();

  // STEP 3: STEP CANDLE-BY-CANDLE ACROSS MASTER TIMESTAMPS
  for (let tIdx = 0; tIdx < sortedMasterTimestamps.length; tIdx++) {
    const currentTime = sortedMasterTimestamps[tIdx];
    const timeStr = new Date(currentTime * 1000).toISOString();
    const dateKey = timeStr.split('T')[0];

    riskEngine.checkNewDay(dateKey);

    // EVENT STEP A: FILL PENDING MULTI-SYMBOL ORDERS (NEXT_CANDLE_OPEN Execution)
    if (pendingOrders.length > 0 && executionModel === 'NEXT_CANDLE_OPEN') {
      const ordersToProcess = [...pendingOrders];
      pendingOrders.length = 0; // Clear queue

      ordersToProcess.forEach((order) => {
        const symbolCandle = candleIndexMap[order.symbol]?.get(currentTime);
        if (!symbolCandle) return; // Gap / missing candle on this symbol

        const tfSec = timeframe === '15m' ? 900 : (timeframe === '1h' ? 3600 : 300);
        const expectedFillTimestamp = Number.isFinite(order.expectedFillTimestamp)
          ? order.expectedFillTimestamp
          : (Number.isFinite(order.signalTimestamp) ? order.signalTimestamp + tfSec : null);

        const signalDate = typeof order.signalDate === 'string'
          ? order.signalDate
          : (Number.isFinite(order.signalTimestamp)
            ? getISTDateString(order.signalTimestamp)
            : (Number.isFinite(expectedFillTimestamp) ? getISTDateString(expectedFillTimestamp) : null));

        const hasRequiredMetadata =
          Number.isFinite(expectedFillTimestamp) &&
          typeof signalDate === 'string';

        const isExactNextCandle =
          hasRequiredMetadata &&
          currentTime === expectedFillTimestamp;

        const isSameDate =
          hasRequiredMetadata &&
          dateKey === signalDate;

        const isExpired = Number.isFinite(order.expiresAt) ? (currentTime > order.expiresAt) : false;
        const riskCheck = riskEngine.canOpenNewPosition(posManager.activePositions.length, currentTime);

        if (!hasRequiredMetadata || !isExactNextCandle || !isSameDate || isExpired || !riskCheck.allowed) return;

        const entryFillPrice = executionSim.calculateEntryFillPrice(symbolCandle.open, order.side);
        const positionSize = calculatePositionSize({
          sizingModel,
          capital: portfolioCapital,
          allocationPct,
          riskPerTradePct,
          entryPrice: entryFillPrice,
          stopLossPrice: order.stopLoss,
        });

        // Portfolio Margin Guard: Verify portfolio capital is sufficient!
        if (positionSize.tradeCapital > 0 && portfolioCapital >= positionSize.tradeCapital) {
          const costRes = calculateTransactionCosts(positionSize.tradeCapital, order.side === 'SELL', { preset: costPreset });

          posManager.openPosition({
            id: `PORT-${order.symbol}-${tIdx}-${Date.now().toString().slice(-4)}`,
            asset: order.symbol,
            strategy: strategyId,
            type: order.side,
            entryPrice: entryFillPrice,
            quantity: positionSize.quantity,
            sl: order.stopLoss,
            tp: order.takeProfit,
            entryTime: timeStr,
            entryTimestamp: currentTime,
            entryCost: costRes.totalCost,
            auditTrail: { signalCandleTime: order.signalCandleTime, signalScore: order.signalScore },
          });
        }
      });
    }

    // EVENT STEP B: EVALUATE ACTIVE PORTFOLIO POSITIONS FOR EXITS & SQUARE-OFF
    const activePositionsCopy = [...posManager.activePositions];
    activePositionsCopy.forEach((pos) => {
      const currentSymbolCandle = candleIndexMap[pos.asset]?.get(currentTime);
      if (!currentSymbolCandle) return;

      let exitResult = executionSim.evaluateCandleExit(pos, currentSymbolCandle);

      if (!exitResult.triggered && riskEngine.isSquareOffTime(currentTime)) {
        const exitFillPrice = executionSim.calculateExitFillPrice(currentSymbolCandle.close, pos.type);
        exitResult = {
          triggered: true,
          reason: `Intraday ${squareOffTimeStr} IST Auto Square-Off ⏰`,
          exitPrice: exitFillPrice,
        };
      }

      if (exitResult.triggered) {
        const exitTurnover = exitResult.exitPrice * pos.quantity;
        const exitCostRes = calculateTransactionCosts(exitTurnover, pos.type === 'BUY', { preset: costPreset });

        const grossPnl = pos.type === 'BUY'
          ? (exitResult.exitPrice - pos.entryPrice) * pos.quantity
          : (pos.entryPrice - exitResult.exitPrice) * pos.quantity;

        const netPnl = grossPnl - pos.entryCost - exitCostRes.totalCost;
        portfolioCapital += netPnl;

        riskEngine.recordCompletedTrade(netPnl);
        lastExitTimestamps.set(pos.asset, currentTime);

        posManager.closePosition(pos.id, {
          exitTime: timeStr,
          exitTimestamp: currentTime,
          exitPrice: exitResult.exitPrice,
          exitReason: exitResult.reason,
          exitCost: exitCostRes.totalCost,
          balanceAfter: Number(portfolioCapital.toFixed(2)),
        });
      }
    });

    // EVENT STEP C: MULTI-SYMBOL SIGNAL GENERATION AT CANDLE CLOSE
    symbols.forEach((sym) => {
      const fullCandles = validatedMap[sym];
      if (!fullCandles) return;

      // Find candle index for this timestamp
      const cIndex = fullCandles.findIndex((c) => c.time === currentTime);
      if (cIndex < 25) return; // Indicator warm-up

      const windowStart = Math.max(0, cIndex - 299);
      const slice = fullCandles.slice(windowStart, cIndex + 1);

      const evalRes = evaluateStrategy(slice, strategyId, { stopLossPct, takeProfitPct, ...strategyParams });
      const score = evalRes.signalScore ?? evalRes.confidence ?? 50;
      const isSignalFired = (evalRes.signal === 'BUY' || evalRes.signal === 'SELL') && score >= 70;

      const isExitOnSameCandle = lastExitTimestamps.get(sym) === currentTime;
      if (isSignalFired && !posManager.hasPositionForAsset(sym) && !isExitOnSameCandle) {
        const riskCheck = riskEngine.canOpenNewPosition(posManager.openPositionsCount, currentTime);

        if (riskCheck.allowed) {
          const currentCandle = fullCandles[cIndex];
          const stopLossPrice = evalRes.stopLoss || (evalRes.signal === 'BUY' ? currentCandle.close * 0.992 : currentCandle.close * 1.008);
          const takeProfitPrice = evalRes.takeProfit || (evalRes.signal === 'BUY' ? currentCandle.close * 1.020 : currentCandle.close * 0.980);

          const tfSec = timeframe === '15m' ? 900 : (timeframe === '1h' ? 3600 : 300);
          const nextFillTs = currentTime + tfSec;
          pendingOrders.push({
            symbol: sym,
            side: evalRes.signal,
            signalScore: score,
            signalCandleTime: timeStr,
            signalTimestamp: currentTime,
            signalDate: dateKey,
            expectedFillTimestamp: nextFillTs,
            expiresAt: nextFillTs,
            stopLoss: stopLossPrice,
            takeProfit: takeProfitPrice,
          });
        }
      }
    });

    equityCurve.push({
      time: currentTime,
      equity: Number(portfolioCapital.toFixed(2)),
    });
  }

  // STEP 4: PORTFOLIO PERFORMANCE ANALYTICS
  const analytics = analyzePerformance(posManager.completedTrades, equityCurve, initialCapital);

  return {
    success: true,
    portfolioSymbols: symbols,
    dataQualityMap,
    summary: analytics.summary,
    trades: posManager.completedTrades,
    equityCurve,
    drawdownCurve: analytics.drawdownCurve,
    dailyPnLSeries: analytics.dailyPnLSeries,
  };
}
