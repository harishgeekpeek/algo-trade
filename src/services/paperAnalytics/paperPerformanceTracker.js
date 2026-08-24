/**
 * Paper Trading Performance Tracker Module (Phase 7)
 * Tracks cumulative, daily, weekly, and monthly equity curves, gross P&L, transaction costs,
 * slippage, realized/unrealized P&L, and complete portfolio metrics over long-term paper sessions.
 */

import { getISTDateString } from '../backtesting/tradingCalendar.js';

export class PaperPerformanceTracker {
  constructor(initialCapital = 100000) {
    this.initialCapital = initialCapital;
    this.currentCapital = initialCapital;
    this.availableCapital = initialCapital;
    this.realizedPnL = 0;
    this.unrealizedPnL = 0;
    this.totalGrossPnL = 0;
    this.totalTransactionCosts = 0;
    this.totalSlippageCost = 0;
    
    this.equityCurve = [{ timestamp: Date.now(), equity: initialCapital }];
    this.dailyPnlMap = new Map(); // dateKey (YYYY-MM-DD in IST) -> netPnl
    this.weeklyPnlMap = new Map(); // weekKey -> netPnl
    this.monthlyPnlMap = new Map(); // monthKey -> netPnl
  }

  recordCompletedTrade(trade) {
    if (!trade) return;
    const { netPnl = 0, grossPnl = 0, totalCharges = 0, exitTime = new Date().toISOString() } = trade;

    this.totalGrossPnL += grossPnl;
    this.totalTransactionCosts += totalCharges;
    this.realizedPnL += netPnl;
    this.currentCapital += netPnl;
    this.availableCapital += netPnl;

    const dateKey = getISTDateString(exitTime) || new Date(exitTime).toISOString().split('T')[0];
    const [yyyy, mm] = dateKey.split('-');
    const monthKey = `${yyyy}-${mm}`;
    const weekKey = `${yyyy}-W${Math.ceil(parseInt(dateKey.split('-')[2], 10) / 7)}`;

    // Update Daily Map
    const currentDaily = this.dailyPnlMap.get(dateKey) || 0;
    this.dailyPnlMap.set(dateKey, Number((currentDaily + netPnl).toFixed(2)));

    // Update Weekly Map
    const currentWeekly = this.weeklyPnlMap.get(weekKey) || 0;
    this.weeklyPnlMap.set(weekKey, Number((currentWeekly + netPnl).toFixed(2)));

    // Update Monthly Map
    const currentMonthly = this.monthlyPnlMap.get(monthKey) || 0;
    this.monthlyPnlMap.set(monthKey, Number((currentMonthly + netPnl).toFixed(2)));

    this.equityCurve.push({
      timestamp: new Date(exitTime).getTime(),
      equity: Number(this.currentCapital.toFixed(2)),
    });
  }

  getMetricsSummary(completedTrades = []) {
    const totalTrades = completedTrades.length;
    const wins = completedTrades.filter((t) => t.netPnl > 0);
    const losses = completedTrades.filter((t) => t.netPnl <= 0);

    const winRate = totalTrades > 0 ? Number(((wins.length / totalTrades) * 100).toFixed(1)) : 0;
    const totalWinPnl = wins.reduce((sum, t) => sum + t.netPnl, 0);
    const totalLossPnl = Math.abs(losses.reduce((sum, t) => sum + t.netPnl, 0));

    const avgWin = wins.length > 0 ? Number((totalWinPnl / wins.length).toFixed(2)) : 0;
    const avgLoss = losses.length > 0 ? Number((totalLossPnl / losses.length).toFixed(2)) : 0;
    const profitFactor = totalLossPnl > 0 ? Number((totalWinPnl / totalLossPnl).toFixed(2)) : Number(totalWinPnl.toFixed(2));
    const expectancy = totalTrades > 0 ? Number(((totalWinPnl - totalLossPnl) / totalTrades).toFixed(2)) : 0;

    // Max Drawdown Calculation
    let peak = this.initialCapital;
    let maxDD = 0;
    this.equityCurve.forEach((point) => {
      if (point.equity > peak) peak = point.equity;
      const dd = ((peak - point.equity) / peak) * 100;
      if (dd > maxDD) maxDD = dd;
    });

    return {
      initialCapital: this.initialCapital,
      currentCapital: Number(this.currentCapital.toFixed(2)),
      totalEquity: Number((this.currentCapital + this.unrealizedPnL).toFixed(2)),
      realizedPnL: Number(this.realizedPnL.toFixed(2)),
      totalGrossPnL: Number(this.totalGrossPnL.toFixed(2)),
      totalTransactionCosts: Number(this.totalTransactionCosts.toFixed(2)),
      netPnL: Number(this.realizedPnL.toFixed(2)),
      totalTrades,
      winCount: wins.length,
      lossCount: losses.length,
      winRatePct: winRate,
      avgWin,
      avgLoss,
      profitFactor,
      expectancy,
      maxDrawdownPct: Number(maxDD.toFixed(2)),
      equityCurve: this.equityCurve,
      dailyPnL: Array.from(this.dailyPnlMap.entries()).map(([date, pnl]) => ({ date, pnl })),
      weeklyPnL: Array.from(this.weeklyPnlMap.entries()).map(([week, pnl]) => ({ week, pnl })),
      monthlyPnL: Array.from(this.monthlyPnlMap.entries()).map(([month, pnl]) => ({ month, pnl })),
    };
  }
}
