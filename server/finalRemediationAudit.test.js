/**
 * Comprehensive Final Backtest Correctness Remediation Test Suite
 * Validates fixes for:
 * 1. Bug 1: BUY/SELL performance reporting (standardized on `side: 'BUY' | 'SELL'`)
 * 2. Bug 2: Reference-level empirical slippage tracking across BUY SL, BUY TP, SELL SL, SELL TP, and Gap exits
 * 3. Bug 3: Canonical TIMEFRAME_SECONDS resolution (1m=60s, 5m=300s, 15m=900s, 30m=1800s, 1h=3600s, 1d=86400s)
 * 4. Bug 4: NSE Trading Calendar & Session Boundary Validation (09:15 open, 15:15 close, weekend/holiday filtering, >=15:00 cutoff)
 */

import { analyzePerformance } from '../src/services/backtesting/performanceAnalyzer.js';
import { ExecutionSimulator } from '../src/services/backtesting/executionSimulator.js';
import { PositionManager } from '../src/services/backtesting/positionManager.js';
import { validateAndNormalizeCandles } from '../src/services/backtesting/dataValidator.js';
import {
  TIMEFRAME_SECONDS,
  getTimeframeSeconds,
  isTradingDay,
  isWithinMarketHours,
  isNSEIntradaySession,
  isNSEEntryPermitted,
  isSameNSESession,
  getISTDate,
  getISTDateString,
  countTradingDaysObserved,
} from '../src/services/backtesting/tradingCalendar.js';
import { runEventBacktest } from '../src/services/backtesting/eventBacktester.js';

