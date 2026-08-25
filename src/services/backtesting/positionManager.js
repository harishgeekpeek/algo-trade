/**
 * Position Manager Module (Phase 12 Core Audit Fixed)
 * Manages position lifecycle and records completed trades with full audit trails.
 * Standardizes on `side: 'BUY' | 'SELL'` and tracks granular entry/exit slippage.
 */

export class PositionManager {
  constructor() {
    this.activePositions = [];
    this.completedTrades = [];
  }

  get openPositionsCount() {
    return this.activePositions.length;
  }

  hasPositionForAsset(assetSymbol) {
    return this.activePositions.some((p) => p.asset.toUpperCase() === assetSymbol.toUpperCase());
  }

  /**
   * Open new position with complete audit log and slippage metadata
   */
  openPosition(posData) {
    const side = (posData.side || posData.type || 'BUY').toUpperCase();
    const rawEntryPrice = posData.rawEntryPrice ?? posData.entryPrice;
    const entryFillPrice = posData.entryFillPrice ?? posData.entryPrice;
    const entrySlippagePct = posData.entrySlippagePct ?? (rawEntryPrice > 0 ? (Math.abs(entryFillPrice - rawEntryPrice) / rawEntryPrice) * 100 : 0);
    const entrySlippageAmount = posData.entrySlippageAmount ?? (Math.abs(entryFillPrice - rawEntryPrice) * posData.quantity);

    const position = {
      id: posData.id || `POS-${Date.now().toString().slice(-6)}`,
      asset: posData.asset.toUpperCase(),
      strategy: posData.strategy || 'SMART_CONFLUENCE',
      side,
      type: side, // Backward compatibility alias
      rawEntryPrice: Number(rawEntryPrice.toFixed(2)),
      entryPrice: Number(entryFillPrice.toFixed(2)),
      entryFillPrice: Number(entryFillPrice.toFixed(2)),
      entrySlippagePct: Number(entrySlippagePct.toFixed(4)),
      entrySlippageAmount: Number(entrySlippageAmount.toFixed(2)),
      quantity: posData.quantity,
      sl: posData.sl,
      tp: posData.tp,
      entryTime: posData.entryTime,
      entryTimestamp: posData.entryTimestamp,
      signalTimestamp: posData.signalTimestamp ?? posData.auditTrail?.signalTimestamp ?? null,
      entryCost: posData.entryCost || 0,
      auditTrail: {
        ...posData.auditTrail,
        signalTimestamp: posData.signalTimestamp ?? posData.auditTrail?.signalTimestamp ?? null,
      },
    };

    this.activePositions.push(position);
    return position;
  }

