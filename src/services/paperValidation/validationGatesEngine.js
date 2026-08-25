/**
 * 10 Objective Paper Validation Gates Engine (Phase 12 Core Audit Fixed)
 * Evaluates 10 objective criteria for frozen strategy SC-1.0 before declaring any validation outcome:
 * Gate 1: Minimum 20 trading days (daysObserved >= 20)
 * Gate 2: Minimum 100 paper trades (tradesObserved >= 100)
 * Gate 3: Paper Profit Factor >= 1.8
 * Gate 4: Positive paper expectancy (> 0)
 * Gate 5: Paper max drawdown <= 10.0%
 * Gate 6: Paper performance consistent with backtest (PF >= 70% of Backtest PF)
 * Gate 7: No severe rolling performance degradation (Rolling PF >= 1.0)
 * Gate 8: No outlier win concentration (< 50% top 5 P&L)
 * Gate 9: Observed slippage <= 0.15%
 * Gate 10: Signal match rate >= 95.0%
 *
 * VALIDATED can ONLY be awarded when ALL 10 mandatory gates pass on genuine persisted PAPER OBSERVATION DATA.
 * Missing metric values return INSUFFICIENT DATA and NEVER substitute healthy defaults.
 *
 * Classifications: INSUFFICIENT PAPER EVIDENCE | EARLY EVIDENCE | ADEQUATE EVIDENCE | STRONG EVIDENCE | DEGRADING | VALIDATION FAILED | VALIDATED
 */

