/**
 * Advanced Quantitative Backtesting Engine
 * Simulates historical strategy performance over Yahoo Finance OHLC candles.
 * Includes:
 * 1. Indian Transaction Costs & Taxes (Brokerage, STT, Exchange Fees, GST, Stamp Duty)
 * 2. Execution Slippage Modeling (0.05%)
 * 3. Prevention of Look-Ahead Bias (Signal at candle N, Fill at candle N+1 Open)
 * 4. Conservative SL/TP Collision handling (Stop-Loss first when both hit in same candle)
 * 5. Intraday MIS 3:15 PM IST Auto Square-off Rules
 */

import { evaluateStrategy } from './strategyEngine.js';

export const BACKTEST_PRESETS = [
  { id: '7d', label: '7 Days', days: 7, interval: '5m' },
  { id: '30d', label: '30 Days', days: 30, interval: '15m' },
  { id: '90d', label: '90 Days', days: 90, interval: '1h' },
  { id: '1y', label: '1 Year', days: 365, interval: '1d' },
];

/**
 * Calculate Indian Regulatory & Transaction Costs (Intraday MIS)
 */
function calculateIndianTransactionCosts(turnover, isSell = false) {
  const brokerage = Math.min(20, turnover * 0.0003); // ₹20 flat or 0.03%
  const stt = isSell ? turnover * 0.00025 : 0; // 0.025% STT on sell side for intraday
  const txnCharges = turnover * 0.0000345; // 0.00345% NSE exchange fee
  const gst = (brokerage + txnCharges) * 0.18; // 18% GST on brokerage + txn charges
  const sebiFee = turnover * 0.000001; // 0.0001% SEBI fee
  const stampDuty = !isSell ? turnover * 0.00003 : 0; // 0.003% Stamp Duty on buy side

  return brokerage + stt + txnCharges + gst + sebiFee + stampDuty;
}

/**
 * Run quantitative backtest over historical candles
 */
