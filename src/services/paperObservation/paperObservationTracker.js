/**
 * Paper Observation Tracker & Milestone Engine (Phase 12 / Phase B Hardened)
 * Tracks live paper trading observation metrics for frozen strategy SC-1.0,
 * overlays historical backtest vs live paper equity curves, and enforces paper validation milestone labels:
 * - INSUFFICIENT_DATA (< 5 days / 20 trades)
 * - PRELIMINARY_OBSERVATION (< 20 days / 50 trades)
 * - EARLY_SAMPLE (50-99 trades)
 * - ADEQUATE_SAMPLE (100-199 trades, >= 20 days)
 * - STRONGER_EVIDENCE (200-299 trades, >= 30 days)
 * - HIGHER_CONFIDENCE_SAMPLE (>= 300 trades, >= 40 days)
 * - PAPER_VALIDATION_COMPLETE (All 10 gates passed on genuine persisted paper data)
 */

import { getISTDateString } from '../backtesting/tradingCalendar.js';

export function getPaperValidationMilestone(daysObserved = 0, tradesObserved = 0, allGatesPassed = false) {
  if (allGatesPassed && daysObserved >= 20 && tradesObserved >= 100) {
    return {
      milestone: 'PAPER_VALIDATION_COMPLETE',
      sampleClass: 'VALIDATED PAPER EVIDENCE',
      isAdequate: true,
      isComplete: true,
      statusColor: 'emerald',
    };
  }

  if (daysObserved < 5 || tradesObserved < 20) {
    return {
      milestone: 'INSUFFICIENT_DATA',
      sampleClass: 'INSUFFICIENT SAMPLE',
      isAdequate: false,
      isComplete: false,
      statusColor: 'red',
    };
  }

  if (daysObserved < 10 || tradesObserved < 50) {
    return {
      milestone: 'PRELIMINARY_OBSERVATION',
      sampleClass: 'PRELIMINARY SAMPLE',
      isAdequate: false,
      isComplete: false,
      statusColor: 'amber',
    };
  }

  if (tradesObserved < 100 || daysObserved < 20) {
    return {
      milestone: 'EARLY_SAMPLE',
      sampleClass: 'LIMITED SAMPLE',
      isAdequate: false,
      isComplete: false,
      statusColor: 'amber',
    };
  }

  if (tradesObserved < 200) {
    return {
      milestone: 'ADEQUATE_SAMPLE',
      sampleClass: 'ADEQUATE SAMPLE',
      isAdequate: true,
      isComplete: false,
      statusColor: 'cyan',
    };
  }

  if (tradesObserved < 300) {
    return {
      milestone: 'STRONGER_EVIDENCE',
      sampleClass: 'STRONG SAMPLE',
      isAdequate: true,
      isComplete: false,
      statusColor: 'blue',
    };
  }

  return {
    milestone: 'HIGHER_CONFIDENCE_SAMPLE',
    sampleClass: 'HIGH CONFIDENCE SAMPLE',
    isAdequate: true,
    isComplete: false,
    statusColor: 'emerald',
  };
}

export function generatePaperObservationMetrics(completedTrades = [], initialCapital = 100000, daysObserved = null) {
  const totalTrades = completedTrades.length;
  const wins = completedTrades.filter((t) => t.netPnl > 0);
  const losses = completedTrades.filter((t) => t.netPnl <= 0);

  const realizedPnL = Number(completedTrades.reduce((acc, t) => acc + (t.netPnl || 0), 0).toFixed(2));
  const currentCapital = Number((initialCapital + realizedPnL).toFixed(2));
  const returnPct = Number(((realizedPnL / initialCapital) * 100).toFixed(2));
  const winRatePct = totalTrades > 0 ? Number(((wins.length / totalTrades) * 100).toFixed(1)) : 0;
  const totalWinPnl = wins.reduce((sum, t) => sum + t.netPnl, 0);
  const totalLossPnl = Math.abs(losses.reduce((sum, t) => sum + t.netPnl, 0));

  const profitFactor = totalTrades === 0
    ? 0.0
    : totalLossPnl > 0
    ? Number((totalWinPnl / totalLossPnl).toFixed(2))
    : totalWinPnl > 0
    ? Number(totalWinPnl.toFixed(2))
    : 0.0;
  const expectancy = totalTrades > 0 ? Number(((totalWinPnl - totalLossPnl) / totalTrades).toFixed(2)) : 0;

  // Calculate unique trading days in IST (Asia/Kolkata) if daysObserved not provided
  let calculatedDays = daysObserved;
  if (calculatedDays === null || calculatedDays === undefined) {
    const daySet = new Set();
    completedTrades.forEach((t) => {
      const timeVal = t.exitTime || t.closeTime || t.openTime || t.entryTime || t.timeStr || t.time;
      if (timeVal) {
        const istKey = getISTDateString(timeVal);
        if (istKey) daySet.add(istKey);
      }
    });
    calculatedDays = daySet.size;
  }

  // Milestone evaluation
  const milestone = getPaperValidationMilestone(calculatedDays, totalTrades);

  return {
    initialCapital,
    currentCapital,
    realizedPnL,
    returnPct,
    totalTrades,
    daysObserved: calculatedDays,
    winCount: wins.length,
    lossCount: losses.length,
    winRatePct,
    profitFactor,
    expectancy,
    milestone,
  };
}
