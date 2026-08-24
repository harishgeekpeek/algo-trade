/**
 * Position Manager Module
 * Manages position lifecycle, trailing stop losses, and records completed trades with full audit trails.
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
   * Open new position with complete audit log metadata
   */
  openPosition(posData) {
    const position = {
      id: posData.id || `POS-${Date.now().toString().slice(-6)}`,
      asset: posData.asset.toUpperCase(),
      strategy: posData.strategy || 'SMART_CONFLUENCE',
      type: posData.type,
      entryPrice: posData.entryPrice,
      quantity: posData.quantity,
      sl: posData.sl,
      tp: posData.tp,
      entryTime: posData.entryTime,
      entryTimestamp: posData.entryTimestamp,
      entryCost: posData.entryCost || 0,
      auditTrail: posData.auditTrail || {},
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

    const grossPnl = pos.type === 'BUY'
      ? (exitData.exitPrice - pos.entryPrice) * pos.quantity
      : (pos.entryPrice - exitData.exitPrice) * pos.quantity;

    const totalCosts = (pos.entryCost || 0) + (exitData.exitCost || 0);
    const netPnl = grossPnl - totalCosts;
    const pnlPct = (netPnl / (pos.entryPrice * pos.quantity)) * 100;

    const holdingDurationSec = exitData.exitTimestamp && pos.entryTimestamp
      ? exitData.exitTimestamp - pos.entryTimestamp
      : 0;

    const tradeRecord = {
      id: pos.id,
      symbol: pos.asset,
      strategy: pos.strategy,
      side: pos.type,
      entryTime: pos.entryTime,
      entryPrice: pos.entryPrice,
      quantity: pos.quantity,
      stopLoss: pos.sl,
      target: pos.tp,
      exitTime: exitData.exitTime,
      exitPrice: exitData.exitPrice,
      exitReason: exitData.exitReason,
      grossPnl: Number(grossPnl.toFixed(2)),
      brokerage: Number(((pos.entryCost + exitData.exitCost) * 0.5).toFixed(2)),
      taxesAndCharges: Number(totalCosts.toFixed(2)),
      slippage: exitData.slippageAmount || 0,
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
      },
    };

    this.completedTrades.push(tradeRecord);
    return tradeRecord;
  }
}