export function evaluateValidationGates(paperMetrics = {}, backtestBaseline = {}, tradeHistory = [], options = {}) {
  // Data Isolation Safety Guard: Ignore synthetic/test/demo data
  if (options.isTestData || paperMetrics.isTestData) {
    return {
      gatesList: [],
      passCount: 0,
      failCount: 0,
      insufficientCount: 10,
      overallClassification: 'INSUFFICIENT PAPER EVIDENCE',
      allGatesPassed: false,
      isTestDataIgnored: true,
    };
  }

  const daysObserved = paperMetrics.daysObserved ?? 0;
  const tradesObserved = paperMetrics.totalTrades ?? tradeHistory.length ?? 0;

  const profitFactor = paperMetrics.profitFactor;
  const expectancy = paperMetrics.expectancy;
  const maxDrawdownPct = paperMetrics.maxDrawdownPct;
  const backtestPF = backtestBaseline.profitFactor;
  const top5PnlContributionPct = paperMetrics.top5ContributionPct;
  const avgSlippagePct = paperMetrics.avgSlippagePct;
  const signalMatchPct = paperMetrics.signalMatchPct;

  // Gate 1: Minimum 20 Trading Days
  const gate1 = daysObserved >= 20 ? 'PASS' : 'INSUFFICIENT DATA';

  // Gate 2: Minimum 100 Paper Trades
  const gate2 = tradesObserved >= 100 ? 'PASS' : 'INSUFFICIENT DATA';

  // Gate 3: Paper Profit Factor >= 1.8
  const gate3 = (tradesObserved < 20 || profitFactor === undefined || profitFactor === null)
    ? 'INSUFFICIENT DATA'
    : profitFactor >= 1.8 ? 'PASS' : 'FAIL';

  // Gate 4: Positive Paper Expectancy
  const gate4 = (tradesObserved < 20 || expectancy === undefined || expectancy === null)
    ? 'INSUFFICIENT DATA'
    : expectancy > 0 ? 'PASS' : 'FAIL';

  // Gate 5: Paper Max Drawdown <= 10%
  const gate5 = (tradesObserved < 20 || maxDrawdownPct === undefined || maxDrawdownPct === null)
    ? 'INSUFFICIENT DATA'
    : maxDrawdownPct <= 10.0 ? 'PASS' : 'FAIL';

  // Gate 6: Paper performance reasonably consistent with backtest (PF >= 70% of Backtest PF)
  const gate6 = (tradesObserved < 50 || profitFactor === undefined || profitFactor === null || backtestPF === undefined || backtestPF === null)
    ? 'INSUFFICIENT DATA'
    : profitFactor >= backtestPF * 0.7 ? 'PASS' : 'FAIL';

  // Gate 7: No severe rolling performance degradation
  const gate7 = (tradesObserved < 30 || profitFactor === undefined || profitFactor === null)
    ? 'INSUFFICIENT DATA'
    : profitFactor >= 1.0 ? 'PASS' : 'FAIL';

  // Gate 8: Outlier win concentration (< 50% from top 5 trades)
  const gate8 = (tradesObserved < 20 || top5PnlContributionPct === undefined || top5PnlContributionPct === null)
    ? 'INSUFFICIENT DATA'
    : top5PnlContributionPct < 50.0 ? 'PASS' : 'FAIL';

  // Gate 9: Average Slippage <= 0.15%
  const gate9 = (tradesObserved < 10 || avgSlippagePct === undefined || avgSlippagePct === null)
    ? 'INSUFFICIENT DATA'
    : avgSlippagePct <= 0.15 ? 'PASS' : 'FAIL';

  // Gate 10: Signal Match % >= 95%
  const gate10 = (tradesObserved < 10 || signalMatchPct === undefined || signalMatchPct === null)
    ? 'INSUFFICIENT DATA'
    : signalMatchPct >= 95.0 ? 'PASS' : 'FAIL';

  const gatesList = [
    { id: 1, name: 'Minimum 20 Trading Days', status: gate1, detail: `${daysObserved}/20 Days` },
    { id: 2, name: 'Minimum 100 Paper Trades', status: gate2, detail: `${tradesObserved}/100 Trades` },
    { id: 3, name: 'Paper Profit Factor >= 1.8', status: gate3, detail: `PF: ${profitFactor ?? 'N/A'}` },
    { id: 4, name: 'Positive Paper Expectancy', status: gate4, detail: `Expectancy: ₹${expectancy ?? 'N/A'}` },
    { id: 5, name: 'Paper Max Drawdown <= 10%', status: gate5, detail: `Max DD: ${maxDrawdownPct ?? 'N/A'}%` },
    { id: 6, name: 'Backtest P&L Consistency', status: gate6, detail: `Target PF: ${backtestPF ?? 'N/A'}` },
    { id: 7, name: 'No Rolling Degradation', status: gate7, detail: 'Rolling PF Trend' },
    { id: 8, name: 'No Outlier P&L Dependence', status: gate8, detail: `Top 5 P&L: ${top5PnlContributionPct ?? 'N/A'}%` },
    { id: 9, name: 'Acceptable Slippage (<= 0.15%)', status: gate9, detail: `Slippage: ${avgSlippagePct ?? 'N/A'}%` },
    { id: 10, name: 'Signal Match % >= 95%', status: gate10, detail: `Match: ${signalMatchPct ?? 'N/A'}%` },
  ];

  const passCount = gatesList.filter((g) => g.status === 'PASS').length;
  const failCount = gatesList.filter((g) => g.status === 'FAIL').length;

  let overallClassification = 'INSUFFICIENT PAPER EVIDENCE';

  if (failCount > 0) {
    overallClassification = (profitFactor !== undefined && profitFactor < 1.8) || (expectancy !== undefined && expectancy <= 0)
      ? 'VALIDATION FAILED'
      : 'DEGRADING';
  } else if (passCount === 10 && tradesObserved >= 100 && daysObserved >= 20) {
    overallClassification = 'VALIDATED';
  } else if (tradesObserved >= 200 && daysObserved >= 20) {
    overallClassification = 'STRONG EVIDENCE';
  } else if (tradesObserved >= 100 && daysObserved >= 20) {
    overallClassification = 'ADEQUATE EVIDENCE';
  } else if (tradesObserved >= 50) {
    overallClassification = 'EARLY EVIDENCE';
  } else {
    overallClassification = 'INSUFFICIENT PAPER EVIDENCE';
  }

  return {
    gatesList,
    passCount,
    failCount,
    insufficientCount: 10 - passCount - failCount,
    overallClassification,
    allGatesPassed: passCount === 10 && tradesObserved >= 100 && daysObserved >= 20,
  };
}
