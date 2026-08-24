/**
 * Execution Simulator Module
 * Simulates order fills, slippage, gap-through stop losses, and intrabar SL/TP collision rules.
 */

export class ExecutionSimulator {
  constructor(config = {}) {
    this.executionModel = config.executionModel || 'NEXT_CANDLE_OPEN'; // 'NEXT_CANDLE_OPEN' | 'SAME_CANDLE_CLOSE'
    this.slippagePct = config.slippagePct ?? 0.05; // 0.05% default slippage
    this.collisionMode = config.collisionMode || 'CONSERVATIVE'; // 'CONSERVATIVE' | 'OPTIMISTIC'
  }

  /**
   * Calculate fill price for order entry with slippage
   */
  calculateEntryFillPrice(rawPrice, side) {
    const slippageMultiplier = side === 'BUY' ? 1 + this.slippagePct / 100 : 1 - this.slippagePct / 100;
    return Number((rawPrice * slippageMultiplier).toFixed(2));
  }

  /**
   * Calculate fill price for order exit with slippage
   */
  calculateExitFillPrice(rawPrice, side) {
    // Exiting BUY position = Selling -> lower price fill
    // Exiting SELL position = Buying back -> higher price fill
    const slippageMultiplier = side === 'BUY' ? 1 - this.slippagePct / 100 : 1 + this.slippagePct / 100;
    return Number((rawPrice * slippageMultiplier).toFixed(2));
  }

  /**
   * Evaluate active position against current OHLC candle for SL / TP / Gap-through exits
   */
  evaluateCandleExit(position, candle) {
    const isBuy = position.type === 'BUY';
    const slHit = isBuy ? candle.low <= position.sl : candle.high >= position.sl;
    const tpHit = isBuy ? candle.high >= position.tp : candle.low <= position.tp;

    if (!slHit && !tpHit) {
      return { triggered: false };
    }

    // CONSERVATIVE vs OPTIMISTIC Collision Resolution
    if (slHit && tpHit) {
      if (this.collisionMode === 'OPTIMISTIC') {
        const exitPrice = this.calculateExitFillPrice(position.tp, position.type);
        return {
          triggered: true,
          reason: 'Take Profit Target Hit (Optimistic Intrabar Collision Rule) 🎯',
          exitPrice,
          isGapThrough: false,
          isAmbiguousIntrabarExit: true,
          intrabarResolution: 'OPTIMISTIC_TP',
          intrabarSequenceKnown: false,
          modeledExitSequence: 'TP_FIRST',
          assumptionNote: 'The simulator selected TP first as an optimistic modeling assumption; actual tick sequence is unknown from OHLC data.',
        };
      } else {
        // CONSERVATIVE default
        const exitPrice = this.calculateExitFillPrice(position.sl, position.type);
        return {
          triggered: true,
          reason: 'Stop Loss Hit (Conservative Intrabar Collision Rule) 🛑',
          exitPrice,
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

      const exitPrice = this.calculateExitFillPrice(rawExitPrice, position.type);
      return {
        triggered: true,
        reason: isGapThrough ? 'Gap-Through Stop Loss Hit 🛑⚡' : 'Stop Loss Hit 🛑',
        exitPrice,
        isGapThrough,
        isAmbiguousIntrabarExit: false,
        intrabarResolution: 'EXACT_SINGLE_TRIGGER',
        intrabarSequenceKnown: true,
        modeledExitSequence: 'SINGLE_TRIGGER',
      };
    }

    // TP Hit
    const exitPrice = this.calculateExitFillPrice(position.tp, position.type);
    return {
      triggered: true,
      reason: 'Take Profit Target Hit 🎯',
      exitPrice,
      isGapThrough: false,
      isAmbiguousIntrabarExit: false,
      intrabarResolution: 'EXACT_SINGLE_TRIGGER',
      intrabarSequenceKnown: true,
      modeledExitSequence: 'SINGLE_TRIGGER',
    };
  }
}
