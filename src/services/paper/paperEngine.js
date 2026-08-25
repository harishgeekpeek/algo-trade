/**
 * Production-Grade Paper Trading Engine (Phase 12 Core Audit Fixed)
 * Real-time paper simulator using live market data without sending real broker orders.
 * Reuses existing Strategy Engine, Risk Engine, Execution Simulator, and Transaction Cost Engine.
 * Enforces TRADING_MODE = 'PAPER' safety guard.
 * Real mark-to-market unrealized P&L calculations & capital reservation accounting.
 */

import { evaluateStrategy } from '../strategyEngine.js';
import { RiskEngine } from '../backtesting/riskEngine.js';
import { ExecutionSimulator } from '../backtesting/executionSimulator.js';
import { calculateTransactionCosts } from '../backtesting/transactionCostEngine.js';
import { calculatePositionSize } from '../backtesting/positionSizer.js';
import { getISTDateString, getTimeframeSeconds } from '../backtesting/tradingCalendar.js';

export const TRADING_MODE = 'PAPER';

export class PaperTradingSession {
  constructor(config = {}) {
    if (TRADING_MODE !== 'PAPER') {
      throw new Error('CRITICAL SAFETY BREACH: Live trading mode is disabled. TRADING_MODE must be PAPER.');
    }

    this.sessionId = config.sessionId || `PAPER-SESS-${Date.now()}`;
    this.userId = config.userId || 'ACT-492104';
    this.status = config.status || 'CREATED'; // CREATED | RUNNING | PAUSED | STOPPED | COMPLETED | ERROR
    this.symbols = config.symbols || ['RELIANCE', 'TCS', 'INFY', 'HDFCBANK', 'NIFTY50', 'BANKNIFTY'];
    this.timeframe = config.timeframe || '5m';
    this.strategy = config.strategy || 'MULTI_CONFLUENCE';
    this.strategyParameters = config.strategyParameters || {};

    this.initialCapital = config.initialCapital || 100000;
    this.availableCapital = config.availableCapital !== undefined ? config.availableCapital : (config.initialCapital || 100000);
    this.realizedPnL = config.realizedPnL !== undefined ? config.realizedPnL : 0;
    this.unrealizedPnL = 0;

    this.maxOpenPositions = config.maxOpenPositions || 5;
    this.riskPerTradePct = config.riskPerTradePct || 1.0;
    this.costPreset = config.costPreset || 'INDIAN_EQUITY_MIS_V1';
    this.executionModel = config.executionModel || 'NEXT_CANDLE_OPEN';
    this.slippagePct = config.slippagePct ?? 0.05;

    // Sub-engines
    this.riskEngine = new RiskEngine({
      maxOpenPositions: this.maxOpenPositions,
      isIntradayMode: true,
      lastEntryTimeStr: '15:00',
      squareOffTimeStr: '15:15',
    });

    if (config.riskEngineState) {
      this.riskEngine.currentDateKey = config.riskEngineState.currentDateKey || null;
      this.riskEngine.dailyTradesCount = config.riskEngineState.dailyTradesCount || 0;
      this.riskEngine.dailyRealizedPnL = config.riskEngineState.dailyRealizedPnL || 0;
      this.riskEngine.isDailyLossLimitBreached = config.riskEngineState.isDailyLossLimitBreached || false;
    }

    this.executionSim = new ExecutionSimulator({
      executionModel: this.executionModel,
      slippagePct: this.slippagePct,
      collisionMode: 'CONSERVATIVE',
    });

    // Idempotency tracking set: "symbol:timeframe:timestamp"
    this.processedCandlesSet = new Set(config.processedCandles || []);
    // Strictly monotonic chronological tracking: "symbol:timeframe" -> lastProcessedCandleTimestamp
    this.lastProcessedTimestamps = new Map(
      config.lastProcessedTimestamps
        ? (Array.isArray(config.lastProcessedTimestamps) ? config.lastProcessedTimestamps : Object.entries(config.lastProcessedTimestamps))
        : []
    );
    this.openPositions = new Map(
      config.openPositions
        ? (Array.isArray(config.openPositions) ? config.openPositions.map((p) => [p.id, p]) : Object.entries(config.openPositions))
        : []
    );
    this.completedTrades = config.completedTrades || [];
    this.pendingOrders = new Map(
      config.pendingOrders
        ? (Array.isArray(config.pendingOrders) ? config.pendingOrders : Object.entries(config.pendingOrders))
        : []
    );
    this.signalsAuditLog = config.signalsAuditLog || [];
    this.lastExitTimestamps = new Map(); // asset -> { timestamp, exitType, exitReason }
    this.connectionStatus = 'DATA_CONNECTED'; // DATA_CONNECTED | DATA_DELAYED | DATA_DISCONNECTED

    // Persistence hooks (optional database callbacks)
    this.onPositionOpened = config.onPositionOpened || null;
    this.onPositionClosed = config.onPositionClosed || null;
    this.onStateUpdated = config.onStateUpdated || null;
  }

