/**
 * Historical Backtester Service
 * Simulates algo strategy execution on real historical Indian stock candles (NSE / BSE in ₹)
 */

import { evaluateStrategy } from './strategyEngine.js';

export function runBacktest(candles, strategyId = 'MULTI_CONFLUENCE', initialCapital = 100000, params = {}) {
  if (!candles || candles.length < 50) {
    return {
      error: 'Not enough historical data for backtesting. Minimum 50 candles required.',
    };
  }

  let balance = initialCapital;
  let activePosition = null;
  let totalTrades = 0;
  let winningTrades = 0;
  let losingTrades = 0;
  let maxBalance = initialCapital;
  let maxDrawdown = 0;

  const trades = [];
  const equityCurve = [{ time: candles[30].time, equity: initialCapital }];

  const slPct = params.stopLossPct || 1.0;
  const tpPct = params.takeProfitPct || 2.0;
  const tradeSizePct = params.tradeSizePct || 25; // 25% of balance per trade

  // Step through candles starting from candle 30
  for (let i = 30; i < candles.length; i++) {
    const historicalSlice = candles.slice(0, i + 1);
    const candle = candles[i];
    const price = candle.close;

    // Check open position SL / TP hits
    if (activePosition) {
      const { type, entryPrice, amount, sl, tp, openTime } = activePosition;
      let exitReason = null;
      let exitPrice = price;

      if (type === 'BUY') {
        if (candle.low <= sl) {
          exitReason = 'Stop Loss Hit 🛑';
          exitPrice = sl;
        } else if (candle.high >= tp) {
          exitReason = 'Take Profit Hit 🎯';
          exitPrice = tp;
        }
      } else if (type === 'SELL') {
        if (candle.high >= sl) {
          exitReason = 'Stop Loss Hit 🛑';
          exitPrice = sl;
        } else if (candle.low <= tp) {
          exitReason = 'Take Profit Hit 🎯';
          exitPrice = tp;
        }
      }

      if (exitReason) {
        let pnl = 0;
        if (type === 'BUY') {
          pnl = (exitPrice - entryPrice) * amount;
        } else {
          pnl = (entryPrice - exitPrice) * amount;
        }

        balance += pnl;
        totalTrades++;

        if (pnl > 0) winningTrades++;
        else losingTrades++;

        trades.push({
          id: `BT-${totalTrades}`,
          type,
          entryPrice,
          exitPrice,
          amount,
          pnl,
          pnlPct: (pnl / (entryPrice * amount)) * 100,
          openTime,
          closeTime: candle.time,
          reason: exitReason,
        });

        activePosition = null;
      }
    }

    // Evaluate strategy signal if no active position
    if (!activePosition) {
      const evaluation = evaluateStrategy(historicalSlice, strategyId, params);
      if (evaluation.signal === 'BUY' || evaluation.signal === 'SELL') {
        const positionCapital = balance * (tradeSizePct / 100);
        const amount = positionCapital / price;

        const slPrice = evaluation.signal === 'BUY' 
          ? price * (1 - slPct / 100) 
          : price * (1 + slPct / 100);
        
        const tpPrice = evaluation.signal === 'BUY'
          ? price * (1 + tpPct / 100)
          : price * (1 - tpPct / 100);

        activePosition = {
          type: evaluation.signal,
          entryPrice: price,
          amount,
          sl: slPrice,
          tp: tpPrice,
          openTime: candle.time,
        };
      }
    }

    // Track equity & drawdown
    const currentEquity = activePosition 
      ? balance + (activePosition.type === 'BUY' ? (price - activePosition.entryPrice) * activePosition.amount : (activePosition.entryPrice - price) * activePosition.amount)
      : balance;

    if (currentEquity > maxBalance) {
      maxBalance = currentEquity;
    }
    const currentDrawdown = ((maxBalance - currentEquity) / maxBalance) * 100;
    if (currentDrawdown > maxDrawdown) {
      maxDrawdown = currentDrawdown;
    }

    equityCurve.push({
      time: candle.time,
      equity: Number(currentEquity.toFixed(2)),
    });
  }

  // Force close position at the end of backtest if still open
  if (activePosition) {
    const lastCandle = candles[candles.length - 1];
    const price = lastCandle.close;
    const { type, entryPrice, amount, openTime } = activePosition;
    const pnl = type === 'BUY' ? (price - entryPrice) * amount : (entryPrice - price) * amount;
    balance += pnl;
    totalTrades++;
    if (pnl > 0) winningTrades++;
    else losingTrades++;

    trades.push({
      id: `BT-${totalTrades}`,
      type,
      entryPrice,
      exitPrice: price,
      amount,
      pnl,
      pnlPct: (pnl / (entryPrice * amount)) * 100,
      openTime,
      closeTime: lastCandle.time,
      reason: 'End of Backtest Period',
    });
  }

  const netProfit = balance - initialCapital;
  const netProfitPct = (netProfit / initialCapital) * 100;
  const winRate = totalTrades > 0 ? (winningTrades / totalTrades) * 100 : 0;
  const profitFactor = losingTrades === 0 && winningTrades > 0 ? 99 : (winningTrades / Math.max(1, losingTrades));

  return {
    initialCapital,
    finalBalance: Number(balance.toFixed(2)),
    netProfit: Number(netProfit.toFixed(2)),
    netProfitPct: Number(netProfitPct.toFixed(2)),
    totalTrades,
    winningTrades,
    losingTrades,
    winRate: Number(winRate.toFixed(1)),
    maxDrawdown: Number(maxDrawdown.toFixed(2)),
    profitFactor: Number(profitFactor.toFixed(2)),
    trades,
    equityCurve,
  };
}
