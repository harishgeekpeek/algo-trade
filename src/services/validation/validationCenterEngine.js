/**
 * Master Validation Center Engine (Phase 10)
 * Compiles frozen baseline snapshots (Smart Confluence SC-1.0), execution audit (INTRABAR EXECUTION UNCERTAINTY),
 * transaction cost model audit (INDIAN_EQUITY_MIS_V1), paper validation thresholds (< 20 days / 100 trades),
 * paper kill-switch rules, and Final Strategy Validation Status (PAPER_VALIDATION_IN_PROGRESS, PAPER_VALIDATION_COMPLETE, INSUFFICIENT_DATA, DEGRADED).
 */

import { auditDataIntegrity } from './dataIntegrityAuditor.js';
import { auditLookAheadBias } from './lookAheadAuditor.js';
import { auditBacktestReproducibility } from './reproducibilityAuditor.js';
import { getISTDateString } from '../backtesting/tradingCalendar.js';
import { evaluateValidationGates } from '../paperValidation/validationGatesEngine.js';

function countUniqueDaysFromTrades(trades = []) {
  const daySet = new Set();
  trades.forEach((t) => {
    const timeVal = t.exitTime || t.closeTime || t.openTime || t.entryTime || t.timeStr || t.time;
    if (timeVal) {
      const istKey = getISTDateString(timeVal);
      if (istKey) daySet.add(istKey);
    }
  });
  return daySet.size;
}

export const FROZEN_STRATEGY_CONFIG = {
  strategyName: 'Smart Multi-Confluence',
  strategyVersion: 'SC-1.0',
  engineVersion: 'BT-2.0',
  costModelVersion: 'INDIAN_EQUITY_MIS_V1',
  parameters: {
    emaFast: 20,
    emaSlow: 50,
    rsiPeriod: 14,
    macdFast: 12,
    macdSlow: 26,
    macdSignal: 9,
    stopLossPct: 0.8,
    takeProfitPct: 2.0,
  },
};