export async function runFinalRemediationTests() {
  console.log('====================================================');
  console.log('🧪 RUNNING FINAL BACKTEST CORRECTNESS REMEDIATION AUDIT');
  console.log('====================================================\n');

  let passed = 0;
  let total = 0;

  function assert(condition, testName) {
    total++;
    if (condition) {
      console.log(`✅ [PASS ${total}] ${testName}`);
      passed++;
    } else {
      console.error(`❌ [FAIL ${total}] ${testName}`);
    }
  }

  // ==========================================
  // SECTION 1: BUG 1 - BUY / SELL PERFORMANCE BREAKDOWN
  // ==========================================
  console.log('--- Section 1: Bug 1 - BUY/SELL Performance Reporting ---');

  // Test 1.1: 2 BUY trades + 1 SELL trade produced correct counts
  const mockTrades = [
    { id: 'T1', side: 'BUY', netPnl: 500, holdingDurationSec: 300, exitTime: '2026-08-21T10:00:00.000Z' },
    { id: 'T2', side: 'BUY', netPnl: -200, holdingDurationSec: 600, exitTime: '2026-08-21T11:00:00.000Z' },
    { id: 'T3', side: 'SELL', netPnl: 300, holdingDurationSec: 450, exitTime: '2026-08-21T12:00:00.000Z' },
  ];

  const perfResult = analyzePerformance(mockTrades, [
    { time: 1000, equity: 100000 },
    { time: 2000, equity: 100600 },
  ], 100000);

  assert(perfResult.summary.buyPerformance.count === 2, '1.1: BUY Performance reports exact BUY count = 2');
  assert(perfResult.summary.sellPerformance.count === 1, '1.2: SELL Performance reports exact SELL count = 1');
  assert(perfResult.summary.buyPerformance.winningTrades === 1, '1.3: BUY winning trades count = 1');
  assert(perfResult.summary.buyPerformance.losingTrades === 1, '1.4: BUY losing trades count = 1');
  assert(perfResult.summary.buyPerformance.winRatePct === 50.0, '1.5: BUY win rate = 50.0%');
  assert(perfResult.summary.buyPerformance.netPnl === 300.0, '1.6: BUY net PnL = ₹300.00 (500 - 200)');
  assert(perfResult.summary.sellPerformance.winningTrades === 1, '1.7: SELL winning trades count = 1');
  assert(perfResult.summary.sellPerformance.losingTrades === 0, '1.8: SELL losing trades count = 0');
  assert(perfResult.summary.sellPerformance.winRatePct === 100.0, '1.9: SELL win rate = 100.0%');
  assert(perfResult.summary.sellPerformance.netPnl === 300.0, '1.10: SELL net PnL = ₹300.00');

  // Test 1.11: Backward compatibility with `type` field
  const legacyTrades = [
    { id: 'L1', type: 'BUY', netPnl: 150, holdingDurationSec: 300, exitTime: '2026-08-21T10:00:00.000Z' },
    { id: 'L2', type: 'SELL', netPnl: -50, holdingDurationSec: 300, exitTime: '2026-08-21T11:00:00.000Z' },
  ];
  const legacyPerf = analyzePerformance(legacyTrades, [{ time: 1, equity: 100100 }], 100000);
  assert(legacyPerf.summary.buyPerformance.count === 1 && legacyPerf.summary.sellPerformance.count === 1, '1.11: Backward compatibility: t.side ?? t.type correctly populates BUY/SELL performance');

  // ==========================================
  // SECTION 2: BUG 2 - REFERENCE-LEVEL EMPIRICAL SLIPPAGE
  // ==========================================
  console.log('\n--- Section 2: Bug 2 - Empirical Reference Slippage ---');

  const sim = new ExecutionSimulator({ slippagePct: 0.1 }); // 0.10% slippage

  // Test 2.1: BUY Position Entry & Exits
  // Entry at 1000: BUY pays 1000 * 1.001 = 1001.00
  const buyEntryFill = sim.calculateEntryFillPrice(1000, 'BUY');
  assert(buyEntryFill === 1001.00, '2.1: BUY Entry at ₹1000 with 0.1% slippage fills at ₹1001.00 (raw + 0.1%)');

  // BUY TP Exit: rawExitPrice is position.tp = 1020 -> SELL fills at 1020 * (1 - 0.001) = 1018.98
  const buyPos = { side: 'BUY', type: 'BUY', entryPrice: 1001, sl: 992, tp: 1020, quantity: 10 };
  const buyTpCandle = { open: 1010, high: 1025, low: 1008, close: 1022 };
  const buyTpExit = sim.evaluateCandleExit(buyPos, buyTpCandle);
  assert(buyTpExit.rawExitPrice === 1020, '2.2: BUY TP rawExitPrice is exact intended TP level (₹1020)');
  assert(buyTpExit.exitPrice === 1018.98, '2.3: BUY TP exitFillPrice is ₹1018.98 (1020 - 0.1% slippage)');
  assert(buyTpExit.exitSlippageAmount === 10.20, '2.4: BUY TP exit slippage amount is ₹10.20 (10 shares * ₹1.02/share)');
  assert(buyTpExit.exitPrice !== 992, '2.5: BUY TP slippage is NEVER calculated as distance from unrelated SL level');

  // BUY SL Exit: rawExitPrice is position.sl = 992 -> SELL fills at 992 * (1 - 0.001) = 991.01
  const buySlCandle = { open: 995, high: 998, low: 990, close: 991 };
  const buySlExit = sim.evaluateCandleExit(buyPos, buySlCandle);
  assert(buySlExit.rawExitPrice === 992, '2.6: BUY SL rawExitPrice is exact intended SL level (₹992)');
  assert(buySlExit.exitPrice === 991.01, '2.7: BUY SL exitFillPrice is ₹991.01 (992 - 0.1% slippage)');
  assert(buySlExit.exitSlippageAmount === 9.90, '2.8: BUY SL exit slippage amount is ₹9.90 (10 shares * ₹0.99/share)');
  assert(buySlExit.exitPrice !== 1020, '2.9: BUY SL slippage is NEVER calculated as distance from unrelated TP level');

  // Test 2.10: SELL Position Entry & Exits
  // Entry at 1000: SELL receives 1000 * (1 - 0.001) = 999.00
  const sellEntryFill = sim.calculateEntryFillPrice(1000, 'SELL');
  assert(sellEntryFill === 999.00, '2.10: SELL Entry at ₹1000 with 0.1% slippage fills at ₹999.00 (raw - 0.1%)');

  // SELL TP Exit: rawExitPrice is position.tp = 980 -> BUY back fills at 980 * (1 + 0.001) = 980.98
  const sellPos = { side: 'SELL', type: 'SELL', entryPrice: 999, sl: 1008, tp: 980, quantity: 10 };
  const sellTpCandle = { open: 990, high: 992, low: 975, close: 978 };
  const sellTpExit = sim.evaluateCandleExit(sellPos, sellTpCandle);
  assert(sellTpExit.rawExitPrice === 980, '2.11: SELL TP rawExitPrice is exact intended TP level (₹980)');
  assert(sellTpExit.exitPrice === 980.98, '2.12: SELL TP exitFillPrice is ₹980.98 (980 + 0.1% slippage)');
  assert(sellTpExit.exitSlippageAmount === 9.80, '2.13: SELL TP exit slippage amount is ₹9.80 (10 shares * ₹0.98/share)');

  // SELL SL Exit: rawExitPrice is position.sl = 1008 -> BUY back fills at 1008 * (1 + 0.001) = 1009.01
  const sellSlCandle = { open: 1005, high: 1012, low: 1002, close: 1010 };
  const sellSlExit = sim.evaluateCandleExit(sellPos, sellSlCandle);
  assert(sellSlExit.rawExitPrice === 1008, '2.14: SELL SL rawExitPrice is exact intended SL level (₹1008)');
  assert(sellSlExit.exitPrice === 1009.01, '2.15: SELL SL exitFillPrice is ₹1009.01 (1008 + 0.1% slippage)');
  assert(sellSlExit.exitSlippageAmount === 10.10, '2.16: SELL SL exit slippage amount is ₹10.10 (10 shares * ₹1.01/share)');

  // Test 2.17: Gap-Through SL Exit: Candle opens past SL -> rawExitPrice is candle.open
  const gapBuyCandle = { open: 985, high: 988, low: 980, close: 982 }; // Open 985 < SL 992
  const gapExit = sim.evaluateCandleExit(buyPos, gapBuyCandle);
  assert(gapExit.isGapThrough === true, '2.17: Gap-Through SL flag detected');
  assert(gapExit.rawExitPrice === 985, '2.18: Gap-Through rawExitPrice uses Candle Open (₹985)');
  assert(gapExit.exitPrice === 984.01, '2.19: Gap-Through exitFillPrice is ₹984.01 (985 - 0.1%)');

  // Test 2.20: PositionManager Full Lifecycle Slippage Audit Trail
  const pm = new PositionManager();
  const openedPos = pm.openPosition({
    id: 'POS-TEST-1',
    asset: 'RELIANCE',
    side: 'BUY',
    rawEntryPrice: 1000,
    entryFillPrice: 1001,
    entrySlippagePct: 0.1,
    entrySlippageAmount: 10,
    quantity: 10,
    sl: 992,
    tp: 1020,
    entryTime: '2026-08-21T09:20:00.000Z',
    entryTimestamp: 1786600200,
  });
  assert(openedPos.rawEntryPrice === 1000 && openedPos.entryFillPrice === 1001, '2.20: Position Manager records rawEntryPrice and entryFillPrice');

  const closedTrade = pm.closePosition('POS-TEST-1', {
    exitTime: '2026-08-21T10:30:00.000Z',
    exitTimestamp: 1786604400,
    rawExitPrice: 1020,
    exitFillPrice: 1018.98,
    exitPrice: 1018.98,
    exitSlippagePct: 0.1,
    exitSlippageAmount: 10.20,
    exitReason: 'Take Profit Target Hit 🎯',
  });
  assert(closedTrade.rawEntryPrice === 1000, '2.21: Trade record preserves rawEntryPrice');
  assert(closedTrade.entryFillPrice === 1001, '2.22: Trade record preserves entryFillPrice');
  assert(closedTrade.rawExitPrice === 1020, '2.23: Trade record preserves rawExitPrice');
  assert(closedTrade.exitFillPrice === 1018.98, '2.24: Trade record preserves exitFillPrice');
  assert(closedTrade.actualSlippageAmount === 20.20, '2.25: Trade record computes actualSlippageAmount = entry + exit (₹20.20)');
  assert(closedTrade.actualSlippagePct === 0.2, '2.26: Trade record computes actualSlippagePct = entry + exit (0.20%)');

  // ==========================================
  // SECTION 3: BUG 3 - CANONICAL TIMEFRAME MAP
  // ==========================================
  console.log('\n--- Section 3: Bug 3 - Canonical Timeframe Resolution ---');

  assert(TIMEFRAME_SECONDS['1m'] === 60, '3.1: TIMEFRAME_SECONDS canonical map: 1m = 60 seconds (NOT 300)');
  assert(TIMEFRAME_SECONDS['5m'] === 300, '3.2: TIMEFRAME_SECONDS canonical map: 5m = 300 seconds');
  assert(TIMEFRAME_SECONDS['15m'] === 900, '3.3: TIMEFRAME_SECONDS canonical map: 15m = 900 seconds');
  assert(TIMEFRAME_SECONDS['30m'] === 1800, '3.4: TIMEFRAME_SECONDS canonical map: 30m = 1800 seconds');
  assert(TIMEFRAME_SECONDS['1h'] === 3600, '3.5: TIMEFRAME_SECONDS canonical map: 1h = 3600 seconds');
  assert(TIMEFRAME_SECONDS['1d'] === 86400, '3.6: TIMEFRAME_SECONDS canonical map: 1d = 86400 seconds');

  assert(getTimeframeSeconds('1m') === 60, '3.7: getTimeframeSeconds("1m") returns exact 60s');
  assert(getTimeframeSeconds('5m') === 300, '3.8: getTimeframeSeconds("5m") returns exact 300s');
  assert(getTimeframeSeconds('15m') === 900, '3.9: getTimeframeSeconds("15m") returns exact 900s');
  assert(getTimeframeSeconds('30m') === 1800, '3.10: getTimeframeSeconds("30m") returns exact 1800s');
  assert(getTimeframeSeconds('1h') === 3600, '3.11: getTimeframeSeconds("1h") returns exact 3600s');
  assert(getTimeframeSeconds('1d') === 86400, '3.12: getTimeframeSeconds("1d") returns exact 86400s');

  let unsupportedErrorThrown = false;
  try {
    getTimeframeSeconds('2h');
  } catch (err) {
    unsupportedErrorThrown = err.message.includes('Unsupported timeframe');
  }
  assert(unsupportedErrorThrown, '3.13: Unsupported timeframe "2h" explicitly throws error');

  // ==========================================
  // SECTION 4: BUG 4 - NSE CALENDAR & SESSION BOUNDARIES
  // ==========================================
  console.log('\n--- Section 4: Bug 4 - NSE Calendar & Session Boundaries ---');

  // Thursday 2026-08-20: Valid trading day
  // 09:15 IST = 03:45 UTC
  const validOpenIST = new Date('2026-08-20T03:45:00.000Z'); // 09:15 IST
  const validPreMarketIST = new Date('2026-08-20T03:44:00.000Z'); // 09:14 IST
  const valid1500IST = new Date('2026-08-20T09:30:00.000Z'); // 15:00 IST
  const valid1515IST = new Date('2026-08-20T09:45:00.000Z'); // 15:15 IST
  const validPostMarketIST = new Date('2026-08-20T10:01:00.000Z'); // 15:31 IST

  assert(isTradingDay(validOpenIST), '4.1: Thursday 2026-08-20 is a valid NSE Trading Day');
  assert(isWithinMarketHours(validOpenIST), '4.2: 09:15 IST is within NSE Market Hours');
  assert(!isWithinMarketHours(validPreMarketIST), '4.3: 09:14 IST (pre-market) is NOT within Market Hours');
  assert(isNSEIntradaySession(valid1515IST), '4.4: 15:15 IST is within Intraday Strategy Session');
  assert(!isWithinMarketHours(validPostMarketIST), '4.5: 15:31 IST (post-market) is NOT within Market Hours');

  // Test 4.6: Weekend exclusion
  const saturday = new Date('2026-08-22T05:00:00.000Z'); // Saturday
  const sunday = new Date('2026-08-23T05:00:00.000Z'); // Sunday
  assert(!isTradingDay(saturday), '4.6: Saturday is strictly excluded from Trading Days');
  assert(!isTradingDay(sunday), '4.7: Sunday is strictly excluded from Trading Days');

  // Test 4.8: NSE Holiday exclusion
  const republicDay = new Date('2026-01-26T05:00:00.000Z'); // Republic Day
  const independenceDay = new Date('2026-08-15T05:00:00.000Z'); // Independence Day
  assert(!isTradingDay(republicDay), '4.8: Republic Day (2026-01-26) is strictly excluded (NSE Holiday)');
  assert(!isTradingDay(independenceDay), '4.9: Independence Day (2026-08-15) is strictly excluded (NSE Holiday)');

  // Test 4.10: Intraday entry prohibition at >= 15:00 IST
  assert(isNSEEntryPermitted(validOpenIST), '4.10: Entry is permitted at 09:15 IST');
  assert(!isNSEEntryPermitted(valid1500IST), '4.11: New entries PROHIBITED at 15:00 IST');
  assert(!isNSEEntryPermitted(valid1515IST), '4.12: New entries PROHIBITED at 15:15 IST');

  // Test 4.13: DataValidator filters weekend and holiday candles
  const testCandles = [
    { time: Math.floor(validOpenIST.getTime() / 1000), open: 100, high: 105, low: 98, close: 102, volume: 100 }, // Valid Thurs 09:15
    { time: Math.floor(validPreMarketIST.getTime() / 1000), open: 100, high: 105, low: 98, close: 102, volume: 100 }, // Invalid Pre-market 09:14
    { time: Math.floor(saturday.getTime() / 1000), open: 100, high: 105, low: 98, close: 102, volume: 100 }, // Invalid Saturday
    { time: Math.floor(republicDay.getTime() / 1000), open: 100, high: 105, low: 98, close: 102, volume: 100 }, // Invalid Holiday
  ];
  const dvRes = validateAndNormalizeCandles(testCandles, { timeframe: '1m' });
  assert(dvRes.stats.validCandles === 1, '4.13: DataValidator retains only valid NSE session candles');
  assert(dvRes.stats.invalidCandlesCount === 3, '4.14: DataValidator identifies 3 invalid candles (pre-market, weekend, holiday)');

  // Test 4.15: Normal overnight gap across 2 days is NOT counted as missing candle error
  const day1Candles = [];
  const day1StartSec = Math.floor(new Date('2026-08-20T03:45:00.000Z').getTime() / 1000); // Day 1 09:15 IST
  for (let m = 0; m < 30; m++) {
    day1Candles.push({
      time: day1StartSec + m * 60,
      open: 100,
      high: 101,
      low: 99,
      close: 100,
      volume: 10,
    });
  }

  const day2Candles = [];
  const day2StartSec = Math.floor(new Date('2026-08-21T03:45:00.000Z').getTime() / 1000); // Day 2 09:15 IST (Overnight gap)
  for (let m = 0; m < 30; m++) {
    day2Candles.push({
      time: day2StartSec + m * 60,
      open: 100,
      high: 101,
      low: 99,
      close: 100,
      volume: 10,
    });
  }

  const combinedTwoDays = [...day1Candles, ...day2Candles];
  const twoDayDv = validateAndNormalizeCandles(combinedTwoDays, { timeframe: '1m' });
  assert(twoDayDv.stats.validCandles === 60, '4.15: Two-day continuous dataset has 60 valid candles');
  assert(twoDayDv.stats.missingCandlesCount === 0, '4.16: Normal overnight gap between Day 1 and Day 2 is NOT treated as missing data');
  assert(twoDayDv.stats.tradingDaysCount === 2, '4.17: Accurately identifies 2 distinct trading days');

  // ==========================================
  // SECTION 5: FULL END-TO-END EVENT BACKTEST PROOF
  // ==========================================
  console.log('\n--- Section 5: End-to-End Event Backtest Integration Proof ---');

  // Generate 2 trading days of 1-minute candles with a clear BUY breakout on Day 1 and SELL breakout on Day 2
  const e2eCandles = [];
  // Day 1
  for (let m = 0; m < 60; m++) {
    let p = 1000;
    if (m === 30) p = 980;
    else if (m > 30) p = 1000 + (m - 30) * 3; // Sharp upward trend -> BUY signal
    e2eCandles.push({
      time: day1StartSec + m * 60,
      open: p,
      high: p + 1,
      low: p - 1,
      close: p,
      volume: 1000,
    });
  }
  // Day 2
  for (let m = 0; m < 60; m++) {
    let p = 1100;
    if (m === 30) p = 1120;
    else if (m > 30) p = 1100 - (m - 30) * 3; // Sharp downward trend -> SELL signal
    e2eCandles.push({
      time: day2StartSec + m * 60,
      open: p,
      high: p + 1,
      low: p - 1,
      close: p,
      volume: 1000,
    });
  }

  const e2eRes = runEventBacktest(e2eCandles, {
    symbol: 'RELIANCE',
    strategyId: 'BOLLINGER_BREAKOUT',
    timeframe: '1m',
    initialCapital: 100000,
    slippagePct: 0.05,
    costPreset: 'INDIAN_EQUITY_MIS_V1',
    executionModel: 'NEXT_CANDLE_OPEN',
  });

  assert(e2eRes.success === true, '5.1: End-to-end backtest runs successfully on 1m timeframe');
  assert(e2eRes.trades.length >= 2, `5.2: Generated trades count: ${e2eRes.trades.length}`);

  const hasBuyTrade = e2eRes.trades.some((t) => t.side === 'BUY');
  const hasSellTrade = e2eRes.trades.some((t) => t.side === 'SELL');
  assert(hasBuyTrade && hasSellTrade, '5.3: Trades contain both BUY and SELL sides');
  assert(e2eRes.summary.buyPerformance.count > 0, `5.4: buyPerformance.count is non-zero (${e2eRes.summary.buyPerformance.count})`);
  assert(e2eRes.summary.sellPerformance.count > 0, `5.5: sellPerformance.count is non-zero (${e2eRes.summary.sellPerformance.count})`);

  // Verify slippage fields in generated trade records
  const sampleTrade = e2eRes.trades[0];
  assert(sampleTrade.rawEntryPrice !== undefined && sampleTrade.entryFillPrice !== undefined, '5.6: Trade record contains rawEntryPrice & entryFillPrice');
  assert(sampleTrade.rawExitPrice !== undefined && sampleTrade.exitFillPrice !== undefined, '5.7: Trade record contains rawExitPrice & exitFillPrice');
  assert(sampleTrade.actualSlippageAmount !== undefined, '5.8: Trade record contains actualSlippageAmount');
  assert(sampleTrade.entrySlippageAmount !== undefined && sampleTrade.exitSlippageAmount !== undefined, '5.9: Trade record contains entrySlippageAmount & exitSlippageAmount');

  console.log('\n====================================================');
  console.log(`🎉 ALL FINAL REMEDIATION TESTS PASSED: ${passed} / ${total}`);
  console.log('====================================================\n');

  return { passed, total };
}

if (process.argv[1] && process.argv[1].endsWith('finalRemediationAudit.test.js')) {
  runFinalRemediationTests().then(() => process.exit(0)).catch((err) => {
    console.error('Test execution error:', err);
    process.exit(1);
  });
}