  startSession() {
    this.status = 'RUNNING';
  }

  pauseSession() {
    this.status = 'PAUSED';
  }

  stopSession() {
    this.status = 'STOPPED';
  }

  /**
   * Main Candle Ingestion Entry Point with Strict Idempotency & Chronological Order Protection
   */
  async processCandle(candle) {
    if (this.status !== 'RUNNING') {
      return { processed: false, reason: `Session is ${this.status}.` };
    }

    if (!candle || !candle.symbol || !candle.time || !candle.close) {
      return { processed: false, reason: 'Invalid or incomplete candle.' };
    }

    const symbolKey = `${candle.symbol.toUpperCase()}:${this.timeframe}`;
    const idempotencyKey = `${symbolKey}:${candle.time}`;
    const candleTimeStr = candle.timeStr || new Date(candle.time * 1000).toISOString();

    // 1. ATOMIC IDEMPOTENCY SET CHECK (Restored and verified across server restarts)
    if (this.processedCandlesSet.has(idempotencyKey)) {
      const violationReason = `Duplicate candle ${idempotencyKey} ignored by Idempotency Guard.`;
      this.signalsAuditLog.push({
        symbol: candle.symbol,
        timestamp: candle.time,
        signal: 'CANDLE_INGESTION_REJECTED',
        reason: violationReason,
      });

      return {
        processed: false,
        reason: violationReason,
        isDuplicate: true,
        isOutOfOrder: false,
      };
    }

    // 2. STRICT MONOTONIC CHRONOLOGICAL ORDER INVARIANT
    // Inbound candle timestamps must strictly ascend: candle.time > lastProcessedCandleTimestamp
    const lastTimestamp = this.lastProcessedTimestamps.get(symbolKey);
    if (lastTimestamp !== undefined && candle.time <= lastTimestamp) {
      const isDuplicate = candle.time === lastTimestamp;
      const violationReason = isDuplicate
        ? `Duplicate candle ${idempotencyKey} ignored by Idempotency Guard.`
        : `Out-of-order candle rejected: Arrived with timestamp ${candle.time} (${candleTimeStr}), but engine already processed up to ${lastTimestamp}. Strictly monotonic chronological ordering required.`;

      this.signalsAuditLog.push({
        symbol: candle.symbol,
        timestamp: candle.time,
        signal: 'CANDLE_INGESTION_REJECTED',
        reason: violationReason,
      });

      return {
        processed: false,
        reason: violationReason,
        isOutOfOrder: !isDuplicate,
        isDuplicate,
      };
    }

    this.lastProcessedTimestamps.set(symbolKey, candle.time);
    this.processedCandlesSet.add(idempotencyKey);

    const dateKey = getISTDateString(candle.time) || candleTimeStr.split('T')[0];
    this.riskEngine.checkNewDay(dateKey);

    // STEP A: FILL PENDING ORDERS ON CANDLE OPEN (NEXT_CANDLE_OPEN)
    if (this.pendingOrders.has(candle.symbol.toUpperCase()) && this.executionModel === 'NEXT_CANDLE_OPEN') {
      const pending = this.pendingOrders.get(candle.symbol.toUpperCase());
      this.pendingOrders.delete(candle.symbol.toUpperCase());

      // STRICT NEXT-CANDLE INVARIANT: Order can ONLY be filled by the immediate next candle (i+1) on the same date.
      // Missing provenance metadata (expectedFillTimestamp / signalDate) or timing mismatches trigger instant cancellation.
      const hasRequiredMetadata =
        Number.isFinite(pending.expectedFillTimestamp) &&
        typeof pending.signalDate === 'string';

      const isExactNextCandle =
        hasRequiredMetadata &&
        candle.time === pending.expectedFillTimestamp;

      const isSameDate =
        hasRequiredMetadata &&
        dateKey === pending.signalDate;

      const isExpired = Number.isFinite(pending.expiresAt)
        ? (candle.time > pending.expiresAt)
        : false;

      const isOvernightOrSkipped = !hasRequiredMetadata || !isExactNextCandle || !isSameDate || isExpired;
      const riskCheck = this.riskEngine.canOpenNewPosition(this.openPositions.size, candle.time);

      if (isOvernightOrSkipped || !riskCheck.allowed) {
        const rejectionReason = !hasRequiredMetadata
          ? 'Pending order cancelled: Missing required next-candle provenance metadata'
          : (!isSameDate
            ? `Pending order from ${pending.signalDate} cancelled (Overnight survival prohibited)`
            : (!isExactNextCandle
              ? `Pending order missed expected next candle ${pending.expectedFillTimestamp} (arrived at ${candle.time})`
              : (isExpired ? 'Pending order expired before execution' : riskCheck.reason)));

        this.signalsAuditLog.push({
          symbol: candle.symbol,
          timestamp: candle.time,
          signal: 'ORDER_EXPIRED_OR_REJECTED',
          reason: rejectionReason,
        });
      } else {
        const rawEntryPrice = candle.open;
        const entryFillPrice = this.executionSim.calculateEntryFillPrice(candle.open, pending.side);
        const entrySlippagePct = rawEntryPrice > 0 ? Number((Math.abs(entryFillPrice - rawEntryPrice) / rawEntryPrice * 100).toFixed(4)) : 0;

        const posSize = calculatePositionSize({
          sizingModel: 'FIXED_CAPITAL_ALLOCATION',
          capital: this.availableCapital,
          allocationPct: 15,
          riskPerTradePct: this.riskPerTradePct,
          entryPrice: entryFillPrice,
          stopLossPrice: pending.stopLoss,
        });

        const entrySlippageAmount = Number((Math.abs(entryFillPrice - rawEntryPrice) * posSize.quantity).toFixed(2));

        if (posSize.tradeCapital > 0 && this.availableCapital >= posSize.tradeCapital) {
          const costRes = calculateTransactionCosts(posSize.tradeCapital, pending.side === 'SELL', { preset: this.costPreset });
          const signalTs = pending.signalTimestamp || (pending.auditTrail && pending.auditTrail.signalTimestamp) || candle.time;
          const positionId = `PAPER-POS-${this.sessionId}-${candle.symbol.toUpperCase()}-${signalTs}`;

          const position = {
            id: positionId,
            asset: candle.symbol.toUpperCase(),
            symbol: candle.symbol.toUpperCase(),
            side: pending.side,
            type: pending.side,
            rawEntryPrice,
            entryPrice: entryFillPrice,
            entrySlippagePct,
            entrySlippageAmount,
            quantity: posSize.quantity,
            sl: pending.stopLoss,
            tp: pending.takeProfit,
            entryTime: candleTimeStr,
            entryTimestamp: candle.time,
            signalTimestamp: signalTs,
            entryCost: costRes.totalCost,
            auditTrail: pending.auditTrail,
          };

          this.availableCapital -= posSize.tradeCapital;
          this.openPositions.set(positionId, position);
          this.riskEngine.recordNewEntry();

          if (typeof this.onPositionOpened === 'function') {
            try {
              await this.onPositionOpened(position, posSize.tradeCapital);
            } catch (e) {
              console.error(`[PaperEngine:${this.sessionId}] Error in onPositionOpened hook:`, e.message);
            }
          }
        }
      }
    }

    // STEP B: EVALUATE ACTIVE POSITIONS FOR EXITS (SL / TP / 15:15 IST SQUARE-OFF)
    const openPosEntries = Array.from(this.openPositions.entries());

    for (const [posId, pos] of openPosEntries) {
      if (pos.asset !== candle.symbol.toUpperCase()) continue;

      let exitResult = this.executionSim.evaluateCandleExit(pos, candle);

      if (!exitResult.triggered && this.riskEngine.isSquareOffTime(candle.time)) {
        const rawExitPrice = candle.close;
        const exitFillPrice = this.executionSim.calculateExitFillPrice(rawExitPrice, pos.side || pos.type);
        const exitSlippagePct = rawExitPrice > 0 ? Number((Math.abs(exitFillPrice - rawExitPrice) / rawExitPrice * 100).toFixed(4)) : 0;
        const exitSlippageAmount = Number((Math.abs(exitFillPrice - rawExitPrice) * pos.quantity).toFixed(2));

        exitResult = {
          triggered: true,
          reason: 'Intraday 15:15 IST Auto Square-Off ⏰',
          rawExitPrice,
          exitPrice: exitFillPrice,
          exitFillPrice,
          exitSlippagePct,
          exitSlippageAmount,
          isGapThrough: false,
        };
      }

      if (exitResult.triggered) {
        try {
          const rawExitPrice = exitResult.rawExitPrice || exitResult.exitPrice;
          const exitSlippagePct = exitResult.exitSlippagePct !== undefined ? exitResult.exitSlippagePct : 0;
          const exitSlippageAmount = exitResult.exitSlippageAmount !== undefined ? exitResult.exitSlippageAmount : 0;
          const entrySlippagePct = pos.entrySlippagePct || 0;
          const entrySlippageAmount = pos.entrySlippageAmount || 0;

          const actualSlippagePct = Number((entrySlippagePct + exitSlippagePct).toFixed(4));
          const actualSlippageAmount = Number((entrySlippageAmount + exitSlippageAmount).toFixed(2));

          const exitTurnover = exitResult.exitPrice * pos.quantity;
          const exitCostRes = calculateTransactionCosts(exitTurnover, (pos.side || pos.type) === 'BUY', { preset: this.costPreset });

          const grossPnl = (pos.side || pos.type) === 'BUY'
            ? (exitResult.exitPrice - pos.entryPrice) * pos.quantity
            : (pos.entryPrice - exitResult.exitPrice) * pos.quantity;

          const netPnl = grossPnl - pos.entryCost - exitCostRes.totalCost;

          this.availableCapital += (pos.entryPrice * pos.quantity) + netPnl;
          this.realizedPnL += netPnl;
          this.riskEngine.recordCompletedTrade(netPnl);

          const completedTrade = {
            id: pos.id,
            asset: pos.asset,
            symbol: pos.asset,
            side: pos.side || pos.type,
            type: pos.type || pos.side,
            rawEntryPrice: pos.rawEntryPrice || pos.entryPrice,
            entryPrice: pos.entryPrice,
            rawExitPrice,
            exitPrice: exitResult.exitPrice,
            quantity: pos.quantity,
            grossPnl: Number(grossPnl.toFixed(2)),
            totalCharges: Number((pos.entryCost + exitCostRes.totalCost).toFixed(2)),
            entryCost: Number(pos.entryCost.toFixed(2)),
            exitCost: Number(exitCostRes.totalCost.toFixed(2)),
            netPnl: Number(netPnl.toFixed(2)),
            exitReason: exitResult.reason,
            entryTime: pos.entryTime,
            exitTime: candleTimeStr,
            signalTimestamp: pos.signalTimestamp ?? pos.auditTrail?.signalTimestamp ?? null,
            entryTimestamp: pos.entryTimestamp,
            exitTimestamp: candle.time,
            isAmbiguousIntrabarExit: exitResult.isAmbiguousIntrabarExit || false,
            intrabarResolution: exitResult.intrabarResolution || 'EXACT_SINGLE_TRIGGER',
            intrabarSequenceKnown: exitResult.intrabarSequenceKnown ?? true,
            modeledExitSequence: exitResult.modeledExitSequence || 'SINGLE_TRIGGER',
            assumptionNote: exitResult.assumptionNote || null,
            entrySlippagePct,
            exitSlippagePct,
            entrySlippageAmount,
            exitSlippageAmount,
            actualSlippagePct,
            actualSlippageAmount,
            slippage: actualSlippagePct,
            slippagePct: actualSlippagePct,
            slippageAmount: actualSlippageAmount,
            auditTrail: {
              ...pos.auditTrail,
              signalTimestamp: pos.signalTimestamp ?? pos.auditTrail?.signalTimestamp ?? null,
              exitCandleTime: candleTimeStr,
              exitReason: exitResult.reason,
            },
          };

          this.completedTrades.push(completedTrade);
          this.openPositions.delete(posId);
          this.lastExitTimestamps.set(pos.asset, {
            timestamp: candle.time,
            exitType: pos.type,
            exitReason: exitResult.reason,
          });

          if (typeof this.onPositionClosed === 'function') {
            try {
              await this.onPositionClosed(completedTrade, pos);
            } catch (e) {
              console.error(`[PaperEngine:${this.sessionId}] Error in onPositionClosed hook:`, e.message);
            }
          }
        } catch (err) {
          console.error(`[PaperEngine:${this.sessionId}] Error executing position exit:`, err.message);
        }
      }
    }

    // STEP C: EVALUATE STRATEGY SIGNALS AT CANDLE CLOSE
    if (candle.historicalCandles && candle.historicalCandles.length >= 25) {
      const evalRes = evaluateStrategy(candle.historicalCandles, this.strategy, this.strategyParameters);
      const score = evalRes.signalScore ?? evalRes.confidence ?? 0;
      const isSignalFired = (evalRes.signal === 'BUY' || evalRes.signal === 'SELL') && score >= 70;

      // Audit Log Record
      this.signalsAuditLog.push({
        symbol: candle.symbol,
        timestamp: candle.time,
        signal: evalRes.signal,
        score,
        reason: evalRes.reason,
        indicators: evalRes.indicators || {},
      });

      const hasPos = Array.from(this.openPositions.values()).some((p) => p.asset === candle.symbol.toUpperCase());
      const lastExit = this.lastExitTimestamps.get(candle.symbol.toUpperCase());
      const isExitOnSameCandle = lastExit && lastExit.timestamp === candle.time;

      // 🛡️ RE-ENTRY COOLDOWN GUARD: Cannot immediately place pending order on the exact same candle an exit occurred
      if (isSignalFired && !hasPos && !isExitOnSameCandle) {
        const riskCheck = this.riskEngine.canOpenNewPosition(this.openPositions.size, candle.time);

        if (riskCheck.allowed) {
          const sl = evalRes.stopLoss || (evalRes.signal === 'BUY' ? candle.close * 0.992 : candle.close * 1.008);
          const tp = evalRes.takeProfit || (evalRes.signal === 'BUY' ? candle.close * 1.020 : candle.close * 0.980);

          const tfSec = getTimeframeSeconds(this.timeframe);
          const expectedFillTimestamp = candle.time + tfSec;
          this.pendingOrders.set(candle.symbol.toUpperCase(), {
            side: evalRes.signal,
            stopLoss: sl,
            takeProfit: tp,
            signalTimestamp: candle.time,
            signalDate: dateKey,
            expectedFillTimestamp,
            expiresAt: expectedFillTimestamp,
            auditTrail: { signalTime: candleTimeStr, signalTimestamp: candle.time, score, reason: evalRes.reason },
          });
        }
      }
    }

    if (typeof this.onStateUpdated === 'function') {
      try {
        await this.onStateUpdated({
          sessionId: this.sessionId,
          status: this.status,
          availableCapital: this.availableCapital,
          realizedPnL: this.realizedPnL,
          trades: this.completedTrades,
          openPositions: Array.from(this.openPositions.values()),
          pendingOrders: Array.from(this.pendingOrders.entries()),
          signalsAuditLog: this.signalsAuditLog,
          riskEngineState: {
            currentDateKey: this.riskEngine.currentDateKey,
            dailyTradesCount: this.riskEngine.dailyTradesCount,
            dailyRealizedPnL: this.riskEngine.dailyRealizedPnL,
            isDailyLossLimitBreached: this.riskEngine.isDailyLossLimitBreached,
          },
          processedCandles: Array.from(this.processedCandlesSet),
          lastProcessedTimestamps: Array.from(this.lastProcessedTimestamps.entries()),
        });
      } catch (e) {
        console.error(`[PaperEngine:${this.sessionId}] Error in onStateUpdated hook:`, e.message);
      }
    }

    return {
      processed: true,
      openPositionsCount: this.openPositions.size,
      completedTradesCount: this.completedTrades.length,
      availableCapital: this.availableCapital,
      realizedPnL: this.realizedPnL,
    };
  }

