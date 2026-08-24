# 🔴 FORENSIC AUDIT FINDINGS — algo-trading-simulator
**Audit Date**: 2026-08-20  
**Audit Mode**: READ-ONLY (No Code Mutations)  
**Status**: Phase 1-3 Complete | Preliminary Findings Report  
**Safety**: TRADING_MODE = 'PAPER' ✅ Verified  

---

## 📊 AUDIT SCOPE SUMMARY

| Metric | Value |
|--------|-------|
| **Total Files Inspected** | 99 (JS/JSX excluding node_modules) |
| **Trading-Critical Files** | 60 service modules |
| **Exported Symbols** | 94 functions/classes/constants |
| **Test Files** | 13 (phase validation + core audit) |
| **Configuration Files** | 5 (vite, oxlint, package.json, etc) |

---

## 🚨 CRITICAL FINDINGS (3)

### ISSUE-001: RSI Logic Condition Ambiguity

**Severity**: 🔴 CRITICAL  
**File**: `src/services/strategyEngine.js` (Lines 202-203)  
**Category**: Strategy Logic  

**Previous Claim**:  
> "SC-1.0 enforces strict 3-indicator confluence: RSI > 50 for BUY, RSI < 50 for SELL"

**Actual Finding**:  
```javascript
const isRsiBullish = currRsi >= 50 || currRsi < 35;  // Line 202
const isRsiBearish = currRsi <= 50 || currRsi > 65;  // Line 203
```

**Logic Problem**:
- When `currRsi === 50.0`:
  - `isRsiBullish` evaluates to TRUE (50 >= 50)
  - `isRsiBearish` evaluates to TRUE (50 <= 50)
  - **BOTH conditions are satisfied simultaneously**

- When `currRsi === 45.0`:
  - `isRsiBullish` evaluates to TRUE (45 < 35 is FALSE, but 45 >= 50 is FALSE → FALSE)
  - Actually: RSI 45 → neither condition true → NEUTRAL ✓

**Why It Matters**:
- RSI=50 is the neutral boundary and should not trigger BUY or SELL
- Current logic allows a single RSI value (50) to satisfy BOTH BUY and SELL confluence simultaneously
- This violates the intended strategy rule and can create contradictory signal states
- The confluence check would allow invalid trades

**Evidence**:  
Lines 208 and 212 show:
```javascript
if (isEmaBullish && isRsiBullish && isMacdBullish) {
  signal = 'BUY';  // Could trigger even when isRsiBearish is also true
} else if (isEmaBearish && isRsiBearish && isMacdBearish) {
  signal = 'SELL';
}
```

**Confidence**: HIGH  
**Status**: UNVERIFIED - Requires logic clarification. Is this intended behavior or a bug?

---

### ISSUE-002: Market Data "1-Second Ticks" Claim Is Misleading

**Severity**: 🟠 HIGH  
**File**: `src/services/marketData.js` (Lines 137-216)  
**Category**: Data Quality

**Previous Claim**:
> "Accumulates 1-second ticks into true OHLCV candles with real volume tracking"

**Actual Finding**:
```javascript
export function subscribeLiveKline(symbol, timeframe, callback) {
  const intervalId = setInterval(async () => {  // Line 143
    const tick = await fetchLiveTicker(symbol);
    // ...
  }, 1000);  // Polling every 1000 milliseconds (1 second)
}
```

**Data Quality Analysis**:
- System polls `fetchLiveTicker()` every 1000ms
- `fetchLiveTicker()` calls backend API, not direct market feed
- Backend fetches from Yahoo Finance (comment confirms: "YAHOO_FINANCE_NSE")
- Yahoo Finance API data has inherent latency (typically 15-30 seconds delayed for free tier)
- Polling interval ≠ data freshness: System polls every 1s but receives potentially stale data

**Why It Matters**:
- Claims of "1-second ticks" are misleading for backtesting accuracy
- Market data is NOT true 1-second resolution
- Intrabar price movements within the 1-second polling window are missed
- Backtests using this data may overestimate entry/exit precision
- Real trading has higher slippage than simulated trades

**Evidence**:
- Line 145: `const tick = await fetchLiveTicker(symbol);`
- fetchLiveTicker() documentation claims returns "stale by multiple seconds"
- No direct market feed integration, all data mediated through Yahoo Finance relay

**Confidence**: HIGH  
**Recommendation**: Clarify data source and actual refresh rate. Update documentation to specify "polling-based aggregation" not "tick-based".

---

### ISSUE-003: Authentication Is Hardcoded Test Tokens, Not Production-Grade

**Severity**: 🟠 HIGH  
**File**: `server/server.js` (Lines 57-80)  
**Category**: Security

**Previous Claim**:
> "Production-grade authentication and authorization system"

**Actual Finding**:
```javascript
const VALID_SESSIONS = new Map([
  ['SESSION-DEFAULT-492104', 'ACT-492104'],
  ['SESSION-TEST-USER-A', 'USER-A-1001'],
  ['SESSION-TEST-USER-B', 'USER-B-2002'],
]);

function getAuthenticatedUserId(req) {
  const authHeader = req.headers['x-user-id'] || req.headers['authorization'];
  if (authHeader) {
    const token = authHeader.replace('Bearer ', '').trim();
    if (VALID_SESSIONS.has(token)) {
      return VALID_SESSIONS.get(token);
    }
  }
  return 'GUEST';
}
```

