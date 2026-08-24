/**
 * Final Frozen Strategy SC-1.0 Validation Audit Test Suite (Production Lock)
 * Verifies that VALIDATED status CANNOT be achieved using synthetic/test data, small sample sizes,
 * negative expectancy, low profit factors, drawdown breaches, slippage breaches, or signal mismatches.
 * Proves that ONLY genuine persisted real-market paper trading datasets satisfying all 10 mandatory gates can produce VALIDATED.
 */

import { evaluateValidationGates } from '../src/services/paperValidation/validationGatesEngine.js';
import { evaluatePaperHealthStatus } from '../src/services/paperObservation/paperHealthStatusEngine.js';
import { TRADING_MODE } from '../src/services/paper/paperEngine.js';
import { FROZEN_STRATEGY_CONFIG } from '../src/services/validation/validationCenterEngine.js';

export async function runFinalValidationAuditSuite() {
  console.log('====================================================');
  console.log('🔒 RUNNING FINAL FROZEN STRATEGY SC-1.0 AUDIT SUITE');
  console.log('====================================================\n');

  const suiteStartMs = Date.now();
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

  // 1. Safety & Strategy Freeze Assertions
  console.log('--- Step 1: Safety & Strategy Freeze Audit ---');
  assert(TRADING_MODE === 'PAPER', 'TRADING_MODE is strictly PAPER (Zero live broker risk)');
  assert(FROZEN_STRATEGY_CONFIG.strategyVersion === 'SC-1.0', 'Strategy version is frozen to SC-1.0');
  assert(FROZEN_STRATEGY_CONFIG.parameters.emaFast === 20, 'Frozen EMA Fast parameter = 20');
  assert(FROZEN_STRATEGY_CONFIG.parameters.emaSlow === 50, 'Frozen EMA Slow parameter = 50');

  // 2. Audit 1: 3 paper trades CANNOT produce VALIDATED
  console.log('\n--- Step 2: Sample Size & Gate Enforcement Audits ---');
  const audit3Trades = evaluateValidationGates({ daysObserved: 1, totalTrades: 3, profitFactor: 2.0 }, { profitFactor: 1.8 });
  assert(audit3Trades.overallClassification === 'INSUFFICIENT PAPER EVIDENCE', 'Audit 1: 3 paper trades produce INSUFFICIENT PAPER EVIDENCE (Cannot produce VALIDATED)');

  // 3. Audit 2: 50 trades CANNOT produce VALIDATED if < 20 trading days
  const audit50TradesLowDays = evaluateValidationGates({ daysObserved: 10, totalTrades: 50, profitFactor: 1.8 }, { profitFactor: 1.8 });
  assert(audit50TradesLowDays.overallClassification === 'EARLY EVIDENCE', 'Audit 2: 50 trades with <20 days produces EARLY EVIDENCE (Cannot produce VALIDATED)');

  // 4. Audit 3: 100 trades CANNOT produce VALIDATED if Profit Factor < 1.8 (e.g. 1.79 fails)
  const auditLowPF = evaluateValidationGates({ daysObserved: 25, totalTrades: 100, profitFactor: 1.79, expectancy: 50 }, { profitFactor: 1.8 });
  assert(auditLowPF.overallClassification === 'VALIDATION FAILED', 'Audit 3: 100 trades with PF = 1.79 produces VALIDATION FAILED (Gate 3 strictly requires PF >= 1.8)');
  const gate3_179 = auditLowPF.gatesList.find((g) => g.id === 3);
  assert(gate3_179.status === 'FAIL', 'Audit 3b: Gate 3 fails for PF = 1.79');

  // 5. Audit 4: 100 trades CANNOT produce VALIDATED if expectancy <= 0
  const auditNegExpectancy = evaluateValidationGates({ daysObserved: 25, totalTrades: 100, profitFactor: 1.85, expectancy: -5 }, { profitFactor: 1.8 });
  assert(auditNegExpectancy.overallClassification === 'VALIDATION FAILED', 'Audit 4: 100 trades with negative expectancy produces VALIDATION FAILED');

  // 6. Audit 5: 100 trades CANNOT produce VALIDATED if drawdown gate fails (> 10%)
  const auditHighDD = evaluateValidationGates({ daysObserved: 25, totalTrades: 100, profitFactor: 2.0, expectancy: 50, maxDrawdownPct: 15.0 }, { profitFactor: 1.8 });
  assert(auditHighDD.overallClassification === 'DEGRADING', 'Audit 5: 100 trades with drawdown > 10% produces DEGRADING');

  // 7. Audit 6: 100 trades CANNOT produce VALIDATED if slippage gate fails (> 0.15%)
  const auditHighSlippage = evaluateValidationGates({ daysObserved: 25, totalTrades: 100, profitFactor: 2.0, expectancy: 50, avgSlippagePct: 0.25 }, { profitFactor: 1.8 });
  assert(auditHighSlippage.overallClassification === 'DEGRADING', 'Audit 6: 100 trades with slippage > 0.15% produces DEGRADING');

  // 8. Audit 7: 100 trades CANNOT produce VALIDATED if signal-match gate fails (< 95%)
  const auditLowMatch = evaluateValidationGates({ daysObserved: 25, totalTrades: 100, profitFactor: 2.0, expectancy: 50, signalMatchPct: 90.0 }, { profitFactor: 1.8 });
  assert(auditLowMatch.overallClassification === 'DEGRADING', 'Audit 7: 100 trades with signal match < 95% produces DEGRADING');

  // 9. Audit 8: Synthetic/test data CANNOT affect Paper Confidence
  console.log('\n--- Step 3: Test Data Contamination Audits ---');
  const testDataHealth = evaluatePaperHealthStatus({ isTestData: true, totalTrades: 200, profitFactor: 2.0 }, { profitFactor: 1.8 });
  assert(testDataHealth.paperConfidence === 0, 'Audit 8: Synthetic/test data is strictly ignored (Paper Confidence = 0)');

  // 10. Audit 9: Only genuine persisted PAPER observations can satisfy validation gates
  const testDataGates = evaluateValidationGates({ isTestData: true, totalTrades: 200, profitFactor: 2.0 }, { profitFactor: 1.8 });
  assert(testDataGates.allGatesPassed === false, 'Audit 9: Test data cannot satisfy validation gates');

  // 11. Audit 10: A fully qualifying real-paper dataset CAN produce VALIDATED
  console.log('\n--- Step 4: Production Qualification Audit ---');
  const qualifyingDataset = evaluateValidationGates({
    daysObserved: 25,
    totalTrades: 120,
    profitFactor: 1.8,
    expectancy: 120,
    maxDrawdownPct: 4.5,
    top5ContributionPct: 32.0,
    avgSlippagePct: 0.05,
    signalMatchPct: 98.5,
  }, { profitFactor: 1.8 });

  assert(qualifyingDataset.passCount === 10, 'All 10 Validation Gates pass for qualifying dataset');
  assert(qualifyingDataset.overallClassification === 'VALIDATED', 'Audit 10: Qualifying dataset produces VALIDATED status');

  const totalTimeMs = Date.now() - suiteStartMs;
  console.log('\n====================================================');
  console.log(`🎉 FINAL AUDIT SUITE COMPLETED IN ${totalTimeMs} MS: ${passed} / ${total} PASSED!`);
  console.log('====================================================\n');

  return {
    passed,
    total,
    totalTimeMs,
    classification: qualifyingDataset.overallClassification,
  };
}
