/**
 * Event-Driven Backtester Engine (Master Orchestrator)
 * Event-driven historical simulation engine executing step-by-step candle processing,
 * look-ahead bias prevention, audit traceability, and performance analytics.
 */

import { validateAndNormalizeCandles } from './dataValidator.js';
import { calculateTransactionCosts } from './transactionCostEngine.js';
import { calculatePositionSize } from './positionSizer.js';
import { RiskEngine } from './riskEngine.js';
import { ExecutionSimulator } from './executionSimulator.js';
import { PositionManager } from './positionManager.js';
import { analyzePerformance } from './performanceAnalyzer.js';
import { evaluateStrategy } from '../strategyEngine.js';

export function runEventBacktest(rawCandles = [], config = {}) {
  const {
    symbol = 'RELIANCE',
    strategyId = 'MULTI_CONFLUENCE',
    strategyParams = {},
    timeframe = '1m',
    expectedIntervalMinutes = 1,
    initialCapital = 100000,
    sizingModel = 'FIXED_CAPITAL_ALLOCATION',
    allocationPct = 10,
    fixedQuantity = 100,
    riskPerTradePct = 1.0,
    stopLossPct = 0.8,
    takeProfitPct = 2.0,
    costPreset = 'INDIAN_EQUITY_MIS_V1',
    customCostConfig = {},
    executionModel = 'NEXT_CANDLE_OPEN', // 'NEXT_CANDLE_OPEN' | 'SAME_CANDLE_CLOSE'
    slippagePct = 0.05,
    collisionMode = 'CONSERVATIVE', // 'CONSERVATIVE' | 'OPTIMISTIC'
    isIntradayMode = true,
    lastEntryTimeStr = '15:00',
    squareOffTimeStr = '15:15',
    maxOpenPositions = 10,
    maxTradesPerDay = 10,
    maxDailyLossAmount = 5000,
  } = config;

  // STEP 1: VALIDATE & NORMALIZE HISTORICAL CANDLES
  const validation = validateAndNormalizeCandles(rawCandles, { expectedIntervalMinutes });
  if (!validation.isValid) {
    return {
      success: false,
      error: validation.error || 'Candle dataset fails validation requirements.',
      dataStats: validation.stats,
    };
  }

  const candles = validation.candles;

  // STEP 2: INITIALIZE MODULE ENGINES
  const riskEngine = new RiskEngine({
    maxOpenPositions,
    maxTradesPerDay,
    maxDailyLossAmount,
    lastEntryTimeStr,
    squareOffTimeStr,
    isIntradayMode,
  });

  const executionSim = new ExecutionSimulator({
    executionModel,
    slippagePct,
    collisionMode,
  });

  const posManager = new PositionManager();

  let capital = initialCapital;
  const equityCurve = [];
  const signalsAuditLog = [];
  let pendingOrder = null;
  const lastExitTimestamps = new Map();

  // STEP 3: EVENT-DRIVEN CANDLE-BY-CANDLE LOOP
  for (let i = 25; i < candles.length; i++) {
    const currentCandle = candles[i];
    const candleTimeStr = currentCandle.timeStr || new Date(currentCandle.time * 1000).toISOString();
    const dateKey = candleTimeStr.split('T')[0];

    riskEngine.checkNewDay(dateKey);

    // EVENT STEP A: FILL PENDING ORDER FROM PREVIOUS CANDLE (NEXT_CANDLE_OPEN Execution Model)
    if (pendingOrder && executionModel === 'NEXT_CANDLE_OPEN') {
      const tfSec = timeframe === '15m' ? 900 : (timeframe === '1h' ? 3600 : 300);
      const expectedFillTimestamp = Number.isFinite(pendingOrder.expectedFillTimestamp)
        ? pendingOrder.expectedFillTimestamp
        : (Number.isFinite(pendingOrder.signalTimestamp) ? pendingOrder.signalTimestamp + tfSec : null);

      const signalDate = typeof pendingOrder.signalDate === 'string'
        ? pendingOrder.signalDate
        : (Number.isFinite(pendingOrder.signalTimestamp)
          ? getISTDateString(pendingOrder.signalTimestamp)
          : (Number.isFinite(expectedFillTimestamp) ? getISTDateString(expectedFillTimestamp) : null));

      const hasRequiredMetadata =
        (Number.isFinite(expectedFillTimestamp) || Number.isInteger(pendingOrder.expectedCandleIndex)) &&
        typeof signalDate === 'string';

      const isExactNextCandle = hasRequiredMetadata && (
        (Number.isFinite(expectedFillTimestamp) && currentCandle.time === expectedFillTimestamp) ||
        (Number.isInteger(pendingOrder.expectedCandleIndex) && i === pendingOrder.expectedCandleIndex)
      );
      const isSameDate = hasRequiredMetadata && dateKey === signalDate;
      const isExpired = Number.isFinite(pendingOrder.expiresAt) ? (currentCandle.time > pendingOrder.expiresAt) : false;
      const riskCheck = riskEngine.canOpenNewPosition(posManager.activePositions.length, currentCandle.time);

      if (hasRequiredMetadata && isExactNextCandle && isSameDate && !isExpired && riskCheck.allowed) {
        const entryFillPrice = executionSim.calculateEntryFillPrice(currentCandle.open, pendingOrder.side);
        const positionSize = calculatePositionSize({
          sizingModel,
          capital,
          allocationPct,
          fixedQuantity,
          riskPerTradePct,
          entryPrice: entryFillPrice,
          stopLossPrice: pendingOrder.stopLoss,
        });

        if (positionSize.quantity > 0) {
          const turnover = entryFillPrice * positionSize.quantity;
          const costRes = calculateTransactionCosts(turnover, pendingOrder.side === 'SELL', {
            preset: costPreset,
            ...customCostConfig,
          });

          posManager.openPosition({
            id: `ORD-${i}-${Date.now().toString().slice(-4)}`,
            asset: symbol,
            strategy: strategyId,
            type: pendingOrder.side,
            entryPrice: entryFillPrice,
            quantity: positionSize.quantity,
            sl: pendingOrder.stopLoss,
            tp: pendingOrder.takeProfit,
            entryTime: candleTimeStr,
            entryTimestamp: currentCandle.time,
            entryCost: costRes.totalCost,
            auditTrail: {
              signalCandleTime: pendingOrder.signalCandleTime,
              signalScore: pendingOrder.signalScore,
              signalReason: pendingOrder.signalReason,
              entryFillPrice,
              entrySlippagePct: slippagePct,
            },
          });
        }
      }

      pendingOrder = null;
    }

    // EVENT STEP B: EVALUATE ACTIVE POSITIONS FOR SL / TP / 3:15 PM SQUARE-OFF
    const openPositionsCopy = [...posManager.activePositions];

    openPositionsCopy.forEach((pos) => {
      let exitResult = executionSim.evaluateCandleExit(pos, currentCandle);

      // Check Intraday Square-Off Time if not already exited by SL/TP
      if (!exitResult.triggered && riskEngine.isSquareOffTime(currentCandle.time)) {
        const exitFillPrice = executionSim.calculateExitFillPrice(currentCandle.close, pos.type);
        exitResult = {
          triggered: true,
          reason: `Intraday ${squareOffTimeStr} IST Auto Square-Off ⏰`,
          exitPrice: exitFillPrice,
          isGapThrough: false,
        };
      }

      if (exitResult.triggered) {
        const exitTurnover = exitResult.exitPrice * pos.quantity;
        const exitCostRes = calculateTransactionCosts(exitTurnover, pos.type === 'BUY', {
          preset: costPreset,
          ...customCostConfig,
        });

        const grossPnl = pos.type === 'BUY'
          ? (exitResult.exitPrice - pos.entryPrice) * pos.quantity
          : (pos.entryPrice - exitResult.exitPrice) * pos.quantity;

        const netPnl = grossPnl - pos.entryCost - exitCostRes.totalCost;
        capital += netPnl;

        riskEngine.recordCompletedTrade(netPnl);
        lastExitTimestamps.set(symbol, currentCandle.time);

        posManager.closePosition(pos.id, {
          exitTime: candleTimeStr,
          exitTimestamp: currentCandle.time,
          exitPrice: exitResult.exitPrice,
          exitReason: exitResult.reason,
          exitCost: exitCostRes.totalCost,
          slippageAmount: Math.abs(exitResult.exitPrice - (pos.type === 'BUY' ? pos.tp : pos.sl)),
          isGapThrough: exitResult.isGapThrough,
          isAmbiguousIntrabarExit: exitResult.isAmbiguousIntrabarExit || false,
          intrabarResolution: exitResult.intrabarResolution || 'EXACT_SINGLE_TRIGGER',
          intrabarSequenceKnown: exitResult.intrabarSequenceKnown ?? true,
          modeledExitSequence: exitResult.modeledExitSequence || 'SINGLE_TRIGGER',
          assumptionNote: exitResult.assumptionNote || null,
          balanceAfter: Number(capital.toFixed(2)),
        });
      }
    });

    // EVENT STEP C: STRATEGY SIGNAL GENERATION AT CANDLE CLOSE
    const windowStart = Math.max(0, i - 299);
    const candlesHistoricalSlice = candles.slice(windowStart, i + 1);

    const evalResult = evaluateStrategy(candlesHistoricalSlice, strategyId, {
      stopLossPct,
      takeProfitPct,
      ...strategyParams,
    });

    const score = evalResult.signalScore ?? evalResult.confidence ?? 0;
    const isSignalFired = (evalResult.signal === 'BUY' || evalResult.signal === 'SELL') && score >= 70;

    signalsAuditLog.push({
      symbol,
      time: currentCandle.time,
      timestamp: currentCandle.time,
      timeStr: candleTimeStr,
      signal: evalResult.signal,
      score,
      reason: evalResult.reason,
      price: currentCandle.close,
      indicators: evalResult.indicators,
    });

    const isExitOnSameCandle = lastExitTimestamps.get(symbol) === currentCandle.time;
    if (isSignalFired && !posManager.hasPositionForAsset(symbol) && !isExitOnSameCandle) {
      const riskCheck = riskEngine.canOpenNewPosition(posManager.openPositionsCount, currentCandle.time);

      if (riskCheck.allowed) {
        const stopLossPrice = evalResult.stopLoss || (evalResult.signal === 'BUY' ? currentCandle.close * 0.992 : currentCandle.close * 1.008);
        const takeProfitPrice = evalResult.takeProfit || (evalResult.signal === 'BUY' ? currentCandle.close * 1.020 : currentCandle.close * 0.980);

        if (executionModel === 'SAME_CANDLE_CLOSE') {
          // Fill immediately at Same Candle Close
          const entryFillPrice = executionSim.calculateEntryFillPrice(currentCandle.close, evalResult.signal);
          const positionSize = calculatePositionSize({
            sizingModel,
            capital,
            allocationPct,
            fixedQuantity,
            riskPerTradePct,
            entryPrice: entryFillPrice,
            stopLossPrice,
          });

          if (positionSize.quantity > 0) {
            const turnover = entryFillPrice * positionSize.quantity;
            const costRes = calculateTransactionCosts(turnover, evalResult.signal === 'SELL', {
              preset: costPreset,
              ...customCostConfig,
            });

            posManager.openPosition({
              id: `ORD-${i}-${Date.now().toString().slice(-4)}`,
              asset: symbol,
              strategy: strategyId,
              type: evalResult.signal,
              entryPrice: entryFillPrice,
              quantity: positionSize.quantity,
              sl: stopLossPrice,
              tp: takeProfitPrice,
              entryTime: candleTimeStr,
              entryTimestamp: currentCandle.time,
              entryCost: costRes.totalCost,
              auditTrail: {
                signalCandleTime: candleTimeStr,
                signalScore: score,
                signalReason: evalResult.reason,
                entryFillPrice,
                entrySlippagePct: slippagePct,
              },
            });
          }
        } else {
          // Schedule pending order to fill at Next Candle Open (Default)
          const tfSec = timeframe === '15m' ? 900 : (timeframe === '1h' ? 3600 : 300);
          const nextFillTs = currentCandle.time + tfSec;
          pendingOrder = {
            side: evalResult.signal,
            signalScore: score,
            signalReason: evalResult.reason,
            signalCandleTime: candleTimeStr,
            signalTimestamp: currentCandle.time,
            signalDate: dateKey,
            expectedCandleIndex: i + 1,
            expectedFillTimestamp: nextFillTs,
            expiresAt: nextFillTs,
            stopLoss: stopLossPrice,
            takeProfit: takeProfitPrice,
          };
        }
      }
    }

    equityCurve.push({
      time: currentCandle.time,
      equity: Number(capital.toFixed(2)),
    });
  }

  // STEP 3.5: FORCE SQUARE-OFF ANY OPEN POSITIONS ON FINAL CANDLE (END_OF_DATA Exit Policy)
  if (posManager.activePositions.length > 0 && candles.length > 0) {
    const finalCandle = candles[candles.length - 1];
    const finalCandleTimeStr = finalCandle.timeStr || new Date(finalCandle.time * 1000).toISOString();
    const openPositionsToClose = [...posManager.activePositions];

    openPositionsToClose.forEach((pos) => {
      const exitFillPrice = executionSim.calculateExitFillPrice(finalCandle.close, pos.type);
      const exitTurnover = exitFillPrice * pos.quantity;
      const exitCostRes = calculateTransactionCosts(exitTurnover, pos.type === 'BUY', {
        preset: costPreset,
        ...customCostConfig,
      });

      const grossPnl = pos.type === 'BUY'
        ? (exitFillPrice - pos.entryPrice) * pos.quantity
        : (pos.entryPrice - exitFillPrice) * pos.quantity;

      const netPnl = grossPnl - pos.entryCost - exitCostRes.totalCost;
      capital += netPnl;

      riskEngine.recordCompletedTrade(netPnl);

      posManager.closePosition(pos.id, {
        exitTime: finalCandleTimeStr,
        exitTimestamp: finalCandle.time,
        exitPrice: exitFillPrice,
        exitReason: 'END_OF_DATA',
        exitCost: exitCostRes.totalCost,
        slippageAmount: 0,
        isGapThrough: false,
        balanceAfter: Number(capital.toFixed(2)),
      });
    });
  }

  // STEP 4: ANALYZE PERFORMANCE METRICS & BENCHMARK
  const analytics = analyzePerformance(posManager.completedTrades, equityCurve, initialCapital, candles);

  return {
    success: true,
    config: {
      symbol,
      strategyId,
      timeframe,
      initialCapital,
      sizingModel,
      allocationPct,
      riskPerTradePct,
      stopLossPct,
      takeProfitPct,
      costPreset,
      executionModel,
      slippagePct,
      collisionMode,
      isIntradayMode,
      squareOffTimeStr,
      lastEntryTimeStr,
      maxOpenPositions,
      maxTradesPerDay,
      maxDailyLossAmount,
    },
    dataStats: validation.stats,
    summary: analytics.summary,
    trades: posManager.completedTrades,
    signals: signalsAuditLog,
    signalsAuditLog,
    equityCurve,
    drawdownCurve: analytics.drawdownCurve,
    dailyPnLSeries: analytics.dailyPnLSeries,
    benchmarkEquityCurve: analytics.benchmarkEquityCurve,
  };
}
