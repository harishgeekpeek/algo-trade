/**
 * Multi-Symbol Portfolio Backtester Module (Phase 4 - Phase 12 Core Audit Fixed)
 * Orchestrates portfolio-level intraday backtesting across multiple symbols simultaneously
 * with canonical timeframe resolution, standardized `side: 'BUY' | 'SELL'`,
 * reference-price slippage modeling, and combined equity curve calculations.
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
} from './tradingCalendar.js';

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

  const tfSec = getTimeframeSeconds(timeframe);

  const symbols = Object.keys(symbolsCandlesMap);
  if (symbols.length === 0) {
    return { success: false, error: 'No symbols provided for multi-symbol portfolio backtest.' };
  }

  // STEP 1: VALIDATE & NORMALIZE CANDLES FOR ALL SYMBOLS
  const validatedMap = {};
  const dataQualityMap = {};
  let masterTimestampsSet = new Set();

  symbols.forEach((sym) => {
    const val = validateAndNormalizeCandles(symbolsCandlesMap[sym], { timeframe });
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

  // STEP 1.5: DATE RANGE FILTERING & WARM-UP RESOLUTION
  let eligibleMasterTimestamps = sortedMasterTimestamps;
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

    // Exclude timestamps after toDate
    eligibleMasterTimestamps = sortedMasterTimestamps.filter((ts) => ts <= toDateEndTs);

    // Find first tradable timestamp index
    firstTradableIndex = eligibleMasterTimestamps.findIndex((ts) => ts >= fromDateStartTs);

    if (firstTradableIndex === -1) {
      return {
        success: false,
        error: `No valid multi-symbol trading candles found within requested date range (${config.fromDate} to ${config.toDate}).`,
      };
    }

    const warmupTimestamps = eligibleMasterTimestamps.slice(0, firstTradableIndex);
    warmupCandlesUsed = warmupTimestamps.length;
    if (warmupCandlesUsed > 0) {
      warmupStart = new Date(warmupTimestamps[0] * 1000).toISOString();
      warmupStartTime = warmupTimestamps[0];
    }
  }

  const tradableMasterTimestamps = eligibleMasterTimestamps.slice(firstTradableIndex);
  const startLoopIndex = Math.max(25, firstTradableIndex);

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

  let availableCapital = initialCapital;
  let reservedCapital = 0;
  const equityCurve = [];
  const pendingOrders = []; // List of pending multi-symbol orders
  const lastExitTimestamps = new Map();

  // STEP 3: STEP CANDLE-BY-CANDLE ACROSS MASTER TIMESTAMPS
  for (let tIdx = startLoopIndex; tIdx < eligibleMasterTimestamps.length; tIdx++) {
    const currentTime = eligibleMasterTimestamps[tIdx];
    const timeStr = new Date(currentTime * 1000).toISOString();
    const dateKey = getISTDateString(currentTime) || timeStr.split('T')[0];

    riskEngine.checkNewDay(dateKey);

    // EVENT STEP A: FILL PENDING MULTI-SYMBOL ORDERS (NEXT_CANDLE_OPEN Execution)
    if (pendingOrders.length > 0 && executionModel === 'NEXT_CANDLE_OPEN') {
      const ordersToProcess = [...pendingOrders];
      pendingOrders.length = 0; // Clear queue

      ordersToProcess.forEach((order) => {
        const symbolCandle = candleIndexMap[order.symbol]?.get(currentTime);
        if (!symbolCandle) return; // Gap / missing candle on this symbol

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

        const rawEntryPrice = symbolCandle.open;
        const entryFillPrice = executionSim.calculateEntryFillPrice(rawEntryPrice, order.side);
        const totalPortfolioEquity = availableCapital + reservedCapital;

        const positionSize = calculatePositionSize({
          sizingModel,
          capital: totalPortfolioEquity,
          allocationPct,
          riskPerTradePct,
          entryPrice: entryFillPrice,
          stopLossPrice: order.stopLoss,
        });

        const requiredCapital = positionSize.tradeCapital;

        // Portfolio Margin Guard: Verify available capital is strictly sufficient!
        if (requiredCapital > 0 && availableCapital >= requiredCapital) {
          availableCapital -= requiredCapital;
          reservedCapital += requiredCapital;

          const entrySlippagePct = rawEntryPrice > 0 ? (Math.abs(entryFillPrice - rawEntryPrice) / rawEntryPrice) * 100 : 0;
          const entrySlippageAmount = Math.abs(entryFillPrice - rawEntryPrice) * positionSize.quantity;
          const costRes = calculateTransactionCosts(requiredCapital, order.side === 'SELL', { preset: costPreset });

          posManager.openPosition({
            id: `PORT-${order.symbol}-${tIdx}-${Date.now().toString().slice(-4)}`,
            asset: order.symbol,
            strategy: strategyId,
            side: order.side,
            type: order.side,
            rawEntryPrice,
            entryPrice: entryFillPrice,
            entryFillPrice,
            entrySlippagePct: Number(entrySlippagePct.toFixed(4)),
            entrySlippageAmount: Number(entrySlippageAmount.toFixed(2)),
            quantity: positionSize.quantity,
            sl: order.stopLoss,
            tp: order.takeProfit,
            entryTime: timeStr,
            entryTimestamp: currentTime,
            signalTimestamp: order.signalTimestamp,
            entryCost: costRes.totalCost,
            auditTrail: {
              signalTimestamp: order.signalTimestamp,
              signalCandleTime: order.signalCandleTime,
              signalScore: order.signalScore,
              signalReason: order.signalReason,
              rawEntryPrice,
              entryFillPrice,
            },
          });

          riskEngine.recordNewEntry();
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
        const rawExitPrice = currentSymbolCandle.close;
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
        const exitCostRes = calculateTransactionCosts(exitTurnover, (pos.side || pos.type) === 'BUY', { preset: costPreset });

        const grossPnl = (pos.side || pos.type) === 'BUY'
          ? (exitFillPrice - pos.entryPrice) * pos.quantity
          : (pos.entryPrice - exitFillPrice) * pos.quantity;

        const netPnl = grossPnl - pos.entryCost - exitCostRes.totalCost;
        const returnedPrincipal = pos.entryPrice * pos.quantity;
        reservedCapital = Math.max(0, reservedCapital - returnedPrincipal);
        availableCapital += returnedPrincipal + netPnl;

        const totalEquityAfterTrade = availableCapital + reservedCapital;

        riskEngine.recordCompletedTrade(netPnl);
        lastExitTimestamps.set(pos.asset, currentTime);

        posManager.closePosition(pos.id, {
          exitTime: timeStr,
          exitTimestamp: currentTime,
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
          balanceAfter: Number(totalEquityAfterTrade.toFixed(2)),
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

    let currentUnrealizedPnL = 0;
    posManager.activePositions.forEach((pos) => {
      const symCandle = candleIndexMap[pos.asset]?.get(currentTime);
      const markPrice = symCandle ? symCandle.close : pos.entryPrice;
      const posUnrealized = (pos.side || pos.type) === 'BUY'
        ? (markPrice - pos.entryPrice) * pos.quantity
        : (pos.entryPrice - markPrice) * pos.quantity;
      currentUnrealizedPnL += posUnrealized;
    });

    const totalEquity = availableCapital + reservedCapital + currentUnrealizedPnL;

    equityCurve.push({
      time: currentTime,
      equity: Number(totalEquity.toFixed(2)),
      availableCapital: Number(availableCapital.toFixed(2)),
      reservedCapital: Number(reservedCapital.toFixed(2)),
      unrealizedPnL: Number(currentUnrealizedPnL.toFixed(2)),
    });
  }

  // STEP 3.5: FORCE SQUARE-OFF ANY OPEN POSITIONS ON FINAL TIMESTAMP (END_OF_DATA Exit Policy)
  if (posManager.activePositions.length > 0 && tradableMasterTimestamps.length > 0) {
    const finalTs = tradableMasterTimestamps[tradableMasterTimestamps.length - 1];
    const finalTimeStr = new Date(finalTs * 1000).toISOString();
    const openPositionsToClose = [...posManager.activePositions];

    openPositionsToClose.forEach((pos) => {
      const symCandle = candleIndexMap[pos.asset]?.get(finalTs);
      const rawExitPrice = symCandle ? symCandle.close : pos.entryPrice;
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
      availableCapital += (pos.reservedCapital || (pos.entryPrice * pos.quantity)) + netPnl;
      reservedCapital -= (pos.reservedCapital || (pos.entryPrice * pos.quantity));

      riskEngine.recordCompletedTrade(netPnl);

      posManager.closePosition(pos.id, {
        exitTime: finalTimeStr,
        exitTimestamp: finalTs,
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
        balanceAfter: Number((availableCapital + reservedCapital).toFixed(2)),
      });
    });

    if (equityCurve.length > 0) {
      equityCurve[equityCurve.length - 1].equity = Number((availableCapital + reservedCapital).toFixed(2));
      equityCurve[equityCurve.length - 1].availableCapital = Number(availableCapital.toFixed(2));
      equityCurve[equityCurve.length - 1].reservedCapital = Number(reservedCapital.toFixed(2));
      equityCurve[equityCurve.length - 1].unrealizedPnL = 0;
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
      error: 'Strict validation rejected: Multi-symbol backtest includes an incomplete final trading session terminated at END_OF_DATA prior to standard 15:15 IST square-off.',
      code: 'INCOMPLETE_FINAL_SESSION',
      sessionIntegrity,
    };
  }

  // STEP 4: PORTFOLIO PERFORMANCE ANALYTICS
  const analytics = analyzePerformance(posManager.completedTrades, equityCurve, initialCapital);

  const firstTradableTs = tradableMasterTimestamps[0];
  const lastTradableTs = tradableMasterTimestamps[tradableMasterTimestamps.length - 1];

  const requestedRange = {
    fromDate: config.fromDate || (firstTradableTs ? getISTDateString(firstTradableTs) : null),
    toDate: config.toDate || (lastTradableTs ? getISTDateString(lastTradableTs) : null),
    timezone: 'Asia/Kolkata',
  };

  const actualDataRange = {
    firstCandle: firstTradableTs ? new Date(firstTradableTs * 1000).toISOString() : null,
    lastCandle: lastTradableTs ? new Date(lastTradableTs * 1000).toISOString() : null,
    firstCandleTime: firstTradableTs || null,
    lastCandleTime: lastTradableTs || null,
  };

  const warmup = {
    warmupCandlesUsed,
    warmupStart,
    warmupStartTime,
  };

  const tradingDays = new Set(tradableMasterTimestamps.map((ts) => getISTDateString(ts))).size;

  return {
    success: true,
    sessionIntegrity,
    portfolioSymbols: symbols,
    requestedRange,
    actualDataRange,
    warmup,
    candlesProcessed: tradableMasterTimestamps.length,
    tradingDays,
    totalTrades: posManager.completedTrades.length,
    pnl: analytics.summary.netPnl,
    netPnl: analytics.summary.netPnl,
    fees: analytics.summary.totalCharges || 0,
    profitFactor: analytics.summary.profitFactor,
    maxDrawdown: analytics.summary.maxDrawdownPct,
    expectancy: analytics.summary.expectancy,
    dataQualityMap,
    summary: analytics.summary,
    trades: posManager.completedTrades,
    equityCurve,
    drawdownCurve: analytics.drawdownCurve,
    dailyPnLSeries: analytics.dailyPnLSeries,
  };
}
