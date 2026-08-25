/**
 * Signal Match Auditor Engine (Phase 12 Core Audit Fixed)
 * Performs empirical comparison between Paper Trading Signals Audit Log
 * and Canonical Strategy Engine / Backtest Baseline Signals on identical candles.
 * Computes exact match percentage and detailed mismatch diagnostics without synthetic fallbacks.
 */

import { evaluateStrategy } from "../strategyEngine.js";

export function calculateEmpiricalSignalMatch(paperSignals = [], backtestSignals = [], options = {}) {
  const strategyId = options.strategyId || "MULTI_CONFLUENCE";
  const strategyParameters = options.strategyParameters || {};

  // Filter out internal operational events (e.g. ORDER_EXPIRED_OR_REJECTED) to focus on pure strategy signals
  const validPaperSignals = (paperSignals || []).filter(
    (s) => s && s.signal && s.signal !== "ORDER_EXPIRED_OR_REJECTED"
  );

  if (validPaperSignals.length === 0) {
    return {
      totalAudited: 0,
      matchedSignals: 0,
      mismatchedSignals: 0,
      signalMatchPct: null, // Strictly null when no empirical signals to audit
      mismatches: [],
    };
  }

  // Index backtest baseline signals by symbol + timestamp
  const backtestMap = new Map();
  (backtestSignals || []).forEach((bs) => {
    if (bs && bs.symbol && bs.timestamp) {
      const key = String(bs.symbol).toUpperCase() + "_" + String(bs.timestamp);
      backtestMap.set(key, bs);
    }
  });

  let matchedSignals = 0;
  let mismatchedSignals = 0;
  const mismatches = [];

  for (const pSig of validPaperSignals) {
    const symKey = String(pSig.symbol || "").toUpperCase() + "_" + String(pSig.timestamp);
    let expectedSignal = null;

    if (backtestMap.has(symKey)) {
      expectedSignal = backtestMap.get(symKey).signal;
    } else if (Array.isArray(pSig.historicalCandles) && pSig.historicalCandles.length >= 25) {
      // Re-evaluate strategy deterministically on identical historical slice
      const evalRes = evaluateStrategy(pSig.historicalCandles, strategyId, strategyParameters);
      expectedSignal = evalRes.signal;
    } else if (pSig.canonicalSignal) {
      expectedSignal = pSig.canonicalSignal;
    } else {
      // No authoritative baseline available - strictly null
      expectedSignal = null;
    }

    if (expectedSignal === null) {
      mismatches.push({
        symbol: pSig.symbol,
        timestamp: pSig.timestamp,
        paperSignal: pSig.signal,
        expectedSignal: null,
        status: "INSUFFICIENT_DATA",
        reason: "No authoritative baseline backtest or historical candle slice available to verify signal",
      });
    } else if (pSig.signal === expectedSignal) {
      matchedSignals++;
    } else {
      mismatchedSignals++;
      mismatches.push({
        symbol: pSig.symbol,
        timestamp: pSig.timestamp,
        paperSignal: pSig.signal,
        expectedSignal,
        status: "MISMATCH",
        reason: pSig.reason || `Signal mismatch: paper=${pSig.signal} vs expected=${expectedSignal}`,
      });
    }
  }

  const verifiableCount = matchedSignals + mismatchedSignals;
  const totalAudited = validPaperSignals.length;

  // If no authoritative baseline exists for any signal, signalMatchPct must be null with INSUFFICIENT_DATA
  const signalMatchPct = verifiableCount > 0 ? Number(((matchedSignals / verifiableCount) * 100).toFixed(2)) : null;
  const status = verifiableCount === 0
    ? "INSUFFICIENT_DATA"
    : (signalMatchPct === 100 ? "PASS" : (signalMatchPct >= 95 ? "ACCEPTABLE" : "DEGRADED"));

  return {
    status,
    totalAudited,
    matchedSignals,
    mismatchedSignals,
    unverifiedSignals: totalAudited - verifiableCount,
    signalMatchPct,
    mismatches,
  };
}
