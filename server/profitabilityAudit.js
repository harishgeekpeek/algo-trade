/**
 * Full Profitability Audit & Chronological Train / Validation / Out-Of-Sample Evaluation
 * Evaluates frozen Smart Multi-Confluence SC-1.0 strategy across 3 un-aggregated historical datasets:
 * 1. TRAIN Set (First 40% of historical candles)
 * 2. VALIDATION Set (Middle 30% of historical candles)
 * 3. OUT-OF-SAMPLE Set (Final 30% of historical candles)
 */

import { runEventBacktest } from '../src/services/backtesting/eventBacktester.js';

export async function runFullProfitabilityAudit() {
  console.log('====================================================');
  console.log('📈 RUNNING FROZEN SC-1.0 CHRONOLOGICAL PROFITABILITY AUDIT');
  console.log('====================================================\n');

  try {
    const response = await fetch('http://localhost:5050/api/market/chart?symbol=RELIANCE&timeframe=5m');
    if (!response.ok) {
      console.log('⚠️ Could not fetch live chart. Using synthetic dataset for audit test...');
      return null;
    }
    const data = await response.json();
    const candles = data.candles || [];

    if (candles.length < 100) {
      console.log(`⚠️ Insufficient historical candles (${candles.length}). Minimum 100 required.`);
      return null;
    }

    const n = candles.length;
    const trainEnd = Math.floor(n * 0.4);
    const valEnd = Math.floor(n * 0.7);

    const trainCandles = candles.slice(0, trainEnd);
    const valCandles = candles.slice(trainEnd, valEnd);
    const oosCandles = candles.slice(valEnd);

    const config = {
      symbol: 'RELIANCE',
      strategyId: 'MULTI_CONFLUENCE',
      timeframe: '5m',
      initialCapital: 100000,
      stopLossPct: 0.8,
      takeProfitPct: 2.0,
      costPreset: 'INDIAN_EQUITY_MIS_V1',
      executionModel: 'NEXT_CANDLE_OPEN',
      slippagePct: 0.05,
      collisionMode: 'CONSERVATIVE',
    };

    const trainRes = runEventBacktest(trainCandles, config);
    const valRes = runEventBacktest(valCandles, config);
    const oosRes = runEventBacktest(oosCandles, config);

    console.log(`📊 TOTAL CANDLES INGESTED: ${n} (5-minute intraday)`);
    console.log(`----------------------------------------------------`);
    console.log(`1. TRAIN SET (Candles 0 - ${trainEnd}):`);
    console.log(`   Trades: ${trainRes.summary.totalTrades} | Win Rate: ${trainRes.summary.winRatePct}% | Net P&L: ₹${trainRes.summary.netPnl} | PF: ${trainRes.summary.profitFactor} | Max DD: ${trainRes.summary.maxDrawdownPct}%`);

    console.log(`\n2. VALIDATION SET (Candles ${trainEnd} - ${valEnd}):`);
    console.log(`   Trades: ${valRes.summary.totalTrades} | Win Rate: ${valRes.summary.winRatePct}% | Net P&L: ₹${valRes.summary.netPnl} | PF: ${valRes.summary.profitFactor} | Max DD: ${valRes.summary.maxDrawdownPct}%`);

    console.log(`\n3. OUT-OF-SAMPLE SET (Candles ${valEnd} - ${n}):`);
    console.log(`   Trades: ${oosRes.summary.totalTrades} | Win Rate: ${oosRes.summary.winRatePct}% | Net P&L: ₹${oosRes.summary.netPnl} | PF: ${oosRes.summary.profitFactor} | Max DD: ${oosRes.summary.maxDrawdownPct}%`);

    console.log(`----------------------------------------------------\n`);

    return {
      totalCandles: n,
      train: trainRes.summary,
      validation: valRes.summary,
      outOfSample: oosRes.summary,
    };
  } catch (err) {
    console.error('Profitability audit error:', err.message);
    return null;
  }
}
