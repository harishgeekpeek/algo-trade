/**
 * Event-Driven Backtester Engine (Master Orchestrator - Phase 12 Core Audit Fixed)
 * Event-driven historical simulation engine executing step-by-step candle processing,
 * canonical timeframe resolution, look-ahead bias prevention, audit traceability,
 * standardized `side: 'BUY' | 'SELL'`, and granular empirical slippage tracking.
 */

import { validateAndNormalizeCandles } from './dataValidator.js';
import { calculateTransactionCosts } from './transactionCostEngine.js';
import { calculatePositionSize } from './positionSizer.js';
import { RiskEngine } from './riskEngine.js';
import { ExecutionSimulator } from './executionSimulator.js';
import { PositionManager } from './positionManager.js';
import { analyzePerformance } from './performanceAnalyzer.js';
import { evaluateStrategy } from '../strategyEngine.js';
import {
  getTimeframeSeconds,
  getISTDateString,
  isValidDateString,
  getISTStartOfDayTimestamp,
  getISTEndOfDayTimestamp,
  countTradingDaysObserved,
} from './tradingCalendar.js';

export function runEventBacktest(rawCandles = [], config = {}) {
  const {
    symbol = 'RELIANCE',
    strategyId = 'MULTI_CONFLUENCE',
    strategyParams = {},
    timeframe = '1m',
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

  const isMultiConfluence = (strategyId === 'MULTI_CONFLUENCE' || strategyId === 'SC-1.0') && !config.allowResearchOverrides;
  if (isMultiConfluence) {
    if (config.executionModel && config.executionModel !== 'NEXT_CANDLE_OPEN') {
      return { success: false, error: "SC-1.0 configuration is immutable: executionModel must be 'NEXT_CANDLE_OPEN'." };
    }
    if (config.collisionMode && config.collisionMode !== 'CONSERVATIVE') {
      return { success: false, error: "SC-1.0 configuration is immutable: collisionMode must be 'CONSERVATIVE'." };
    }
    if (config.costPreset && config.costPreset !== 'INDIAN_EQUITY_MIS_V1') {
      return { success: false, error: "SC-1.0 configuration is immutable: costPreset must be 'INDIAN_EQUITY_MIS_V1'." };
    }
    if (config.slippagePct !== undefined && Number(config.slippagePct) !== 0.05) {
      return { success: false, error: 'SC-1.0 configuration is immutable: slippagePct must be 0.05.' };
    }
    if (config.stopLossPct !== undefined && Number(config.stopLossPct) !== 0.8) {
      return { success: false, error: 'SC-1.0 configuration is immutable: stopLossPct must be 0.8.' };
    }
    if (config.takeProfitPct !== undefined && Number(config.takeProfitPct) !== 2.0) {
      return { success: false, error: 'SC-1.0 configuration is immutable: takeProfitPct must be 2.0.' };
    }
    if (config.lastEntryTimeStr && config.lastEntryTimeStr !== '15:00') {
      return { success: false, error: "SC-1.0 configuration is immutable: lastEntryTimeStr must be '15:00'." };
    }
    if (config.squareOffTimeStr && config.squareOffTimeStr !== '15:15') {
      return { success: false, error: "SC-1.0 configuration is immutable: squareOffTimeStr must be '15:15'." };
    }
    if (config.isIntradayMode !== undefined && config.isIntradayMode !== true) {
      return { success: false, error: 'SC-1.0 configuration is immutable: isIntradayMode must be true.' };
    }
  }

  // Canonical Timeframe in seconds & minutes
  const tfSec = getTimeframeSeconds(timeframe);
  const expectedIntervalMinutes = tfSec / 60;

  // STEP 1: VALIDATE & NORMALIZE HISTORICAL CANDLES
  const validation = validateAndNormalizeCandles(rawCandles, { timeframe, expectedIntervalMinutes });
  if (!validation.isValid) {
    return {
      success: false,
      error: validation.error || 'Candle dataset fails validation requirements.',
      dataStats: validation.stats,
    };
  }

  const candles = validation.candles;

  // STEP 1.5: DATE RANGE FILTERING & WARM-UP RESOLUTION
  let eligibleCandles = candles;
  let firstTradableIndex = 0;
  let warmupCandlesUsed = 0;
  let warmupStart = null;
  let warmupStartTime = null;

  if (config.fromDate || config.toDate) {
    if (!config.fromDate || !config.toDate) {
      return { success: false, error: 'Both fromDate and toDate are required when date filtering is used.' };
    }
    if (!isValidDateString(config.fromDate)) {
      return { success: false, error: `Invalid fromDate: "${config.fromDate}". Expected format YYYY-MM-DD.` };
    }
    if (!isValidDateString(config.toDate)) {
      return { success: false, error: `Invalid toDate: "${config.toDate}". Expected format YYYY-MM-DD.` };
    }
    if (config.fromDate > config.toDate) {
      return { success: false, error: `fromDate (${config.fromDate}) cannot be after toDate (${config.toDate}).` };
    }

    const fromDateStartTs = getISTStartOfDayTimestamp(config.fromDate);
    const toDateEndTs = getISTEndOfDayTimestamp(config.toDate);

    // Exclude candles after toDate
    eligibleCandles = candles.filter((c) => c.time <= toDateEndTs);

    // Find first tradable candle index (first candle on or after fromDate 00:00:00 IST)
    firstTradableIndex = eligibleCandles.findIndex((c) => c.time >= fromDateStartTs);

    if (firstTradableIndex === -1) {
      return {
        success: false,
        error: `No valid trading candles found within requested date range (${config.fromDate} to ${config.toDate}).`,
        dataStats: validation.stats,
      };
    }

    const warmupCandles = eligibleCandles.slice(0, firstTradableIndex);
    warmupCandlesUsed = warmupCandles.length;
    if (warmupCandlesUsed > 0) {
      warmupStart = warmupCandles[0].timeStr || new Date(warmupCandles[0].time * 1000).toISOString();
      warmupStartTime = warmupCandles[0].time;
    }
  }

  const tradableCandles = eligibleCandles.slice(firstTradableIndex);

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

  const startLoopIndex = Math.max(25, firstTradableIndex);

  // STEP 3: EVENT-DRIVEN CANDLE-BY-CANDLE LOOP
  for (let i = startLoopIndex; i < eligibleCandles.length; i++) {
    const currentCandle = eligibleCandles[i];
    const candleTimeStr = currentCandle.timeStr || new Date(currentCandle.time * 1000).toISOString();
    const dateKey = getISTDateString(currentCandle.time) || candleTimeStr.split('T')[0];

    riskEngine.checkNewDay(dateKey);

    // EVENT STEP A: FILL PENDING ORDER FROM PREVIOUS CANDLE (NEXT_CANDLE_OPEN Execution Model)
    if (pendingOrder && executionModel === 'NEXT_CANDLE_OPEN') {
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
        const rawEntryPrice = currentCandle.open;
        const entryFillPrice = executionSim.calculateEntryFillPrice(rawEntryPrice, pendingOrder.side);
        const entrySlippagePct = rawEntryPrice > 0 ? (Math.abs(entryFillPrice - rawEntryPrice) / rawEntryPrice) * 100 : 0;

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
          const entrySlippageAmount = Math.abs(entryFillPrice - rawEntryPrice) * positionSize.quantity;
          const costRes = calculateTransactionCosts(turnover, pendingOrder.side === 'SELL', {
            preset: costPreset,
            ...customCostConfig,
          });

          posManager.openPosition({
            id: `ORD-${i}-${Date.now().toString().slice(-4)}`,
            asset: symbol,
            strategy: strategyId,
            side: pendingOrder.side,
            type: pendingOrder.side,
            rawEntryPrice,
            entryPrice: entryFillPrice,
            entryFillPrice,
            entrySlippagePct: Number(entrySlippagePct.toFixed(4)),
            entrySlippageAmount: Number(entrySlippageAmount.toFixed(2)),
            quantity: positionSize.quantity,
            sl: pendingOrder.stopLoss,
            tp: pendingOrder.takeProfit,
            entryTime: candleTimeStr,
            entryTimestamp: currentCandle.time,
            signalTimestamp: pendingOrder.signalTimestamp,
            entryCost: costRes.totalCost,
            auditTrail: {
              signalTimestamp: pendingOrder.signalTimestamp,
              signalCandleTime: pendingOrder.signalCandleTime,
              signalScore: pendingOrder.signalScore,
              signalReason: pendingOrder.signalReason,
              rawEntryPrice,
              entryFillPrice,
              entrySlippagePct: Number(entrySlippagePct.toFixed(4)),
              entrySlippageAmount: Number(entrySlippageAmount.toFixed(2)),
            },
          });

          riskEngine.recordNewEntry();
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
        const rawExitPrice = currentCandle.close;
        const exitFillPrice = executionSim.calculateExitFillPrice(rawExitPrice, pos.side || pos.type);
        const exitSlippagePct = rawExitPrice > 0 ? (Math.abs(exitFillPrice - rawExitPrice) / rawExitPrice) * 100 : 0;
        const exitSlippageAmount = Math.abs(exitFillPrice - rawExitPrice) * pos.quantity;

        exitResult = {
          triggered: true,
          reason: `Intraday ${squareOffTimeStr} IST Auto Square-Off ⏰`,
          rawExitPrice,
          exitPrice: exitFillPrice,
          exitFillPrice,
          exitSlippagePct,
          exitSlippageAmount,
          isGapThrough: false,
        };
      }

      if (exitResult.triggered) {
        const rawExitPrice = exitResult.rawExitPrice ?? exitResult.exitPrice;
        const exitFillPrice = exitResult.exitPrice;
        const exitSlippagePct = exitResult.exitSlippagePct ?? (rawExitPrice > 0 ? (Math.abs(exitFillPrice - rawExitPrice) / rawExitPrice) * 100 : 0);
        const exitSlippageAmount = exitResult.exitSlippageAmount ?? (Math.abs(exitFillPrice - rawExitPrice) * pos.quantity);

        const entrySlippagePct = pos.entrySlippagePct || 0;
        const entrySlippageAmount = pos.entrySlippageAmount || 0;
        const actualSlippagePct = Number((entrySlippagePct + exitSlippagePct).toFixed(4));
        const actualSlippageAmount = Number((entrySlippageAmount + exitSlippageAmount).toFixed(2));

        const exitTurnover = exitFillPrice * pos.quantity;
        const exitCostRes = calculateTransactionCosts(exitTurnover, (pos.side || pos.type) === 'BUY', {
          preset: costPreset,
          ...customCostConfig,
        });

        const grossPnl = (pos.side || pos.type) === 'BUY'
          ? (exitFillPrice - pos.entryPrice) * pos.quantity
          : (pos.entryPrice - exitFillPrice) * pos.quantity;

        const netPnl = grossPnl - pos.entryCost - exitCostRes.totalCost;
        capital += netPnl;

        riskEngine.recordCompletedTrade(netPnl);
        lastExitTimestamps.set(symbol, currentCandle.time);

        posManager.closePosition(pos.id, {
          exitTime: candleTimeStr,
          exitTimestamp: currentCandle.time,
          rawExitPrice,
          exitPrice: exitFillPrice,
          exitFillPrice,
          exitReason: exitResult.reason,
          exitCost: exitCostRes.totalCost,
          entrySlippagePct,
          exitSlippagePct: Number(exitSlippagePct.toFixed(4)),
          entrySlippageAmount,
          exitSlippageAmount: Number(exitSlippageAmount.toFixed(2)),
          actualSlippagePct,
          actualSlippageAmount,
          slippageAmount: actualSlippageAmount,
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
    const candlesHistoricalSlice = eligibleCandles.slice(windowStart, i + 1);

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
          const rawEntryPrice = currentCandle.close;
          const entryFillPrice = executionSim.calculateEntryFillPrice(rawEntryPrice, evalResult.signal);
          const entrySlippagePct = rawEntryPrice > 0 ? (Math.abs(entryFillPrice - rawEntryPrice) / rawEntryPrice) * 100 : 0;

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
            const entrySlippageAmount = Math.abs(entryFillPrice - rawEntryPrice) * positionSize.quantity;
            const costRes = calculateTransactionCosts(turnover, evalResult.signal === 'SELL', {
              preset: costPreset,
              ...customCostConfig,
            });

            posManager.openPosition({
              id: `ORD-${i}-${Date.now().toString().slice(-4)}`,
              asset: symbol,
              strategy: strategyId,
              side: evalResult.signal,
              type: evalResult.signal,
              rawEntryPrice,
              entryPrice: entryFillPrice,
              entryFillPrice,
              entrySlippagePct: Number(entrySlippagePct.toFixed(4)),
              entrySlippageAmount: Number(entrySlippageAmount.toFixed(2)),
              quantity: positionSize.quantity,
              sl: stopLossPrice,
              tp: takeProfitPrice,
              entryTime: candleTimeStr,
              entryTimestamp: currentCandle.time,
              signalTimestamp: currentCandle.time,
              entryCost: costRes.totalCost,
              auditTrail: {
                signalTimestamp: currentCandle.time,
                signalCandleTime: candleTimeStr,
                signalScore: score,
                signalReason: evalResult.reason,
                rawEntryPrice,
                entryFillPrice,
                entrySlippagePct: Number(entrySlippagePct.toFixed(4)),
                entrySlippageAmount: Number(entrySlippageAmount.toFixed(2)),
              },
            });

            riskEngine.recordNewEntry();
          }
        } else {
          // Schedule pending order to fill at Next Candle Open (Default)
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
  if (posManager.activePositions.length > 0 && eligibleCandles.length > 0) {
    const finalCandle = eligibleCandles[eligibleCandles.length - 1];
    const finalCandleTimeStr = finalCandle.timeStr || new Date(finalCandle.time * 1000).toISOString();
    const openPositionsToClose = [...posManager.activePositions];

    openPositionsToClose.forEach((pos) => {
      const rawExitPrice = finalCandle.close;
      const exitFillPrice = executionSim.calculateExitFillPrice(rawExitPrice, pos.side || pos.type);
      const exitSlippagePct = rawExitPrice > 0 ? (Math.abs(exitFillPrice - rawExitPrice) / rawExitPrice) * 100 : 0;
      const exitSlippageAmount = Math.abs(exitFillPrice - rawExitPrice) * pos.quantity;

      const entrySlippagePct = pos.entrySlippagePct || 0;
      const entrySlippageAmount = pos.entrySlippageAmount || 0;
      const actualSlippagePct = Number((entrySlippagePct + exitSlippagePct).toFixed(4));
      const actualSlippageAmount = Number((entrySlippageAmount + exitSlippageAmount).toFixed(2));

      const exitTurnover = exitFillPrice * pos.quantity;
      const exitCostRes = calculateTransactionCosts(exitTurnover, (pos.side || pos.type) === 'BUY', {
        preset: costPreset,
        ...customCostConfig,
      });

      const grossPnl = (pos.side || pos.type) === 'BUY'
        ? (exitFillPrice - pos.entryPrice) * pos.quantity
        : (pos.entryPrice - exitFillPrice) * pos.quantity;

      const netPnl = grossPnl - pos.entryCost - exitCostRes.totalCost;
      capital += netPnl;

      riskEngine.recordCompletedTrade(netPnl);

      posManager.closePosition(pos.id, {
        exitTime: finalCandleTimeStr,
        exitTimestamp: finalCandle.time,
        rawExitPrice,
        exitPrice: exitFillPrice,
        exitFillPrice,
        exitReason: 'END_OF_DATA',
        exitCost: exitCostRes.totalCost,
        entrySlippagePct,
        exitSlippagePct: Number(exitSlippagePct.toFixed(4)),
        entrySlippageAmount,
        exitSlippageAmount: Number(exitSlippageAmount.toFixed(2)),
        actualSlippagePct,
        actualSlippageAmount,
        slippageAmount: actualSlippageAmount,
        isGapThrough: false,
        isIncompleteSession: true,
        assumptionNote: 'Session terminated prior to standard intraday 15:15 IST square-off time; forced liquidation at final available candle (END_OF_DATA).',
        balanceAfter: Number(capital.toFixed(2)),
      });
    });

    if (equityCurve.length > 0) {
      equityCurve[equityCurve.length - 1].equity = Number(capital.toFixed(2));
    }
  }

  const hasIncompleteSessionTrades = posManager.completedTrades.some((t) => t.exitReason === 'END_OF_DATA' || t.isIncompleteSession);
  const sessionIntegrity = {
    hasIncompleteSession: hasIncompleteSessionTrades,
    isCompleteSession: !hasIncompleteSessionTrades,
    incompleteTradesCount: posManager.completedTrades.filter((t) => t.exitReason === 'END_OF_DATA' || t.isIncompleteSession).length,
    warning: hasIncompleteSessionTrades
      ? 'Results include an incomplete final trading session (END_OF_DATA) and may not be comparable to a full intraday session.'
      : null,
  };

  if (config.strictSessionCompleteness && hasIncompleteSessionTrades) {
    return {
      success: false,
      error: 'Strict validation rejected: Backtest includes an incomplete final trading session terminated at END_OF_DATA prior to standard 15:15 IST square-off.',
      code: 'INCOMPLETE_FINAL_SESSION',
      sessionIntegrity,
    };
  }

  // STEP 4: ANALYZE PERFORMANCE METRICS & BENCHMARK
  const analytics = analyzePerformance(posManager.completedTrades, equityCurve, initialCapital, tradableCandles);

  const firstTradableCandle = tradableCandles[0];
  const lastTradableCandle = tradableCandles[tradableCandles.length - 1];

  const requestedRange = {
    fromDate: config.fromDate || (firstTradableCandle ? getISTDateString(firstTradableCandle.time) : null),
    toDate: config.toDate || (lastTradableCandle ? getISTDateString(lastTradableCandle.time) : null),
    timezone: 'Asia/Kolkata',
  };

  const actualDataRange = {
    firstCandle: firstTradableCandle ? (firstTradableCandle.timeStr || new Date(firstTradableCandle.time * 1000).toISOString()) : null,
    lastCandle: lastTradableCandle ? (lastTradableCandle.timeStr || new Date(lastTradableCandle.time * 1000).toISOString()) : null,
    firstCandleTime: firstTradableCandle ? firstTradableCandle.time : null,
    lastCandleTime: lastTradableCandle ? lastTradableCandle.time : null,
  };

  const warmup = {
    warmupCandlesUsed,
    warmupStart,
    warmupStartTime,
  };

  const tradingDays = countTradingDaysObserved(tradableCandles);

  return {
    success: true,
    sessionIntegrity,
    config: {
      symbol,
      strategyId,
      timeframe,
      fromDate: requestedRange.fromDate,
      toDate: requestedRange.toDate,
      timezone: 'Asia/Kolkata',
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
    requestedRange,
    actualDataRange,
    warmup,
    candlesProcessed: tradableCandles.length,
    tradingDays,
    totalTrades: posManager.completedTrades.length,
    pnl: analytics.summary.netPnl,
    netPnl: analytics.summary.netPnl,
    fees: analytics.summary.totalCharges || 0,
    profitFactor: analytics.summary.profitFactor,
    maxDrawdown: analytics.summary.maxDrawdownPct,
    expectancy: analytics.summary.expectancy,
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