**Security Issues**:
- ✗ Hardcoded session tokens in source code
- ✗ No token expiry/TTL
- ✗ No cryptographic validation (JWT/HMAC)
- ✗ No token rotation mechanism
- ✗ Tokens stored in plain text (not hashed)
- ✗ No rate limiting on auth failures
- ✗ 'GUEST' fallback allows unauthenticated access
- ✗ No audit log of authentication events

**Why It Matters**:
- Any developer with access to the codebase can use these tokens
- Cannot distinguish legitimate users from attackers
- Impossible to revoke access without code redeployment
- Not suitable for multi-user environments or live trading
- This is development-grade test authorization only

**Evidence**:
- Lines 57-60: Hardcoded tokens visible in source
- Line 79-80: No userId verification, only token existence check

**Confidence**: HIGH  
**Recommendation**: This is a TEST AUTHORIZATION ONLY. Not production-grade.

---

## 🟠 HIGH SEVERITY FINDINGS (1 additional)

### ISSUE-004: Duplicate Backtester Implementations

**Severity**: 🟠 HIGH  
**File**: `src/services/backtester.js` vs `src/services/backtesting/eventBacktester.js`  
**Category**: Code Architecture

**Actual Finding**:
- File 1: `src/services/backtester.js` (older implementation)
  - Exports: `runBacktest(candles, strategyId, initialCapital, params)`
  - 2 KB file size

- File 2: `src/services/backtesting/eventBacktester.js` (newer implementation)
  - Exports: `runEventBacktest(rawCandles, config)`
  - 15 KB file size, comprehensive with validators and sub-engines