export function runBacktest(candles, options = {}) {
  const {
    initialCapital = 100000,
    allocationPct = 25,
    stopLossPct = 0.8,
    takeProfitPct = 2.0,
    strategyId = 'MULTI_CONFLUENCE',
    isIntradayMode = true,
    slippagePct = 0.05, // 0.05% slippage model
    includeCosts = true, // Account for brokerage, STT, and taxes
  } = options;

  if (!candles || candles.length < 35) {
    return {
      success: false,
      error: 'Insufficient candle data for backtesting (minimum 35 candles required).',
    };
  }

  let capital = initialCapital;
  let activePosition = null;
  const trades = [];
  const equityCurve = [];
  let pendingSignal = null;

  let winCount = 0;
  let lossCount = 0;
  let totalGrossProfit = 0;
  let totalGrossLoss = 0;
  let totalTransactionCosts = 0;
  let maxConsecutiveWins = 0;
  let maxConsecutiveLosses = 0;
  let currentWins = 0;
  let currentLosses = 0;

  // Track trading days
  const uniqueDays = new Set();

  for (let i = 25; i < candles.length; i++) {
    const currentCandle = candles[i];
    const prevCandle = candles[i - 1];
    const candleTimeStr = currentCandle.timeStr || new Date(currentCandle.time * 1000).toISOString();
    const dateObj = new Date(currentCandle.time * 1000);
    const dateKey = dateObj.toISOString().split('T')[0];
    uniqueDays.add(dateKey);

    const hours = dateObj.getUTCHours() + 5 + Math.floor((dateObj.getUTCMinutes() + 30) / 60);
    const minutes = (dateObj.getUTCMinutes() + 30) % 60;
    const is315PMSquareOffTime = isIntradayMode && hours === 15 && minutes >= 15;

    // STEP 1: FILL PENDING SIGNAL FROM PREVIOUS CANDLE (Prevents Look-Ahead Bias)
    if (pendingSignal && !activePosition) {
      const baseEntryPrice = currentCandle.open;
      // Apply Entry Slippage (Higher for BUY, Lower for SELL)
      const fillEntryPrice = pendingSignal.type === 'BUY'
        ? baseEntryPrice * (1 + slippagePct / 100)
        : baseEntryPrice * (1 - slippagePct / 100);

      const tradeCapital = capital * (allocationPct / 100);
      const amount = tradeCapital / fillEntryPrice;

      const slPrice = pendingSignal.type === 'BUY'
        ? fillEntryPrice * (1 - stopLossPct / 100)
        : fillEntryPrice * (1 + stopLossPct / 100);

      const tpPrice = pendingSignal.type === 'BUY'
        ? fillEntryPrice * (1 + takeProfitPct / 100)
        : fillEntryPrice * (1 - takeProfitPct / 100);

      const entryCost = includeCosts ? calculateIndianTransactionCosts(tradeCapital, pendingSignal.type === 'SELL') : 0;
      totalTransactionCosts += entryCost;

      activePosition = {
        id: `BT-${trades.length + 1}`,
        asset: options.symbol || 'ASSET',
        type: pendingSignal.type,
        entryPrice: fillEntryPrice,
        amount,
        sl: slPrice,
        tp: tpPrice,
        entryTime: candleTimeStr,
        entryCost,
      };

      pendingSignal = null;
    }

    // STEP 2: CHECK SL / TP / 3:15 PM SQUARE-OFF ON CURRENT ACTIVE POSITION
    if (activePosition) {
      let exitReason = null;
      let rawExitPrice = currentCandle.close;

      const hitSL = activePosition.type === 'BUY'
        ? currentCandle.low <= activePosition.sl
        : currentCandle.high >= activePosition.sl;

      const hitTP = activePosition.type === 'BUY'
        ? currentCandle.high >= activePosition.tp
        : currentCandle.low <= activePosition.tp;

      // CONSERVATIVE COLLISION HANDLING: If both SL & TP are hit in same candle, apply Stop Loss First!
      if (hitSL && hitTP) {
        exitReason = 'Stop Loss Hit (Conservative Ambiguity Rule) 🛑';
        rawExitPrice = activePosition.sl;
      } else if (hitSL) {
        exitReason = 'Stop Loss Hit 🛑';
        rawExitPrice = activePosition.sl;
      } else if (hitTP) {
        exitReason = 'Take Profit Target Hit 🎯';
        rawExitPrice = activePosition.tp;
      } else if (is315PMSquareOffTime) {
        exitReason = 'Intraday 3:15 PM IST Auto Square-Off ⏰';
        rawExitPrice = currentCandle.close;
      }

      if (exitReason) {
        // Apply Exit Slippage
        const fillExitPrice = activePosition.type === 'BUY'
          ? rawExitPrice * (1 - slippagePct / 100)
          : rawExitPrice * (1 + slippagePct / 100);

        const grossPnl = activePosition.type === 'BUY'
          ? (fillExitPrice - activePosition.entryPrice) * activePosition.amount
          : (activePosition.entryPrice - fillExitPrice) * activePosition.amount;

        const exitTurnover = fillExitPrice * activePosition.amount;
        const exitCost = includeCosts ? calculateIndianTransactionCosts(exitTurnover, activePosition.type === 'BUY') : 0;
        totalTransactionCosts += exitCost;

        const netPnl = grossPnl - activePosition.entryCost - exitCost;
        capital += netPnl;

        if (netPnl > 0) {
          winCount++;
          currentWins++;
          currentLosses = 0;
          maxConsecutiveWins = Math.max(maxConsecutiveWins, currentWins);
          totalGrossProfit += netPnl;
        } else {
          lossCount++;
          currentLosses++;
          currentWins = 0;
          maxConsecutiveLosses = Math.max(maxConsecutiveLosses, currentLosses);
          totalGrossLoss += Math.abs(netPnl);
        }

        trades.push({
          id: activePosition.id,
          type: activePosition.type,
          entryTime: activePosition.entryTime,
          exitTime: candleTimeStr,
          entryPrice: activePosition.entryPrice,
          exitPrice: fillExitPrice,
          amount: activePosition.amount,
          grossPnl,
          netPnl,
          pnlPct: (netPnl / (activePosition.entryPrice * activePosition.amount)) * 100,
          reason: exitReason,
          costs: activePosition.entryCost + exitCost,
          balanceAfter: capital,
        });

        activePosition = null;
      }
    }

    // STEP 3: GENERATE SIGNAL AT END OF CANDLE FOR NEXT CANDLE FILL
    if (!activePosition && !pendingSignal) {
      const historicalSlice = candles.slice(0, i + 1);
      const evalResult = evaluateStrategy(historicalSlice, strategyId, {
        stopLossPct,
        takeProfitPct,
      });

      // Require Signal Score >= 70 for backtest entry
      if (
        (evalResult.signal === 'BUY' || evalResult.signal === 'SELL') &&
        evalResult.signalScore >= 70
      ) {
        pendingSignal = {
          type: evalResult.signal,
          score: evalResult.signalScore,
        };
      }
    }

    equityCurve.push({
      time: currentCandle.time,
      equity: capital,
    });
  }

  const totalTrades = trades.length;
  const winRatePct = totalTrades > 0 ? (winCount / totalTrades) * 100 : 0;
  const netProfit = capital - initialCapital;
  const netProfitPct = (netProfit / initialCapital) * 100;
  const profitFactor = totalGrossLoss > 0 ? totalGrossProfit / totalGrossLoss : totalGrossProfit > 0 ? 999 : 1;

  // Expectancy calculation
  const avgWin = winCount > 0 ? totalGrossProfit / winCount : 0;
  const avgLoss = lossCount > 0 ? totalGrossLoss / lossCount : 0;
  const expectancy = totalTrades > 0 ? ((winRatePct / 100) * avgWin) - (((100 - winRatePct) / 100) * avgLoss) : 0;

  // Max Drawdown calculation
  let peakEquity = initialCapital;
  let maxDrawdownPct = 0;
  equityCurve.forEach((point) => {
    if (point.equity > peakEquity) peakEquity = point.equity;
    const drawdown = ((peakEquity - point.equity) / peakEquity) * 100;
    if (drawdown > maxDrawdownPct) maxDrawdownPct = drawdown;
  });

  const totalDays = uniqueDays.size || 1;
  const avgTradesPerDay = totalTrades / totalDays;

  return {
    success: true,
    summary: {
      initialCapital,
      finalCapital: capital,
      netProfit,
      netProfitPct,
      totalTrades,
      winCount,
      lossCount,
      winRatePct,
      profitFactor,
      maxDrawdownPct,
      totalTransactionCosts,
      totalGrossProfit,
      totalGrossLoss,
      avgWin,
      avgLoss,
      expectancy,
      maxConsecutiveWins,
      maxConsecutiveLosses,
      totalDays,
      avgTradesPerDay,
    },
    trades,
    equityCurve,
  };
}
