/**
 * Execution Simulator Module (Phase 12 Core Audit Fixed)
 * Simulates order fills, empirical slippage, gap-through stop losses, and intrabar SL/TP collision rules.
 * Strictly calculates slippage relative to actual intended execution reference price (rawPrice).
 */

export class ExecutionSimulator {
  constructor(config = {}) {
    this.executionModel = config.executionModel || 'NEXT_CANDLE_OPEN'; // 'NEXT_CANDLE_OPEN' | 'SAME_CANDLE_CLOSE'
    this.slippagePct = config.slippagePct ?? 0.05; // 0.05% default slippage
    this.collisionMode = config.collisionMode || 'CONSERVATIVE'; // 'CONSERVATIVE' | 'OPTIMISTIC'
  }

  /**
   * Calculate fill price for order entry with slippage
   * BUY: pays higher price (rawPrice * (1 + slippage))
   * SELL: receives lower price (rawPrice * (1 - slippage))
   */
  calculateEntryFillPrice(rawPrice, side = 'BUY') {
    const isBuy = String(side).toUpperCase() === 'BUY';
    const slippageMultiplier = isBuy ? 1 + this.slippagePct / 100 : 1 - this.slippagePct / 100;
    return Number((rawPrice * slippageMultiplier).toFixed(2));
  }

  /**
   * Calculate fill price for order exit with slippage
   * Exiting BUY position = Selling -> receives lower price (rawPrice * (1 - slippage))
   * Exiting SELL position = Buying back -> pays higher price (rawPrice * (1 + slippage))
   */
  calculateExitFillPrice(rawPrice, side = 'BUY') {
    const isBuy = String(side).toUpperCase() === 'BUY';
    const slippageMultiplier = isBuy ? 1 - this.slippagePct / 100 : 1 + this.slippagePct / 100;
    return Number((rawPrice * slippageMultiplier).toFixed(2));
  }

  /**
   * Evaluate active position against current OHLC candle for SL / TP / Gap-through exits
   */
  evaluateCandleExit(position, candle) {
    const side = (position.side || position.type || 'BUY').toUpperCase();
    const isBuy = side === 'BUY';
    const slHit = isBuy ? candle.low <= position.sl : candle.high >= position.sl;
    const tpHit = isBuy ? candle.high >= position.tp : candle.low <= position.tp;

    if (!slHit && !tpHit) {
      return { triggered: false };
    }

    const qty = position.quantity || 1;

    // CONSERVATIVE vs OPTIMISTIC Collision Resolution
    if (slHit && tpHit) {
      if (this.collisionMode === 'OPTIMISTIC') {
        const rawExitPrice = position.tp;
        const exitFillPrice = this.calculateExitFillPrice(rawExitPrice, side);
        const exitSlippagePct = rawExitPrice > 0 ? Number((Math.abs(exitFillPrice - rawExitPrice) / rawExitPrice * 100).toFixed(4)) : 0;
        const exitSlippageAmount = Number((Math.abs(exitFillPrice - rawExitPrice) * qty).toFixed(2));

        return {
          triggered: true,
          reason: 'Take Profit Target Hit (Optimistic Intrabar Collision Rule) 🎯',
          rawExitPrice,
          exitPrice: exitFillPrice,
          exitFillPrice,
          exitSlippagePct,
          exitSlippageAmount,
          isGapThrough: false,
          isAmbiguousIntrabarExit: true,
          intrabarResolution: 'OPTIMISTIC_TP',
          intrabarSequenceKnown: false,
          modeledExitSequence: 'TP_FIRST',
          assumptionNote: 'The simulator selected TP first as an optimistic modeling assumption; actual tick sequence is unknown from OHLC data.',
        };
      } else {
        // CONSERVATIVE default: SL First
        const rawExitPrice = position.sl;
        const exitFillPrice = this.calculateExitFillPrice(rawExitPrice, side);
        const exitSlippagePct = rawExitPrice > 0 ? Number((Math.abs(exitFillPrice - rawExitPrice) / rawExitPrice * 100).toFixed(4)) : 0;
        const exitSlippageAmount = Number((Math.abs(exitFillPrice - rawExitPrice) * qty).toFixed(2));

        return {
          triggered: true,
          reason: 'Stop Loss Hit (Conservative Intrabar Collision Rule) 🛑',
          rawExitPrice,
          exitPrice: exitFillPrice,
          exitFillPrice,
          exitSlippagePct,
          exitSlippageAmount,
          isGapThrough: false,
          isAmbiguousIntrabarExit: true,
          intrabarResolution: 'CONSERVATIVE_SL',
          intrabarSequenceKnown: false,
          modeledExitSequence: 'SL_FIRST',
          assumptionNote: 'The simulator selected SL first as a conservative modeling assumption; actual tick sequence is unknown from OHLC data.',
        };
      }
    }

    // Single trigger handling with Gap-Through SL modeling
    if (slHit) {
      let rawExitPrice = position.sl;
      let isGapThrough = false;

      // Gap-Through SL Modeling: If candle open is already past SL, fill at candle open!
      if (isBuy && candle.open < position.sl) {
        rawExitPrice = candle.open;
        isGapThrough = true;
      } else if (!isBuy && candle.open > position.sl) {
        rawExitPrice = candle.open;
        isGapThrough = true;
      }

      const exitFillPrice = this.calculateExitFillPrice(rawExitPrice, side);
      const exitSlippagePct = rawExitPrice > 0 ? Number((Math.abs(exitFillPrice - rawExitPrice) / rawExitPrice * 100).toFixed(4)) : 0;
      const exitSlippageAmount = Number((Math.abs(exitFillPrice - rawExitPrice) * qty).toFixed(2));

      return {
        triggered: true,
        reason: isGapThrough ? 'Gap-Through Stop Loss Hit 🛑⚡' : 'Stop Loss Hit 🛑',
        rawExitPrice,
        exitPrice: exitFillPrice,
        exitFillPrice,
        exitSlippagePct,
        exitSlippageAmount,
        isGapThrough,
        isAmbiguousIntrabarExit: false,
        intrabarResolution: 'EXACT_SINGLE_TRIGGER',
        intrabarSequenceKnown: true,
        modeledExitSequence: 'SINGLE_TRIGGER',
      };
    }

    // Single trigger TP Hit
    const rawExitPrice = position.tp;
    const exitFillPrice = this.calculateExitFillPrice(rawExitPrice, side);
    const exitSlippagePct = rawExitPrice > 0 ? Number((Math.abs(exitFillPrice - rawExitPrice) / rawExitPrice * 100).toFixed(4)) : 0;
    const exitSlippageAmount = Number((Math.abs(exitFillPrice - rawExitPrice) * qty).toFixed(2));

    return {
      triggered: true,
      reason: 'Take Profit Target Hit 🎯',
      rawExitPrice,
      exitPrice: exitFillPrice,
      exitFillPrice,
      exitSlippagePct,
      exitSlippageAmount,
      isGapThrough: false,
      isAmbiguousIntrabarExit: false,
      intrabarResolution: 'EXACT_SINGLE_TRIGGER',
      intrabarSequenceKnown: true,
      modeledExitSequence: 'SINGLE_TRIGGER',
    };
  }
}
