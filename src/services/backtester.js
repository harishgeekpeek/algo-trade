/**
 * Advanced Quantitative Backtesting Engine (Supports Intraday & Swing Modes)
 * Simulates strategy execution over historical candles fetched from Yahoo Finance.
 * For Intraday Mode: Enforces mandatory same-day square-off at 3:15 PM IST / market close!
 */

import { evaluateStrategy } from './strategyEngine.js';

export function runBacktest({
  candles,
  strategyKey = 'MULTI_CONFLUENCE',
  initialCapital = 100000,
  tradeCapitalPct = 25,
  stopLossPct = 1.0,
  takeProfitPct = 2.0,
  isIntradayMode = true, // Default: Intraday Mode (Same-day square-off)
}) {
  if (!candles || candles.length < 30) {
    return {
      error: 'Insufficient historical candle data. Minimum 30 candles required for backtest.',
      trades: [],
      metrics: null,
    };
  }

  let currentBalance = initialCapital;
  let peakBalance = initialCapital;
  let maxDrawdownPct = 0;
  let activePosition = null;

  const closedTrades = [];
  const equityCurve = [];
  let winCount = 0;
  let lossCount = 0;
  let grossProfit = 0;
  let grossLoss = 0;

  // Track unique trading days in dataset
  const uniqueDaysSet = new Set();

  // Candle-by-candle simulation loop
  for (let i = 25; i < candles.length; i++) {
    const historicalSlice = candles.slice(0, i + 1);
    const currentCandle = candles[i];
    const price = currentCandle.close;

    // Convert epoch time (seconds) to IST Date
    const candleDateObj = new Date(currentCandle.time * 1000);
    const timeStr = candleDateObj.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    const dayDateStr = candleDateObj.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
    uniqueDaysSet.add(dayDateStr);

    const hours = candleDateObj.getHours();
    const minutes = candleDateObj.getMinutes();
    const isIntradayMarketClose = (hours === 15 && minutes >= 15) || hours >= 16;

    // 1. Check active position SL, TP, or Intraday Day-End Square-Off
    if (activePosition) {
      let isClosed = false;
      let exitPrice = price;
      let exitReason = null;

      // In Intraday Mode, check if market day is ending (3:15 PM IST or new day)
      const positionDayStr = activePosition.openDateStr;
      const isNewDay = positionDayStr && positionDayStr !== dayDateStr;

      if (isIntradayMode && (isIntradayMarketClose || isNewDay)) {
        isClosed = true;
        exitPrice = price;
        exitReason = 'Intraday Session Auto Square-Off (3:15 PM) ⏰';
      } else if (activePosition.type === 'BUY') {
        if (currentCandle.low <= activePosition.sl) {
          isClosed = true;
          exitPrice = activePosition.sl;
          exitReason = 'Stop Loss Hit 🛑';
        } else if (currentCandle.high >= activePosition.tp) {
          isClosed = true;
          exitPrice = activePosition.tp;
          exitReason = 'Take Profit Hit 🎯';
        }
      } else if (activePosition.type === 'SELL') {
        if (currentCandle.high >= activePosition.sl) {
          isClosed = true;
          exitPrice = activePosition.sl;
          exitReason = 'Stop Loss Hit 🛑';
        } else if (currentCandle.low <= activePosition.tp) {
          isClosed = true;
          exitPrice = activePosition.tp;
          exitReason = 'Take Profit Hit 🎯';
        }
      }

      if (isClosed) {
        const pnl = activePosition.type === 'BUY'
          ? (exitPrice - activePosition.entryPrice) * activePosition.amount
          : (activePosition.entryPrice - exitPrice) * activePosition.amount;

        const returnedCapital = activePosition.entryPrice * activePosition.amount + pnl;
        currentBalance += returnedCapital;

        if (pnl > 0) {
          winCount++;
          grossProfit += pnl;
        } else {
          lossCount++;
          grossLoss += Math.abs(pnl);
        }

        closedTrades.push({
          id: `BT-${closedTrades.length + 1}`,
          openTime: activePosition.openTimeStr,
          closeTime: timeStr,
          asset: activePosition.asset,
          type: activePosition.type,
          entryPrice: Number(activePosition.entryPrice.toFixed(2)),
          exitPrice: Number(exitPrice.toFixed(2)),
          amount: Number(activePosition.amount.toFixed(4)),
          pnl: Number(pnl.toFixed(2)),
          pnlPct: Number(((pnl / (activePosition.entryPrice * activePosition.amount)) * 100).toFixed(2)),
          reason: exitReason,
          balanceAfter: Number(currentBalance.toFixed(2)),
        });

        activePosition = null;
      }
    }

    // Track peak portfolio balance and true portfolio equity drawdown %
    if (currentBalance > peakBalance) {
      peakBalance = currentBalance;
    }
    const currentDrawdown = ((peakBalance - currentBalance) / peakBalance) * 100;
    if (currentDrawdown > maxDrawdownPct) {
      maxDrawdownPct = currentDrawdown;
    }

    equityCurve.push({
      time: currentCandle.time,
      balance: Number(currentBalance.toFixed(2)),
    });

    // 2. Evaluate Strategy Signal for potential entry if no position is open
    // (In Intraday Mode, do NOT open new trades after 3:00 PM IST)
    const isLateForIntradayEntry = isIntradayMode && hours === 15 && minutes >= 0;

    if (!activePosition && !isLateForIntradayEntry) {
      const evalResult = evaluateStrategy(historicalSlice, strategyKey);

      if (
        (evalResult.signal === 'BUY' || evalResult.signal === 'SELL') &&
        evalResult.confidence >= 65
      ) {
        const tradeCapital = currentBalance * (tradeCapitalPct / 100);
        if (tradeCapital >= 10) {
          const amount = tradeCapital / price;
          const sl = evalResult.signal === 'BUY'
            ? price * (1 - stopLossPct / 100)
            : price * (1 + stopLossPct / 100);
          const tp = evalResult.signal === 'BUY'
            ? price * (1 + takeProfitPct / 100)
            : price * (1 - takeProfitPct / 100);

          currentBalance -= tradeCapital;

          activePosition = {
            type: evalResult.signal,
            entryPrice: price,
            amount,
            sl,
            tp,
            openTimeStr: timeStr,
            openDateStr: dayDateStr,
            asset: 'STOCK',
          };
        }
      }
    }
  }

  // Force close remaining open position at end of backtest dataset
  if (activePosition) {
    const lastCandle = candles[candles.length - 1];
    const exitPrice = lastCandle.close;
    const timeStr = new Date(lastCandle.time * 1000).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

    const pnl = activePosition.type === 'BUY'
      ? (exitPrice - activePosition.entryPrice) * activePosition.amount
      : (activePosition.entryPrice - exitPrice) * activePosition.amount;

    const returnedCapital = activePosition.entryPrice * activePosition.amount + pnl;
    currentBalance += returnedCapital;

    if (pnl > 0) {
      winCount++;
      grossProfit += pnl;
    } else {
      lossCount++;
      grossLoss += Math.abs(pnl);
    }

    closedTrades.push({
      id: `BT-${closedTrades.length + 1}`,
      openTime: activePosition.openTimeStr,
      closeTime: timeStr,
      asset: activePosition.asset,
      type: activePosition.type,
      entryPrice: Number(activePosition.entryPrice.toFixed(2)),
      exitPrice: Number(exitPrice.toFixed(2)),
      amount: Number(activePosition.amount.toFixed(4)),
      pnl: Number(pnl.toFixed(2)),
      pnlPct: Number(((pnl / (activePosition.entryPrice * activePosition.amount)) * 100).toFixed(2)),
      reason: 'Backtest Dataset End Square Off',
      balanceAfter: Number(currentBalance.toFixed(2)),
    });
  }

  const totalTrades = winCount + lossCount;
  const winRatePct = totalTrades > 0 ? (winCount / totalTrades) * 100 : 0;
  const netProfit = currentBalance - initialCapital;
  const netProfitPct = (netProfit / initialCapital) * 100;
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 99.9 : 0;
  const avgTradeReturn = totalTrades > 0 ? netProfit / totalTrades : 0;
  const totalDays = Math.max(1, uniqueDaysSet.size);
  const avgTradesPerDay = (totalTrades / totalDays).toFixed(1);

  return {
    success: true,
    trades: closedTrades,
    equityCurve,
    metrics: {
      initialCapital,
      finalBalance: Number(currentBalance.toFixed(2)),
      netProfit: Number(netProfit.toFixed(2)),
      netProfitPct: Number(netProfitPct.toFixed(2)),
      winRatePct: Number(winRatePct.toFixed(1)),
      totalTrades,
      winCount,
      lossCount,
      profitFactor: Number(profitFactor.toFixed(2)),
      maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
      avgTradeReturn: Number(avgTradeReturn.toFixed(2)),
      totalDays,
      avgTradesPerDay,
      isIntradayMode,
    },
  };
}