export function runValidationCenterAudit(candles = [], paperMetrics = {}) {
  const dataAudit = auditDataIntegrity(candles);
  const reproAudit = auditBacktestReproducibility(candles, { symbol: 'RELIANCE', strategyId: 'MULTI_CONFLUENCE' });
  const completedTrades = paperMetrics.completedTrades || (Array.isArray(paperMetrics) ? paperMetrics : []);
  const lookAheadAudit = auditLookAheadBias(completedTrades, candles.length);

  // Empirical Invariant:
  // If completedTrades are provided, ALWAYS derive daysObserved from genuine trade timestamps.
  // Never trust a claimed daysObserved count that contradicts actual trade history.
  let daysObserved = 0;
  if (completedTrades.length > 0) {
    daysObserved = countUniqueDaysFromTrades(completedTrades);
  } else if (typeof paperMetrics.daysObserved === 'number') {
    daysObserved = paperMetrics.daysObserved;
  } else if (Array.isArray(paperMetrics.dailyPnL)) {
    daysObserved = paperMetrics.dailyPnL.length;
  }

  const tradesObserved = paperMetrics.totalTrades !== undefined
    ? paperMetrics.totalTrades
    : (Array.isArray(paperMetrics.completedTrades)
      ? paperMetrics.completedTrades.length
      : (Array.isArray(paperMetrics) ? paperMetrics.length : 0));

  const backtestBaseline = paperMetrics.backtestBaseline || {
    profitFactor: paperMetrics.backtestProfitFactor ?? null,
    maxDrawdownPct: paperMetrics.backtestMaxDrawdownPct ?? null,
    expectancy: paperMetrics.backtestExpectancy ?? null,
  };

  const normalizedMetrics = {
    daysObserved,
    totalTrades: tradesObserved,
    profitFactor: paperMetrics.profitFactor ?? null,
    expectancy: paperMetrics.expectancy ?? null,
    maxDrawdownPct: paperMetrics.maxDrawdownPct ?? null,
    top5ContributionPct: paperMetrics.top5ContributionPct ?? null,
    avgSlippagePct: paperMetrics.avgSlippagePct ?? null,
    signalMatchPct: paperMetrics.signalMatchPct ?? null,
  };

  // If completedTrades are provided, compute empirical metrics if not explicitly passed
  if (completedTrades.length > 0) {
    if (normalizedMetrics.profitFactor === null) {
      const wins = completedTrades.filter((t) => (t.netPnl || t.pnl || 0) > 0);
      const losses = completedTrades.filter((t) => (t.netPnl || t.pnl || 0) <= 0);
      const winSum = wins.reduce((sum, t) => sum + (t.netPnl || t.pnl || 0), 0);
      const lossSum = Math.abs(losses.reduce((sum, t) => sum + (t.netPnl || t.pnl || 0), 0));
      normalizedMetrics.profitFactor = lossSum > 0 ? Number((winSum / lossSum).toFixed(2)) : (winSum > 0 ? 999.0 : 0.0);
    }
    if (normalizedMetrics.expectancy === null) {
      const totalNetPnl = completedTrades.reduce((sum, t) => sum + (t.netPnl || t.pnl || 0), 0);
      normalizedMetrics.expectancy = Number((totalNetPnl / completedTrades.length).toFixed(2));
    }
    if (normalizedMetrics.top5ContributionPct === null) {
      const wins = completedTrades.filter((t) => (t.netPnl || t.pnl || 0) > 0);
      const winSum = wins.reduce((sum, t) => sum + (t.netPnl || t.pnl || 0), 0);
      if (wins.length > 0 && winSum > 0) {
        const sortedWins = [...wins].map((t) => t.netPnl || t.pnl || 0).sort((a, b) => b - a);
        const top5Sum = sortedWins.slice(0, 5).reduce((sum, p) => sum + p, 0);
        normalizedMetrics.top5ContributionPct = Number(((top5Sum / winSum) * 100).toFixed(1));
      } else {
        normalizedMetrics.top5ContributionPct = 0;
      }
    }
    if (normalizedMetrics.avgSlippagePct === null) {
      const tradesWithSlippage = completedTrades.filter((t) => typeof (t.actualSlippagePct ?? t.slippagePct ?? t.slippage) === 'number');
      if (tradesWithSlippage.length > 0) {
        const sumSlippage = tradesWithSlippage.reduce((sum, t) => sum + (t.actualSlippagePct ?? t.slippagePct ?? t.slippage), 0);
        normalizedMetrics.avgSlippagePct = Number((sumSlippage / tradesWithSlippage.length).toFixed(4));
      }
    }
  }

  // Authoritative validation decision from the 10-gate engine (Missing values strictly remain null and evaluate to INSUFFICIENT DATA)
  const gatesEvaluation = evaluateValidationGates(normalizedMetrics, backtestBaseline, completedTrades);

  let finalValidationStatus = 'PAPER_VALIDATION_IN_PROGRESS';
  if (gatesEvaluation.allGatesPassed) {
    finalValidationStatus = 'PAPER_VALIDATION_COMPLETE';
  } else if (daysObserved < 20 || tradesObserved < 100) {
    finalValidationStatus = 'INSUFFICIENT_DATA';
  } else if (gatesEvaluation.failCount > 0) {
    finalValidationStatus = (normalizedMetrics.profitFactor !== undefined && normalizedMetrics.profitFactor < 1.8)
      ? 'DEGRADED'
      : 'VALIDATION_FAILED';
  } else {
    finalValidationStatus = 'PAPER_VALIDATION_IN_PROGRESS';
  }

  return {
    timestamp: new Date().toISOString(),
    frozenStrategy: FROZEN_STRATEGY_CONFIG,
    dataIntegrity: dataAudit,
    lookAheadBias: lookAheadAudit,
    reproducibility: reproAudit,
    validationGates: gatesEvaluation,
    executionAudit: {
      collisionMode: 'CONSERVATIVE',
      intrabarUncertaintyFlag: 'INTRABAR EXECUTION UNCERTAINTY',
      intrabarNote: 'SL takes priority over TP when both are touched inside the same OHLC candle.',
    },
    transactionCostAudit: {
      costModelVersion: 'INDIAN_EQUITY_MIS_V1',
      brokerage: 'Flat ₹20 or 0.03%',
      stt: '0.025% on sell side',
      exchangeCharges: '0.00345%',
      gst: '18% on brokerage + exchange',
      sebiCharges: '₹10 per crore',
      formula: 'Net PnL = Gross PnL - Charges - Slippage',
    },
    paperValidationThresholds: {
      minDays: 20,
      daysObserved,
      minTrades: 100,
      tradesObserved,
    },
    paperKillSwitchRules: {
      maxDailyLossAmount: 5000,
      maxConsecutiveLosses: 5,
      actionOnTrigger: 'PAUSE_SESSION_REQUIRE_MANUAL_RESTART',
    },
    finalValidationStatus,
  };
}
