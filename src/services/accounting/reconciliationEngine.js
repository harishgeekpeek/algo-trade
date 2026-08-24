/**
 * Financial Reconciliation Engine (Phase F Remediation)
 * Establishes explicit financial hierarchy:
 * 1. PaperTradingSession = Authoritative simulation & execution state
 * 2. Ledger = Authoritative immutable financial event history
 * 3. Account = Derived account-level aggregated balance & equity
 *
 * Mathematically verifies:
 * - Ledger-derived balance == Account.tokenBalance
 * - PaperTradingSession.availableCapital == Account.tokenBalance
 * - PaperTradingSession.equity == (InitialCapital + RealizedPnL + UnrealizedPnL)
 */

export function verifyFinancialReconciliation({
  paperSession = null,
  ledgerEntries = [],
  account = null,
  openPositions = [],
  marketPrices = {},
  initialCapital = 100000,
  tolerance = 0.01,
}) {
  const discrepancies = [];

  // 1. Compute Ledger-Derived Cash Balance
  const ledgerDerivedBalance = Number(
    ledgerEntries.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0).toFixed(2)
  );

  // 2. Compute Open Positions Locked Margin & Unrealized P&L
  let lockedMargin = 0;
  let unrealizedPnL = 0;

  const positionsList = Array.isArray(openPositions)
    ? openPositions
    : (openPositions instanceof Map ? Array.from(openPositions.values()) : []);

  positionsList.forEach((pos) => {
    const entryPrice = Number(pos.entryPrice) || 0;
    const qty = Number(pos.quantity || pos.amount) || 0;
    const posTurnover = entryPrice * qty;
    lockedMargin += posTurnover;

    const currentPrice = marketPrices[pos.asset || pos.symbol] !== undefined
      ? Number(marketPrices[pos.asset || pos.symbol])
      : entryPrice;

    const isBuy = (pos.type || pos.side) === 'BUY';
    const posUnrealized = isBuy
      ? (currentPrice - entryPrice) * qty
      : (entryPrice - currentPrice) * qty;

    unrealizedPnL += posUnrealized;
  });

  lockedMargin = Number(lockedMargin.toFixed(2));
  unrealizedPnL = Number(unrealizedPnL.toFixed(2));

  // 3. Extract Balances
  const accountTokenBalance = account ? Number(account.tokenBalance.toFixed(2)) : null;
  const accountRealizedPnL = account ? Number(account.realizedPnL.toFixed(2)) : null;
  const paperAvailable = paperSession ? Number(paperSession.availableCapital.toFixed(2)) : null;
  const paperRealized = paperSession ? Number(paperSession.realizedPnL.toFixed(2)) : null;

  // 4. Compute Equities
  const paperEquity = paperAvailable !== null
    ? Number((paperAvailable + lockedMargin + unrealizedPnL).toFixed(2))
    : null;

  const expectedEquityFromPnL = paperRealized !== null
    ? Number((initialCapital + paperRealized + unrealizedPnL).toFixed(2))
    : null;

  const accountEquity = accountTokenBalance !== null
    ? Number((accountTokenBalance + lockedMargin + unrealizedPnL).toFixed(2))
    : null;

  // 5. Audit Check A: Ledger Sum vs Account Token Balance
  if (accountTokenBalance !== null && ledgerEntries.length > 0) {
    const diff = Math.abs(accountTokenBalance - ledgerDerivedBalance);
    if (diff > tolerance) {
      discrepancies.push({
        check: 'LEDGER_VS_ACCOUNT_BALANCE',
        expected: ledgerDerivedBalance,
        actual: accountTokenBalance,
        difference: Number(diff.toFixed(2)),
        message: `Account token balance (₹${accountTokenBalance}) diverged from sum of Ledger transactions (₹${ledgerDerivedBalance}) by ₹${diff.toFixed(2)}`,
      });
    }
  }

  // 6. Audit Check B: Paper Session Available Capital vs Account Token Balance
  if (paperAvailable !== null && accountTokenBalance !== null) {
    const diff = Math.abs(paperAvailable - accountTokenBalance);
    if (diff > tolerance) {
      discrepancies.push({
        check: 'PAPER_AVAILABLE_VS_ACCOUNT_BALANCE',
        expected: paperAvailable,
        actual: accountTokenBalance,
        difference: Number(diff.toFixed(2)),
        message: `Paper session available capital (₹${paperAvailable}) does not equal Account token balance (₹${accountTokenBalance}) by ₹${diff.toFixed(2)}`,
      });
    }
  }

  // 7. Audit Check C: Paper Session Equity Integrity
  if (paperEquity !== null && expectedEquityFromPnL !== null) {
    const diff = Math.abs(paperEquity - expectedEquityFromPnL);
    if (diff > tolerance) {
      discrepancies.push({
        check: 'PAPER_EQUITY_VS_PNL_SUM',
        expected: expectedEquityFromPnL,
        actual: paperEquity,
        difference: Number(diff.toFixed(2)),
        message: `Paper session equity (₹${paperEquity}) does not reconcile with InitialCapital + RealizedPnL + UnrealizedPnL (₹${expectedEquityFromPnL})`,
      });
    }
  }

  // 8. Audit Check D: Realized P&L Reconciliation
  if (paperRealized !== null && accountRealizedPnL !== null) {
    const diff = Math.abs(paperRealized - accountRealizedPnL);
    if (diff > tolerance) {
      discrepancies.push({
        check: 'PAPER_REALIZED_PNL_VS_ACCOUNT_REALIZED_PNL',
        expected: paperRealized,
        actual: accountRealizedPnL,
        difference: Number(diff.toFixed(2)),
        message: `Paper realized P&L (₹${paperRealized}) does not equal Account realized P&L (₹${accountRealizedPnL})`,
      });
    }
  }

  const isReconciled = discrepancies.length === 0;

  return {
    isReconciled,
    discrepancyCount: discrepancies.length,
    discrepancies,
    balances: {
      initialCapital,
      paperAvailableCapital: paperAvailable,
      paperRealizedPnL: paperRealized,
      paperEquity,
      accountTokenBalance,
      accountRealizedPnL,
      accountEquity,
      ledgerDerivedBalance,
      lockedMargin,
      unrealizedPnL,
      expectedEquityFromPnL,
    },
    auditTimestamp: new Date().toISOString(),
  };
}
