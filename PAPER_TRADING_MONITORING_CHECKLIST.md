# 📋 Paper-Trading Forward Data Collection & Monitoring Checklist

**Project**: `algo-trading-simulator`  
**Strategy**: `Smart Multi-Confluence (SC-1.0)` — **FROZEN**  
**Engine**: `BT-2.0` / `NEXT_CANDLE_OPEN`  
**Cost Model**: `INDIAN_EQUITY_MIS_V1`  
**Trading Mode**: `PAPER ONLY` (Strictly Enforced, Zero Broker APIs)  
**Current Baseline**: 7 Genuine Completed Trades | 5 Genuine Trading Days  
**Validation Status**: `INSUFFICIENT_DATA` (`INSUFFICIENT PAPER EVIDENCE`)

---

## 1. Candle Ingestion & Data Quality
* [ ] **Duplicate Prevention**: Verify `processedCandlesSet` rejects repeated polling of identical `symbol:timeframe:timestamp` keys.
* [ ] **Discontinuity / Gaps**: Inspect incoming raw candles for missing intervals within market hours ($>5\text{m}$ intra-session gaps).
* [ ] **Chronological Ordering**: Confirm candle timestamps are strictly monotonically ascending ($time_{i} > time_{i-1}$).
* [ ] **IST Market Boundaries**: Verify candle timestamps align with Indian Standard Time (UTC + 5:30):
  - Pre-market block: No entries allowed before `09:15:00 IST`.
  - Intraday cutoff: No new entries allowed at or after `15:00:00 IST`.
  - Intraday square-off: Positions forced closed at `15:15:00 IST`.
* [ ] **Calendar Exclusions**: Verify no candles or orders process on Saturdays, Sundays, or NSE trading holidays.

---

## 2. Strategy & Signal Generation (SC-1.0 Frozen)
* [ ] **Parameter Immutability**: Confirm parameters remain strictly unaltered:
  - EMA Fast = `20` | EMA Slow = `50`
  - RSI Period = `14` (Range 30–70)
  - MACD = `12 / 26 / 9`
  - Stop Loss = `0.8%` | Take Profit = `2.0%`
* [ ] **Confluence Evaluation**:
  - `BUY`: EMA20 > EMA50, RSI Bullish, MACD Histogram > 0, Score $\ge 70$.
  - `SELL`: EMA20 < EMA50, RSI Bearish, MACD Histogram < 0, Score $\ge 70$.
  - `NEUTRAL`: Score = 0; no pending order generated.
* [ ] **Signal Idempotency**: Confirm a single candle event never creates duplicate pending orders.

---

## 3. Order Execution & Timing
* [ ] **Look-Ahead Prevention**: Signal evaluated strictly on **Candle $i$ Close** using historical slice $[0 \dots i]$.
* [ ] **Next-Candle-Open Fill**: Order filled strictly on **Candle $i+1$ Open** with configured slippage (0.05%).
* [ ] **SL/TP Trigger Integrity**:
  - BUY SL: Triggered when $low \le stopLoss$.
  - BUY TP: Triggered when $high \ge takeProfit$.
  - SELL SL: Triggered when $high \ge stopLoss$.
  - SELL TP: Triggered when $low \le takeProfit$.
* [ ] **Intrabar Ambiguity Flagging**: When both SL and TP are touched inside the same OHLC bar:
  - `isAmbiguousIntrabarExit = true`
  - `intrabarSequenceKnown = false`
  - `modeledExitSequence = 'SL_FIRST'` (Conservative modeling assumption).

---

## 4. Position Sizing & Solvency
* [ ] **Whole-Share Quantity**: Sized position quantity must strictly be an integer $\ge 0$.
* [ ] **Solvency Invariant**: Verify that required capital never breaches available capital:
  $$\text{Quantity} \times \text{EntryPrice} + \text{EstimatedEntryCosts} \le \text{AvailableCapital}$$
* [ ] **Capacity Limit**: Active positions must never exceed `maxOpenPositions` (Default: 1–5).
* [ ] **Capital Reservation**: Available capital is decremented immediately upon position open and restored upon close.

---

