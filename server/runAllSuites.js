/**
 * Master Test Suite Runner
 * Runs all validation, audit, unit, stress, paper, and security suites across the entire repository.
 */

import { runAllBacktesterUnitTests } from '../src/services/backtesting/backtester.test.js';
import { runAllPhase2ApiTests } from './backtestApi.test.js';
import { runAllPhase3ValidationTests } from './phase3Validation.test.js';
import { runAllPhase4ValidationTests } from './phase4Validation.test.js';
import { runAllPhase5ValidationTests } from './phase5Validation.test.js';
import { runAllPhase6ValidationTests } from './phase6Validation.test.js';
import { runAllPhase7ValidationTests } from './phase7Validation.test.js';
import { runAllPhase8ValidationTests } from './phase8Validation.test.js';
import { runAllPhase9ValidationTests } from './phase9Validation.test.js';
import { runAllPhase10ValidationTests } from './phase10Validation.test.js';
import { runAllPhase11ValidationTests } from './phase11Validation.test.js';
import { runAllPhase12ValidationTests } from './phase12Validation.test.js';
import { runPhaseBDataExecutionTests } from './phaseBDataExecution.test.js';
import { runPhaseBFixesTests } from './phaseBFixes.test.js';
import { runPhaseCCoreCorrectnessTests } from './phaseCCoreCorrectness.test.js';
import { runPhaseDValidationTests } from './phaseDValidation.test.js';
import { runPhaseEStressTests } from './phaseEStressTest.test.js';
import { runPhaseFRealPaperValidationTests } from './phaseFRealPaperValidation.test.js';
import { runCoreSystemAuditTests } from './coreSystemAudit.test.js';
import { runFinalValidationAuditSuite } from './finalValidationAudit.test.js';
import { runRemediationFixesTests } from './remediationFixes.test.js';
import { runFinalRemediationTests } from './finalRemediationAudit.test.js';
import { runAuthAndUserIsolationTests } from './authAndUserIsolation.test.js';
import { runSpecific14RegressionTests } from './specificRegression14.test.js';

async function main() {
  console.log('====================================================');
  console.log('🚀 RUNNING ALL REPOSITORY TEST SUITES');
  console.log('====================================================\n');

  const suites = [
    { name: 'Unit Backtester Tests', fn: runAllBacktesterUnitTests },
    { name: 'Phase 2 API Tests', fn: runAllPhase2ApiTests },
    { name: 'Phase 3 Validation Tests', fn: runAllPhase3ValidationTests },
    { name: 'Phase 4 Multi-Symbol Tests', fn: runAllPhase4ValidationTests },
    { name: 'Phase 5 Research Lab Tests', fn: runAllPhase5ValidationTests },
    { name: 'Phase 6 Paper Engine Tests', fn: runAllPhase6ValidationTests },
    { name: 'Phase 7 Paper Analytics Tests', fn: runAllPhase7ValidationTests },
    { name: 'Phase 8 Strategy Experiment Tests', fn: runAllPhase8ValidationTests },
    { name: 'Phase 9 Portfolio Lab Tests', fn: runAllPhase9ValidationTests },
    { name: 'Phase 10 Validation Center Tests', fn: runAllPhase10ValidationTests },
    { name: 'Phase 11 Paper Observation Tests', fn: runAllPhase11ValidationTests },
    { name: 'Phase 12 Long-Term Paper Tests', fn: runAllPhase12ValidationTests },
    { name: 'Phase B Data & Execution Tests', fn: runPhaseBDataExecutionTests },
    { name: 'Phase B Fixes Tests', fn: runPhaseBFixesTests },
    { name: 'Phase C Core Correctness Tests', fn: runPhaseCCoreCorrectnessTests },
    { name: 'Phase D Audit Tests', fn: runPhaseDValidationTests },
    { name: 'Phase E Stress Tests', fn: runPhaseEStressTests },
    { name: 'Phase F Paper Validation Tests', fn: runPhaseFRealPaperValidationTests },
    { name: 'Core System Audit Tests', fn: runCoreSystemAuditTests },
    { name: 'Final Validation Audit Tests', fn: runFinalValidationAuditSuite },
    { name: 'Remediation Fixes Tests', fn: runRemediationFixesTests },
    { name: 'Final Remediation Audit Tests', fn: runFinalRemediationTests },
    { name: 'Auth & Data Isolation Tests', fn: runAuthAndUserIsolationTests },
    { name: '14-Point Regression Tests', fn: runSpecific14RegressionTests },
  ];

  let totalPassed = 0;
  let totalTests = 0;
  const summaryReport = [];

  for (const suite of suites) {
    try {
      const res = await suite.fn();
      const p = res?.passed ?? 0;
      const t = res?.total ?? 0;
      totalPassed += p;
      totalTests += t;
      summaryReport.push({ name: suite.name, passed: p, total: t, status: p === t && t > 0 ? 'PASS' : 'FAIL' });
    } catch (err) {
      console.error(`Suite Error in ${suite.name}:`, err);
      summaryReport.push({ name: suite.name, passed: 0, total: 0, status: 'ERROR', error: err.message });
    }
  }

  console.log('\n====================================================');
  console.log('📊 MASTER TEST EXECUTION SUMMARY REPORT');
  console.log('====================================================');
  summaryReport.forEach((s) => {
    console.log(`[${s.status}] ${s.name.padEnd(36)}: ${s.passed} / ${s.total}`);
  });
  console.log('----------------------------------------------------');
  console.log(`TOTAL PASSED: ${totalPassed} / ${totalTests} TESTS (${totalPassed === totalTests && totalTests > 0 ? '100% PASS RATE' : 'FAILURES DETECTED'})`);
  console.log('====================================================\n');

  if (totalPassed !== totalTests || totalTests === 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
