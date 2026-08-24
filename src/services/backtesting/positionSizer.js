/**
 * Position Sizer Module (Phase 12 / Phase B Hardened)
 * Computes order quantity based on position sizing model:
 * 1. FIXED_CAPITAL_ALLOCATION (% of portfolio)
 * 2. FIXED_QUANTITY (fixed share count)
 * 3. RISK_BASED (fixed % equity risk divided by SL distance)
 *
 * Enforces strict capital solvency constraints:
 * - Deterministically accounts for actual entry transaction costs using calculateTransactionCosts().
 * - Guarantees: tradeCapital + estimatedEntryCosts <= availableCapital (never negative balance).
 * - Never silently forces quantity to 1 if available capital cannot afford shares + fees.
 * - Uses whole integer shares for Indian equity (unless allowFractional is explicitly true).
 * - Records requested quantity, actual quantity, allocated capital, and max theoretical loss at SL.
 */

import { calculateTransactionCosts } from './transactionCostEngine.js';

export function calculatePositionSize(options = {}) {
  const {
    sizingModel = 'FIXED_CAPITAL_ALLOCATION',
    capital = 100000,
    allocationPct = 10,
    fixedQuantity = 100,
    riskPerTradePct = 1.0, // 1% risk per trade
    entryPrice = 500,
    stopLossPrice = 495,
    allowFractional = false,
    costPreset = 'INDIAN_EQUITY_MIS_V1',
    isSell = false,
  } = options;

  if (!entryPrice || !Number.isFinite(entryPrice) || entryPrice <= 0 || !capital || !Number.isFinite(capital) || capital <= 0) {
    return {
      quantity: 0,
      requestedQuantity: 0,
      actualQuantity: 0,
      tradeCapital: 0,
      estimatedEntryCosts: 0,
      totalRequiredCapital: 0,
      maxTheoreticalLossAtSL: 0,
      model: sizingModel,
    };
  }

  const maxAffordableQty = allowFractional
    ? capital / entryPrice
    : Math.floor(capital / entryPrice);

  if (maxAffordableQty < 1 && !allowFractional) {
    return {
      quantity: 0,
      requestedQuantity: 0,
      actualQuantity: 0,
      tradeCapital: 0,
      estimatedEntryCosts: 0,
      totalRequiredCapital: 0,
      maxTheoreticalLossAtSL: 0,
      reason: 'INSUFFICIENT_CAPITAL_FOR_SINGLE_SHARE',
      model: sizingModel,
    };
  }

  let requestedQty = 0;
  const riskPerShare = Math.abs(entryPrice - stopLossPrice);

  if (sizingModel === 'FIXED_QUANTITY') {
    requestedQty = allowFractional ? fixedQuantity : Math.floor(fixedQuantity);
  } else if (sizingModel === 'RISK_BASED') {
    const maxRiskAmount = capital * (riskPerTradePct / 100);
    if (riskPerShare > 0) {
      requestedQty = allowFractional
        ? maxRiskAmount / riskPerShare
        : Math.floor(maxRiskAmount / riskPerShare);
    } else {
      const tradeCap = capital * (allocationPct / 100);
      requestedQty = allowFractional
        ? tradeCap / entryPrice
        : Math.floor(tradeCap / entryPrice);
    }
  } else {
    // FIXED_CAPITAL_ALLOCATION
    const allocatedCapital = capital * (allocationPct / 100);
    requestedQty = allowFractional
      ? allocatedCapital / entryPrice
      : Math.floor(allocatedCapital / entryPrice);
  }

  // Cap actual quantity by maxAffordableQty (pre-cost upper bound)
  let candidateQty = Math.max(0, Math.min(requestedQty, maxAffordableQty));
  let finalQuantity = allowFractional ? candidateQty : Math.floor(candidateQty);

  // Exact Deterministic Capital Solvency: Ensure tradeCapital + estimatedEntryCosts <= capital
  let estimatedEntryCosts = 0;
  let totalRequiredCapital = 0;

  while (finalQuantity > 0) {
    const turnover = finalQuantity * entryPrice;
    const costObj = calculateTransactionCosts(turnover, isSell, { preset: costPreset });
    estimatedEntryCosts = costObj.totalCost;
    totalRequiredCapital = turnover + estimatedEntryCosts;

    if (totalRequiredCapital <= capital) {
      break;
    }

    if (allowFractional) {
      finalQuantity = Math.max(0, finalQuantity * 0.99);
      if (finalQuantity * entryPrice < 1) {
        finalQuantity = 0;
        estimatedEntryCosts = 0;
        totalRequiredCapital = 0;
        break;
      }
    } else {
      finalQuantity -= 1;
      if (finalQuantity === 0) {
        estimatedEntryCosts = 0;
        totalRequiredCapital = 0;
      }
    }
  }

  const tradeCapital = Number((finalQuantity * entryPrice).toFixed(2));
  const maxTheoreticalLossAtSL = Number((finalQuantity * riskPerShare).toFixed(2));

  return {
    quantity: finalQuantity,
    requestedQuantity: requestedQty,
    actualQuantity: finalQuantity,
    tradeCapital,
    estimatedEntryCosts: Number(estimatedEntryCosts.toFixed(2)),
    totalRequiredCapital: Number(totalRequiredCapital.toFixed(2)),
    maxTheoreticalLossAtSL,
    model: sizingModel,
  };
}