  /**
   * Close position and record completed trade in trade ledger
   */
  closePosition(positionId, exitData) {
    const idx = this.activePositions.findIndex((p) => p.id === positionId);
    if (idx === -1) return null;

    const pos = this.activePositions[idx];
    this.activePositions.splice(idx, 1);

    const side = pos.side || pos.type || 'BUY';
    const rawExitPrice = exitData.rawExitPrice ?? exitData.exitPrice;
    const exitFillPrice = exitData.exitFillPrice ?? exitData.exitPrice;
    const exitSlippagePct = exitData.exitSlippagePct ?? (rawExitPrice > 0 ? (Math.abs(exitFillPrice - rawExitPrice) / rawExitPrice) * 100 : 0);
    const exitSlippageAmount = exitData.exitSlippageAmount ?? (Math.abs(exitFillPrice - rawExitPrice) * pos.quantity);

    const entrySlippagePct = pos.entrySlippagePct || 0;
    const entrySlippageAmount = pos.entrySlippageAmount || 0;
    const actualSlippagePct = Number((entrySlippagePct + exitSlippagePct).toFixed(4));
    const actualSlippageAmount = Number((entrySlippageAmount + exitSlippageAmount).toFixed(2));

    const grossPnl = side === 'BUY'
      ? (exitFillPrice - pos.entryPrice) * pos.quantity
      : (pos.entryPrice - exitFillPrice) * pos.quantity;

    const totalCosts = (pos.entryCost || 0) + (exitData.exitCost || 0);
    const netPnl = grossPnl - totalCosts;
    const pnlPct = (netPnl / (pos.entryPrice * pos.quantity)) * 100;

    const holdingDurationSec = exitData.exitTimestamp && pos.entryTimestamp
      ? exitData.exitTimestamp - pos.entryTimestamp
      : 0;

    const tradeRecord = {
      id: pos.id,
      tradeId: pos.id,
      symbol: pos.asset,
      strategy: pos.strategy,
      side,
      type: side, // Backward compatibility alias
      signalTimestamp: pos.signalTimestamp ?? pos.auditTrail?.signalTimestamp ?? null,
      entryTimestamp: pos.entryTimestamp,
      exitTimestamp: exitData.exitTimestamp,
      rawEntryPrice: pos.rawEntryPrice,
      entryPrice: pos.entryPrice,
      entryFillPrice: pos.entryFillPrice || pos.entryPrice,
      rawExitPrice: Number(rawExitPrice.toFixed(2)),
      exitPrice: Number(exitFillPrice.toFixed(2)),
      exitFillPrice: Number(exitFillPrice.toFixed(2)),
      entrySlippagePct: pos.entrySlippagePct || 0,
      exitSlippagePct: Number(exitSlippagePct.toFixed(4)),
      entrySlippageAmount: pos.entrySlippageAmount || 0,
      exitSlippageAmount: Number(exitSlippageAmount.toFixed(2)),
      actualSlippagePct,
      actualSlippageAmount,
      slippage: actualSlippageAmount, // Backward compatibility alias
      quantity: pos.quantity,
      stopLoss: pos.sl,
      target: pos.tp,
      entryTime: pos.entryTime,
      exitTime: exitData.exitTime,
      exitReason: exitData.exitReason,
      grossPnl: Number(grossPnl.toFixed(2)),
      brokerage: Number(((pos.entryCost + exitData.exitCost) * 0.5).toFixed(2)),
      taxesAndCharges: Number(totalCosts.toFixed(2)),
      fees: Number(totalCosts.toFixed(2)),
      netPnl: Number(netPnl.toFixed(2)),
      pnlPct: Number(pnlPct.toFixed(2)),
      holdingDurationSec,
      balanceAfter: exitData.balanceAfter,
      isAmbiguousIntrabarExit: exitData.isAmbiguousIntrabarExit || false,
      intrabarResolution: exitData.intrabarResolution || 'EXACT_SINGLE_TRIGGER',
      intrabarSequenceKnown: exitData.intrabarSequenceKnown ?? true,
      modeledExitSequence: exitData.modeledExitSequence || 'SINGLE_TRIGGER',
      assumptionNote: exitData.assumptionNote || null,
      auditTrail: {
        ...pos.auditTrail,
        exitCandleTime: exitData.exitTime,
        exitReason: exitData.exitReason,
        isGapThrough: exitData.isGapThrough || false,
        isAmbiguousIntrabarExit: exitData.isAmbiguousIntrabarExit || false,
        intrabarResolution: exitData.intrabarResolution || 'EXACT_SINGLE_TRIGGER',
        intrabarSequenceKnown: exitData.intrabarSequenceKnown ?? true,
        modeledExitSequence: exitData.modeledExitSequence || 'SINGLE_TRIGGER',
        assumptionNote: exitData.assumptionNote || null,
        rawEntryPrice: pos.rawEntryPrice,
        entryFillPrice: pos.entryFillPrice || pos.entryPrice,
        rawExitPrice: Number(rawExitPrice.toFixed(2)),
        exitFillPrice: Number(exitFillPrice.toFixed(2)),
        entrySlippagePct: pos.entrySlippagePct || 0,
        exitSlippagePct: Number(exitSlippagePct.toFixed(4)),
        actualSlippagePct,
        actualSlippageAmount,
      },
    };

    this.completedTrades.push(tradeRecord);
    return tradeRecord;
  }
}
