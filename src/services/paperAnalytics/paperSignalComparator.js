/**
 * Paper vs Backtest Signal & Trade Comparison Engine (Phase 12 Core Audit Fixed)
 * Compares real-time paper signals against historical backtest expected signals by exact (symbol + timestamp) identity.
 * Classifies each event as MATCH, MISMATCH, MISSING_SIGNAL, or EXTRA_SIGNAL.
 * Also performs deep side-by-side trade execution comparison (entry, exit, quantity, costs, P&L).
 */

export function comparePaperAndBacktestSignals(backtestSignals = [], paperSignals = []) {
  let matchCount = 0;
  let mismatchCount = 0;
  let missingCount = 0;
  let extraCount = 0;

  const comparisonLogs = [];

  // Index backtest signals by symbol:timestamp key
  const btMap = new Map();
  backtestSignals.forEach((sig) => {
    const key = `${(sig.symbol || 'RELIANCE').toUpperCase()}:${sig.timestamp}`;
    btMap.set(key, sig);
  });

  // Track matched backtest keys to identify missing signals
  const matchedBtKeys = new Set();

  // Step 1: Compare Paper Signals against Backtest Map
  paperSignals.forEach((ptSig) => {
    const key = `${(ptSig.symbol || 'RELIANCE').toUpperCase()}:${ptSig.timestamp}`;
    const btSig = btMap.get(key);

    let classification = 'EXTRA_SIGNAL';

    if (btSig) {
      matchedBtKeys.add(key);
      if (btSig.signal === ptSig.signal) {
        matchCount++;
        classification = 'MATCH';
      } else {
        mismatchCount++;
        classification = 'MISMATCH';
      }
    } else {
      extraCount++;
      classification = 'EXTRA_SIGNAL';
    }

    comparisonLogs.push({
      symbol: ptSig.symbol || 'RELIANCE',
      timestamp: ptSig.timestamp,
      expectedSignal: btSig ? btSig.signal : 'NONE',
      actualPaperSignal: ptSig.signal,
      classification,
    });
  });

  // Step 2: Identify Missing Signals (Backtest signals never observed in Paper)
  backtestSignals.forEach((btSig) => {
    const key = `${(btSig.symbol || 'RELIANCE').toUpperCase()}:${btSig.timestamp}`;
    if (!matchedBtKeys.has(key)) {
      missingCount++;
      comparisonLogs.push({
        symbol: btSig.symbol || 'RELIANCE',
        timestamp: btSig.timestamp,
        expectedSignal: btSig.signal,
        actualPaperSignal: 'NONE',
        classification: 'MISSING_SIGNAL',
      });
    }
  });

  const totalEvents = comparisonLogs.length;
  const signalMatchPct = totalEvents > 0 ? Number(((matchCount / totalEvents) * 100).toFixed(1)) : 0.0;
  const signalMismatchPct = totalEvents > 0 ? Number(((mismatchCount / totalEvents) * 100).toFixed(1)) : 0.0;

  return {
    totalEvents,
    matchCount,
    mismatchCount,
    missingCount,
    extraCount,
    signalMatchPct,
    signalMismatchPct,
    comparisonLogs,
  };
}

/**
 * Detailed Trade Execution Comparison (Backtest vs Paper)
 */
export function comparePaperAndBacktestTrades(backtestTrades = [], paperTrades = []) {
  const comparisonList = [];

  const maxLen = Math.max(backtestTrades.length, paperTrades.length);
  for (let i = 0; i < maxLen; i++) {
    const bt = backtestTrades[i] || null;
    const pt = paperTrades[i] || null;

    const btSide = bt ? (bt.side || bt.type) : null;
    const ptSide = pt ? (pt.side || pt.type) : null;
    const isMatch = bt && pt && btSide === ptSide && Math.abs((bt.netPnl || bt.pnl || 0) - (pt.netPnl || pt.pnl || 0)) < 1.0;

    comparisonList.push({
      tradeIndex: i + 1,
      isMatch,
      backtestTrade: bt ? {
        entryTime: bt.entryTime,
        entryPrice: bt.entryPrice,
        exitTime: bt.exitTime,
        exitPrice: bt.exitPrice,
        side: btSide,
        type: btSide,
        quantity: bt.quantity || bt.amount,
        netPnl: bt.netPnl || bt.pnl,
        exitReason: bt.exitReason || bt.reason,
      } : null,
      paperTrade: pt ? {
        entryTime: pt.entryTime,
        entryPrice: pt.entryPrice,
        exitTime: pt.exitTime,
        exitPrice: pt.exitPrice,
        side: ptSide,
        type: ptSide,
        quantity: pt.quantity || pt.amount,
        netPnl: pt.netPnl || pt.pnl,
        exitReason: pt.exitReason || pt.reason,
      } : null,
    });
  }

  return comparisonList;
}