  getPortfolioState(latestPrices = {}) {
    let currentUnrealizedPnL = 0;
    let reservedCapital = 0;
    const positionsList = Array.from(this.openPositions.values());

    positionsList.forEach((pos) => {
      const currentPrice = latestPrices[pos.asset] || latestPrices[pos.asset.toLowerCase()] || pos.entryPrice;
      const posUnrealized = pos.type === 'BUY'
        ? (currentPrice - pos.entryPrice) * pos.quantity
        : (pos.entryPrice - currentPrice) * pos.quantity;

      currentUnrealizedPnL += posUnrealized;
      reservedCapital += (pos.entryPrice * pos.quantity);
    });

    const totalEquity = this.availableCapital + reservedCapital + currentUnrealizedPnL;

    return {
      sessionId: this.sessionId,
      status: this.status,
      initialCapital: this.initialCapital,
      availableCapital: Number(this.availableCapital.toFixed(2)),
      reservedCapital: Number(reservedCapital.toFixed(2)),
      realizedPnL: Number(this.realizedPnL.toFixed(2)),
      unrealizedPnL: Number(currentUnrealizedPnL.toFixed(2)),
      totalEquity: Number(totalEquity.toFixed(2)),
      openPositionsCount: this.openPositions.size,
      openPositions: positionsList,
      completedTradesCount: this.completedTrades.length,
      completedTrades: this.completedTrades,
      connectionStatus: this.connectionStatus,
    };
  }
}