## 5. Mark-to-Market Accounting Reconciliation
* [ ] **Continuous Balance Equation**: Verify at every processing cycle:
  $$\text{Total Equity} = \text{Available Capital} + \text{Reserved Capital} + \text{Unrealized P\&L}$$
* [ ] **Trade Realization Equation**: Verify upon position closure:
  $$\text{Net P\&L} = \text{Gross P\&L} - \text{Entry Transaction Costs} - \text{Exit Transaction Costs}$$
* [ ] **Regulatory Fee Integrity**: Verify charges adhere to `INDIAN_EQUITY_MIS_V1` (Brokerage $\le ₹20$, STT on sell 0.025%, GST 18%, Stamp Duty 0.003%).
* [ ] **No Double Charges**: Fees and P&L must be debited/credited exactly once in the Ledger.

---

## 6. Database Persistence & Session Isolation
* [ ] **Trade Uniqueness**: Every completed trade in `TradeHistory` must have a unique `tradeId`.
* [ ] **Ledger Parity**: Every balance change must have a corresponding entry in `Ledger`.
* [ ] **User Scoping**: All database reads/writes must scope to `accountId` / `getAuthenticatedUserId(req)`.
* [ ] **Process Restart & Recovery**: Verify that restarting the Node.js server restores open positions and account balances without duplicate trade execution or replaying already-processed candles.

---

## 7. Validation Data Integrity & Milestone Tracking
* [ ] **Zero Synthetic Trades**: Only genuine persisted paper trades from real market data may be counted.
* [ ] **Unique Trading Days**: `daysObserved` must be calculated from unique calendar dates (`Set(exitTime.split('T')[0])`).
* [ ] **Target Baseline for Paper Validation**:
  - Target Trades: **$\ge 100$ Genuine Completed Trades** (Current: 7 / 100)
  - Target Days: **$\ge 20$ Unique Trading Days** (Current: 5 / 20)
  - Validation Gates: **All 10 Validation Gates Passed**
* [ ] **Status Integrity**: Until all three conditions are satisfied, status must remain **`INSUFFICIENT_DATA`**.

---

## 8. Critical Failure Conditions (Immediate Halt & Investigation)
Stop forward paper trading and investigate immediately if any of the following occur:
1. **Live Broker Order Placement**: Any attempt to transmit orders to a real broker API or live exchange endpoint.
2. **Negative Capital**: `availableCapital < 0` at any point during execution.
3. **Double Execution**: A single trade or position executed or recorded more than once.
4. **Look-Ahead Leakage**: A signal generated using future candle data or executed on the signal candle's open/close.
5. **Ledger Discrepancy**: Total equity deviating from $\text{Available} + \text{Reserved} + \text{Unrealized P\&L}$.
6. **Corrupt Candle Execution**: Any trade generated from candles with $high < low$, negative prices, or `NaN`/`Infinity`.

---

## 9. End-of-Day (EOD) Verification Checklist
Run this verification at 15:30 IST after market close each trading day:
1. Confirm all intraday positions are fully squared off (`openPositions.size === 0`).
2. Run database integrity check:
   ```bash
   node --input-type=module -e "
   import { runPhaseFRealPaperValidationTests } from './server/phaseFRealPaperValidation.test.js';
   await runPhaseFRealPaperValidationTests();
   "
   ```
3. Record current EOD metrics:
   - Total genuine trades accumulated
   - Unique trading days accumulated
   - Net realized P&L and total regulatory charges
   - Current validation milestone status (`INSUFFICIENT_DATA`)

---

## 10. Final Validation Gate Condition
> [!IMPORTANT]
> **`PAPER_VALIDATION_COMPLETE` MUST NOT BE DECLARED** until:
> 1. $\ge 100$ genuine completed paper trades are accumulated and persisted in MongoDB.
> 2. $\ge 20$ unique trading days of continuous forward observation are completed.
> 3. All required validation gates (Profit Factor $\ge 1.8$, Max Drawdown $\le 10\%$, Expectancy $> 0$, etc.) pass on genuine paper data.
>
> *No strategy optimization, parameter tuning, or artificial trade acceleration is permitted during data accumulation.*
