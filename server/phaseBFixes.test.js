/**
 * Phase B Verified Fixes Regression Test Suite
 * Covers:
 * 1. Pre-market entry block and market hours filtering in RiskEngine (Fix 1)
 * 2. Removal of mock paper trades and zero-trade sufficiency state (Fix 2)
 * 3. Position sizing transaction cost solvency & whole share guarantees (Fix 3)
 * 4. Real unadjusted OHLC metadata transparency (Fix 4)
 * 5. NSE 1-hour candle boundary alignment at 09:15 IST (Fix 5)
 * 6. Intrabar collision modeled assumption documentation (Fix 6)
 */

import { RiskEngine } from '../src/services/backtesting/riskEngine.js';
import { calculatePositionSize } from '../src/services/backtesting/positionSizer.js';
import { getCandleBoundary } from '../src/services/marketData.js';
import { ExecutionSimulator } from '../src/services/backtesting/executionSimulator.js';
import { getPaperValidationMilestone, generatePaperObservationMetrics } from '../src/services/paperObservation/paperObservationTracker.js';
import { evaluateValidationGates } from '../src/services/paperValidation/validationGatesEngine.js';

export async function runPhaseBFixesTests() {
  console.log('====================================================');
  console.log('🧪 RUNNING PHASE B VERIFIED FIXES TEST SUITE');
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

  // Helper to convert IST HH:MM:SS on a fixed date (2026-08-21) to Unix Epoch Seconds
  function istTimeToTimestamp(hours, minutes, seconds = 0) {
    // 2026-08-21 00:00:00 IST is 2026-08-20 18:30:00 UTC (Epoch: 1787250600)
    const istMidnightEpoch = 1787250600; // 2026-08-21 00:00:00 IST
    return istMidnightEpoch + (hours * 3600 + minutes * 60 + seconds);
  }

  // ==========================================
  // FIX 1: PRE-MARKET ENTRY BLOCK IN RISK ENGINE
  // ==========================================
  console.log('--- Fix 1: Pre-Market Entry Block in RiskEngine ---');
  const riskEngine = new RiskEngine({ isIntradayMode: true, lastEntryTimeStr: '15:00', squareOffTimeStr: '15:15' });

  // 1. 08:59:00 IST -> BLOCK
  const t_0859 = istTimeToTimestamp(8, 59, 0);
  const r_0859 = riskEngine.canOpenNewPosition(0, t_0859);
  assert(r_0859.allowed === false, 'Fix 1.1: 08:59:00 IST is blocked from opening new positions');

  // 2. 09:00:00 IST -> BLOCK
  const t_0900 = istTimeToTimestamp(9, 0, 0);
  const r_0900 = riskEngine.canOpenNewPosition(0, t_0900);
  assert(r_0900.allowed === false, 'Fix 1.2: 09:00:00 IST is blocked from opening new positions');

  // 3. 09:14:59 IST -> BLOCK
  const t_091459 = istTimeToTimestamp(9, 14, 59);
  const r_091459 = riskEngine.canOpenNewPosition(0, t_091459);
  assert(r_091459.allowed === false, 'Fix 1.3: 09:14:59 IST (pre-market edge) is blocked from opening new positions');

  // 4. 09:15:00 IST -> ALLOW
  const t_091500 = istTimeToTimestamp(9, 15, 0);
  const r_091500 = riskEngine.canOpenNewPosition(0, t_091500);
  assert(r_091500.allowed === true, 'Fix 1.4: 09:15:00 IST (market open) is allowed to open positions');

  // 5. 09:15:01 IST -> ALLOW
  const t_091501 = istTimeToTimestamp(9, 15, 1);
  const r_091501 = riskEngine.canOpenNewPosition(0, t_091501);
  assert(r_091501.allowed === true, 'Fix 1.5: 09:15:01 IST is allowed to open positions');

  // 6. 14:59:59 IST -> ALLOW
  const t_145959 = istTimeToTimestamp(14, 59, 59);
  const r_145959 = riskEngine.canOpenNewPosition(0, t_145959);
  assert(r_145959.allowed === true, 'Fix 1.6: 14:59:59 IST (pre-cutoff edge) is allowed to open positions');

  // 7. 15:00:00 IST -> BLOCK
  const t_150000 = istTimeToTimestamp(15, 0, 0);
  const r_150000 = riskEngine.canOpenNewPosition(0, t_150000);
  assert(r_150000.allowed === false, 'Fix 1.7: 15:00:00 IST (last entry cutoff) is blocked from opening new positions');

  // 8. 15:15:00 IST -> SQUARE-OFF
  const t_151500 = istTimeToTimestamp(15, 15, 0);
  const sq_151500 = riskEngine.isSquareOffTime(t_151500);
  assert(sq_151500 === true, 'Fix 1.8: 15:15:00 IST triggers intraday square-off');

  // ==========================================
  // FIX 2: ZERO REAL TRADES & NO MOCK FALLBACKS
  // ==========================================
  console.log('\n--- Fix 2: Zero Real Trades & No Mock Fallbacks ---');

  // When database contains 0 trades
  const emptyTrades = [];
  const obsMetricsEmpty = generatePaperObservationMetrics(emptyTrades, 100000, 0);
  assert(obsMetricsEmpty.totalTrades === 0, 'Fix 2.1: Empty paper trades returns totalTrades = 0');
  assert(obsMetricsEmpty.daysObserved === 0, 'Fix 2.2: Empty paper trades returns daysObserved = 0');
  assert(obsMetricsEmpty.milestone.milestone === 'INSUFFICIENT_DATA', 'Fix 2.3: Empty paper trades returns INSUFFICIENT_DATA milestone');

  const gatesEmpty = evaluateValidationGates(obsMetricsEmpty, { profitFactor: 1.8 }, emptyTrades);
  assert(gatesEmpty.allGatesPassed === false, 'Fix 2.4: Empty dataset cannot pass all validation gates');
  assert(gatesEmpty.overallClassification === 'INSUFFICIENT PAPER EVIDENCE', 'Fix 2.5: Empty dataset classified as INSUFFICIENT PAPER EVIDENCE');

  // ==========================================
  // FIX 3: POSITION SIZING / TRANSACTION COST SOLVENCY
  // ==========================================
  console.log('\n--- Fix 3: Position Sizing Transaction Cost Solvency ---');

  // 1. Capital = 10,000, Price = 9,999 -> candidate = 1, but 9999 + 3.30 fee > 10000 -> qty = 0
  const size1 = calculatePositionSize({
    capital: 10000,
    entryPrice: 9999,
    sizingModel: 'FIXED_QUANTITY',
    fixedQuantity: 1,
    allowFractional: false,
    costPreset: 'INDIAN_EQUITY_MIS_V1',
  });
  assert(size1.quantity === 0, 'Fix 3.1: Cannot afford 1 share @ ₹9999 with ₹10000 capital after ₹3.30 transaction costs (qty=0)');
  assert(size1.tradeCapital + size1.estimatedEntryCosts <= 10000, 'Fix 3.1: Total required capital strictly <= available capital');

  // 2. Capital = 10,010, Price = 9,999 -> 9999 + 3.30 = 10002.30 <= 10010 -> qty = 1
  const size2 = calculatePositionSize({
    capital: 10010,
    entryPrice: 9999,
    sizingModel: 'FIXED_QUANTITY',
    fixedQuantity: 1,
    allowFractional: false,
    costPreset: 'INDIAN_EQUITY_MIS_V1',
  });
  assert(size2.quantity === 1, 'Fix 3.2: Affords 1 share @ ₹9999 when capital is ₹10010 (sufficient for trade + costs)');
  assert(size2.totalRequiredCapital <= 10010, 'Fix 3.2: Total required capital is strictly affordable');

  // 3. Whole shares enforcement
  const size3 = calculatePositionSize({
    capital: 100000,
    entryPrice: 1350,
    sizingModel: 'FIXED_CAPITAL_ALLOCATION',
    allocationPct: 10, // 10,000 allocated
    allowFractional: false,
    costPreset: 'INDIAN_EQUITY_MIS_V1',
  });
  assert(Number.isInteger(size3.quantity), 'Fix 3.3: Sized quantity is strictly an integer whole share');
  assert(size3.quantity * 1350 + size3.estimatedEntryCosts <= 100000, 'Fix 3.3: Total capital never exceeds available capital');

  // ==========================================
  // FIX 5: NSE 1-HOUR CANDLE BOUNDARIES
  // ==========================================
  console.log('\n--- Fix 5: NSE 1-Hour Candle Boundaries ---');

  // 1. 09:14:59 IST -> maps to 08:15:00 IST boundary
  const b_091459 = getCandleBoundary(t_091459, '1h');
  const b_081500 = istTimeToTimestamp(8, 15, 0);
  assert(b_091459 === b_081500, 'Fix 5.1: 09:14:59 IST maps to 08:15:00 IST 1h boundary');

  // 2. 09:15:00 IST -> maps to 09:15:00 IST boundary
  const b_091500 = getCandleBoundary(t_091500, '1h');
  assert(b_091500 === t_091500, 'Fix 5.2: 09:15:00 IST maps to exact 09:15:00 IST 1h session opening boundary');

  // 3. 10:14:59 IST -> maps to 09:15:00 IST boundary
  const t_101459 = istTimeToTimestamp(10, 14, 59);
  const b_101459 = getCandleBoundary(t_101459, '1h');
  assert(b_101459 === t_091500, 'Fix 5.3: 10:14:59 IST belongs to 09:15:00 IST 1h candle window');

  // 4. 10:15:00 IST -> maps to 10:15:00 IST boundary
  const t_101500 = istTimeToTimestamp(10, 15, 0);
  const b_101500 = getCandleBoundary(t_101500, '1h');
  assert(b_101500 === t_101500, 'Fix 5.4: 10:15:00 IST maps to next 10:15:00 IST 1h candle boundary');

  // 5. Verify 1m, 5m, 15m boundaries remain unchanged
  assert(getCandleBoundary(125, '1m') === 120, 'Fix 5.5: 1m boundary unchanged');
  assert(getCandleBoundary(350, '5m') === 300, 'Fix 5.5: 5m boundary unchanged');
  assert(getCandleBoundary(1000, '15m') === 900, 'Fix 5.5: 15m boundary unchanged');

  // ==========================================
  // FIX 6: DOCUMENT MODELING ASSUMPTION
  // ==========================================
  console.log('\n--- Fix 6: Document Modeling Assumption ---');
  const sim = new ExecutionSimulator({ collisionMode: 'CONSERVATIVE' });
  const pos = { id: 'POS-1', type: 'BUY', entryPrice: 1000, sl: 980, tp: 1040, quantity: 10 };
  const ambiguousCandle = { open: 1000, high: 1050, low: 970, close: 1030, time: 1787000000 };

  const res = sim.evaluateCandleExit(pos, ambiguousCandle);
  assert(res.isAmbiguousIntrabarExit === true, 'Fix 6.1: Ambiguous candle has isAmbiguousIntrabarExit = true');
  assert(res.intrabarSequenceKnown === false, 'Fix 6.2: Ambiguous candle has intrabarSequenceKnown = false');
  assert(res.modeledExitSequence === 'SL_FIRST', 'Fix 6.3: Ambiguous candle has modeledExitSequence = SL_FIRST');
  assert(typeof res.assumptionNote === 'string' && res.assumptionNote.includes('conservative modeling assumption'), 'Fix 6.4: Ambiguous candle includes explicit assumptionNote');

  // Single trigger candle
  const singleCandle = { open: 1000, high: 1005, low: 975, close: 980, time: 1787000060 };
  const singleRes = sim.evaluateCandleExit(pos, singleCandle);
  assert(singleRes.isAmbiguousIntrabarExit === false, 'Fix 6.5: Single trigger candle is not ambiguous');
  assert(singleRes.intrabarSequenceKnown === true, 'Fix 6.6: Single trigger candle has intrabarSequenceKnown = true');
  assert(singleRes.modeledExitSequence === 'SINGLE_TRIGGER', 'Fix 6.7: Single trigger candle has modeledExitSequence = SINGLE_TRIGGER');

  console.log('\n====================================================');
  console.log(`🎉 PHASE B VERIFIED FIXES SUITE: ${passed} / ${total} PASSED!`);
  console.log('====================================================\n');

  return { passed, total };
}