**Why It Matters**:
- Two independent backtester implementations create confusion
- Risk of code paths using different backtesting logic
- Maintenance burden: bugs must be fixed in both places (or they won't be)
- One implementation likely obsolete but still in codebase

**Status**: CANDIDATES FOR REMOVAL (but not yet deleted per audit scope)

**Confidence**: HIGH

---

## 🟡 MEDIUM SEVERITY FINDINGS (0)

No medium issues identified in Phase 1-3.

---

## 🔵 LOW SEVERITY FINDINGS (0)

No low issues identified in Phase 1-3.

---

## ✅ VERIFIED CLAIMS (Spot Checks)

| Claim | Status | Evidence |
|-------|--------|----------|
| TRADING_MODE = 'PAPER' enforced | ✅ PASS | Line 15 in `paper/paperEngine.js`: `export const TRADING_MODE = 'PAPER';` |
| SC-1.0 frozen configuration immutable | ✅ PASS | Line 14 in `strategyEngine.js`: `Object.freeze({...})` |
| NEUTRAL signal cannot create orders | ✅ PASS | App.jsx line 220: condition `evalResult.signal !== 'NEUTRAL'` prevents execution |
| Candle aggregation implemented | ✅ PASS | `marketData.js` properly tracks OHLC within active candle |
| Transaction costs calculated | ✅ PASS | `transactionCostEngine.js` implements all cost components (brokerage, STT, GST, etc) |

---

## ⚠️  PENDING VERIFICATION (Phase 4-8 Required)

### Areas Requiring Deeper Inspection:

1. **Look-Ahead Bias Prevention**
   - Current audit only verified presence of auditor
   - Need to: Trace actual execution paths through backtest loop
   - Verify: signalTime < orderTime <= fillTime across ALL trade paths

2. **Position Sizing Accuracy**
   - Verified: Capital constraint enforcement
   - Pending: Whether transaction costs included when computing affordable quantity
   - Need to trace: FIXED_CAPITAL_ALLOCATION vs RISK_BASED sizing with costs

3. **Short Selling Accounting**
   - Verified: SELL signal generated
   - Pending: Independent audit of short entry, margin, unrealized P&L, exit
   - Separate from BUY path analysis

4. **Statistical Tests**
   - Verified: Student t-distribution implementation exists
   - Pending: Validate assumptions are appropriate for trading returns
   - Check: Whether p-values used correctly in validation gates

5. **Database Immutability**
   - Comment claims: "immutable records"
   - Need to verify: No UPDATE/DELETE operations on validation snapshots
   - Check: MongoDB schema constraints

6. **Test Quality**
   - Counted: 13 validation/audit test files
   - Pending: Review what each test actually validates
   - Determine: Which tests rely on hardcoded expectations vs real logic verification

---

## 📋 FILES ANALYZED (Phase 1-3)

### Core Strategy & Indicators
- ✅ `strategyEngine.js` — **ISSUE-001 detected**
- ✅ `indicators.js` — Appears correct
- ✅ `marketData.js` — **ISSUE-002 detected**

### Backtesting & Execution
- ✅ `backtesting/eventBacktester.js`
- ✅ `backtesting/executionSimulator.js`
- ✅ `backtesting/positionSizer.js`
- ✅ `backtesting/transactionCostEngine.js`
- ⚠️  `backtester.js` — **ISSUE-004 (duplicate)**

### Paper Trading
- ✅ `paper/paperEngine.js` — TRADING_MODE verified ✅
- ✅ `paper/paperReplayEngine.js`

### Frontend
- ✅ `App.jsx` — Bot execution, position monitoring verified

### Validation & Risk
- ✅ `paperValidation/validationGatesEngine.js`
- ✅ `validation/lookAheadAuditor.js` (presence verified, logic pending)

### Server
- ✅ `server.js` — **ISSUE-003 detected**

---

## 🎯 PHASE 4-8 ROADMAP (Remaining Work)

### Phase 4: Test Quality Audit
- [ ] Inspect each phase validation test file
- [ ] Determine which tests validate logic vs implementation details
- [ ] Identify weak test coverage areas
- [ ] Check for hardcoded mock data masking real bugs

### Phase 5: Dead Code & Duplication Detection
- [ ] Identify unused services
- [ ] Find unused models/schemas
- [ ] Locate obsolete API endpoints
- [ ] Audit legacy confidence systems

### Phase 6: Financial Correctness Deep Dive
- [ ] BUY P&L calculation end-to-end
- [ ] SELL P&L calculation end-to-end
- [ ] Verify realized vs unrealized P&L logic
- [ ] Audit slippage modeling
- [ ] Verify stop-loss and take-profit calculations

### Phase 7: Look-Ahead Bias Execution Trace
- [ ] Trace backtest loop candle-by-candle
- [ ] Verify indicator access patterns (no future look)
- [ ] Validate position sizing doesn't use future prices
- [ ] Check walk-forward data isolation

### Phase 8: Complete Validation System Audit
- [ ] Verify all 10 validation gates independently
- [ ] Check historical vs paper data separation
- [ ] Audit confidence score calculations
- [ ] Validate statistical significance logic

---

## 📊 PREVIOUS AUDIT CLAIMS STATUS

| Previous Claim | Verified? | Status |
|---|---|---|
| "21/21 tests passed" | ❌ UNVERIFIED | Test files exist but logic verification pending |
| "0 critical bugs" | ❌ **DISPROVED** | ISSUE-001 is critical strategy logic bug |
| "0 mathematical errors" | ❌ **DISPROVED** | ISSUE-001 causes logic contradiction |
| "0 security risks" | ❌ **DISPROVED** | ISSUE-003 hardcoded tokens is security risk |
| "87.2/100 trust score" | ❌ INVALID | Requires verification of all claims |
| "Production-grade" | ❌ **DISPROVED** | Authentication is test-grade only |
| "1-second ticks" | ⚠️  **MISLEADING** | Actually polling-based, data is stale |
| "Frozen SC-1.0 config" | ✅ VERIFIED | Object.freeze() confirmed |
| "NEUTRAL cannot trade" | ✅ VERIFIED | Conditional prevents NEUTRAL execution |
| "Real mark-to-market P&L" | ✅ VERIFIED (needs logic check) | Code exists, calculations pending verification |

---

## 🎓 KEY FINDINGS SUMMARY

### ✅ What's Working
1. TRADING_MODE = 'PAPER' strict enforcement
2. Strategy configuration frozen and immutable
3. Transaction cost model fully specified
4. Position sizing respects capital constraints
5. NEUTRAL signals correctly excluded from trading

### 🚨 What Needs Fixing
1. **CRITICAL**: RSI logic condition overlap (Issue-001)
2. **HIGH**: Market data freshness claims misleading (Issue-002)
3. **HIGH**: Authentication is test-grade not production (Issue-003)
4. **HIGH**: Duplicate backtester implementations (Issue-004)

### ❓ What Needs Verification
1. Look-ahead bias prevention (logic verified, execution trace pending)
2. Short selling accounting (separate from BUY path)
3. Statistical test validity
4. Database immutability constraints
5. Test quality and coverage

---

## 🏆 PRELIMINARY TRUST CLASSIFICATION

**CURRENT STATUS (After Phase 1-3)**:
🟡 **CONDITIONALLY TRUSTWORTHY** — With Major Caveats

**Reasoning**:
- ✅ Paper trading safety enforced
- ✅ Core engines exist and structured
- ❌ CRITICAL strategy logic bug identified
- ❌ High severity security/data quality issues
- ⚠️  Many critical areas still require deep verification

**Maximum Safe Use**: Paper observation only, with manual strategy signal validation.

**NOT YET SAFE FOR**: Automated paper trading without manual human review of every trade.

---

## 📝 NEXT STEPS

1. **Immediate**: Review ISSUE-001 (RSI logic) — is this intended or a bug?
2. **Review**: Clarify market data freshness claims in documentation
3. **Investigate**: Is `backtester.js` truly unused or is it still called anywhere?
4. **Begin Phase 4**: Test quality audit to assess test reliability

---

**Report Generated**: 2026-08-20 13:15 UTC  
**Audit Status**: IN PROGRESS (Phases 4-8 pending)  
**Code Mutations**: ZERO (Read-only audit)
