# Copilot Instructions for Algo Trading Simulator

## Build, Test & Lint

### Frontend
- **Dev server**: `npm run dev` - Starts Vite dev server with hot-reload on localhost:5173
- **Build**: `npm run build` - Compiles React app to `dist/`
- **Preview**: `npm run preview` - Preview built output locally
- **Lint**: `npm run lint` - Runs Oxlint with React plugin rules

### Backend
- **Start server**: `node server/server.js` from repo root
- **Tests**: Test files in `server/*.test.js` follow naming pattern `*Validation.test.js` or `*Audit.test.js`
  - Run single test: `node server/phase3Validation.test.js`
  - Run all server tests: `node server/*.test.js` (tests must be run individually in this codebase)

**Note**: No standard test runner configured. Tests use Node.js console assertions and are designed as individual audit/validation scripts.

### Proxy Configuration
Vite proxy (in `vite.config.js`) routes external API calls:
- `/nse-api/*` → Yahoo Finance API
- `/coingecko-api/*` → CoinGecko API

## Architecture Overview

### Frontend (React + Vite + Tailwind)
**Main components** (`src/components/`):
- **TradingChart.jsx**: Renders OHLC data using `lightweight-charts` library
- **SignalPanel.jsx**: Displays buy/sell signals with confidence scores
- **Dashboard components** (8 main dashboards, each with different purposes):
  - `BacktestStudioDashboard`: Run backtests with parameter optimization
  - `PaperTradingPanel` / `PaperStudioDashboard`: Simulated live trading
  - `ResearchStudioDashboard`: Analysis engines (Walk-Forward, Monte Carlo, Strategy Comparison)
  - `ExperimentLabDashboard`: Sensitivity analysis and robustness testing
  - `PortfolioLabDashboard`: Multi-strategy testing and statistical significance
  - `ValidationCenterDashboard`: Data integrity and lookahead bias audits
  - `PaperObservationDashboard` / `PaperValidationCenterDashboard`: Performance tracking and milestone validation

**State Management**:
- App.jsx manages global state (selectedAsset, selectedTimeframe, account, signals history, etc.)
- Component-specific state via useState (no Redux/Context)
- MongoDB synced account data (positions, P&L, trade history)

### Backend (Express + MongoDB + Node.js)
**Entry point**: `server/server.js` (54KB+ file with all routes)

**Core service layers** (`src/services/`):
1. **Market Data**: `marketData.js` - Fetches OHLC candles, live tickers via Yahoo Finance
2. **Strategy Engine**: `strategyEngine.js` - FROZEN_STRATEGY_CONFIG (SC-1.0) defines Smart Multi-Confluence strategy
   - Strict 3-indicator confluence: EMA20 > EMA50 AND RSI > 50 AND MACD > 0
   - Centralized configuration (never modify inline)
3. **Backtesting**: `backtesting/` directory
   - `eventBacktester.js` - Core event-driven backtest engine
   - Validates lookahead bias, calculates Sharpe ratio, max drawdown
4. **Paper Trading**: `paper/` directory
   - `paperEngine.js` - Real-time trade simulation
   - `paperReplayEngine.js` - Historical replay mode
5. **Research Engines**: `research/` directory (6 engines)
   - `optimizationEngine.js` - Grid search parameter optimization
   - `walkForwardEngine.js` - Out-of-sample validation
   - `monteCarloEngine.js` - Trade sequence randomization
   - `strategyComparisonEngine.js` - Multi-strategy ranking
   - `parameterStabilityEngine.js` - Parameter robustness
   - `regimeAndBreakdownEngine.js` - Time-of-day & day-of-week analysis
6. **Paper Analytics**: `paperAnalytics/` directory (7 trackers/engines)
   - Performance tracking, daily journaling, signal comparison, health scoring
7. **Experiment Lab**: `experimentLab/` directory
   - Sensitivity analysis, robustness heatmaps, trade concentration
8. **Portfolio Lab**: `portfolioLab/` directory
   - Statistical significance, bootstrap resampling, confidence scoring
9. **Validation**: `validation/` directory
   - Data integrity, lookahead bias, reproducibility audits
10. **Paper Observation/Validation**: `paperObservation/` & `paperValidation/`
    - Performance milestone tracking, rolling windows, validation gates

**Account Service**:
- `accountService.js` - MongoDB CRUD for account positions and P&L
- DEFAULT_ACCOUNT: 100K capital, 1:50 leverage (MIS mode), INR currency
- OpenPosition / ClosePosition / ResetAccount methods

### Data Model (MongoDB)
Models in `server/models/`:
- Account schema with positions, balance, margin, P&L tracking
- Trade journals and historical records

## Key Conventions

### Strategy Configuration
- **FROZEN_STRATEGY_CONFIG** in `strategyEngine.js` is immutable and centralized
  - DO NOT hardcode strategy parameters elsewhere
  - Always reference this object when accessing SC-1.0 config
  - Example: `FROZEN_STRATEGY_CONFIG.emaFastPeriod` = 20

### Naming Conventions
- **Components**: PascalCase with descriptive names + "Dashboard", "Panel", or "Modal" suffix
- **Services**: camelCase with "Service", "Engine", or "Tracker" suffix
  - e.g., `backtestApiService.js`, `optimizationEngine.js`, `paperPerformanceTracker.js`
- **API routes** in server.js: RESTful with `/api/{feature}/{action}` pattern
  - e.g., `/api/backtest/run`, `/api/paper/position/open`, `/api/research/monte-carlo`

### Indicator Calculations
- All technical indicators in `services/indicators.js`
- Common ones: EMA, RSI, MACD, Bollinger Bands
- Return objects include both value and auxillary data (e.g., MACD includes signal line)
- **DO NOT calculate indicators inline** in strategy code; always import from `indicators.js`

### Test/Validation Structure
- Phase-based validation: `phase3Validation.test.js` through `phase12Validation.test.js`
  - Each phase tests specific audit rules (data integrity, lookahead, reproducibility, etc.)
- Audit scripts: `coreSystemAudit.test.js`, `finalValidationAudit.test.js`, `profitabilityAudit.js`
- All tests log results to console; examine output for failures
- Tests are independent audit modules, not integrated into a test runner

### React Component Patterns
- **Glass-morphism styling**: Components use `glass-panel` Tailwind class for UI consistency
- **Lucide icons**: Used throughout for visual indicators
- **State syncing**: Account state should sync with MongoDB via service calls
- **Confetti animation**: Used for milestone celebrations (imported from `canvas-confetti`)
- **Chart library**: `lightweight-charts` for OHLC rendering (NOT TradingView widgets)

### API Response Format
- Backend returns JSON with status, data, and error fields
- Example: `{ "status": "success", "data": {...}, "error": null }`
- All API endpoints are async and use Express error middleware

### Cost Model
- Indian equity trading (MIS mode): Brokerage, taxes, margins follow INDIAN_EQUITY_MIS_V1 cost model
- Applied in backtester and paper engine for realistic P&L

## Common Workflows

### Adding a New Analysis Feature
1. Create service/engine in `src/services/{category}/` directory
2. Export analysis function that accepts market data and parameters
3. Add API endpoint in `server/server.js` (POST with JSON body)
4. Create React component dashboard or panel
5. Connect component to API service via `src/services/*ApiService.js`
6. Test with validation scripts before merging

### Modifying Strategy
1. **Never edit hardcoded parameters**—update `FROZEN_STRATEGY_CONFIG` in `strategyEngine.js`
2. Update strategy logic in `evaluateStrategy()` function
3. Re-run validation phases to ensure reproducibility
4. Test with paper trading before re-running backtests

### Debugging Market Data Issues
- Check proxy configuration in `vite.config.js` (API URLs)
- Verify Yahoo Finance API availability (not rate-limited)
- For live data: check `subscribeLiveKline()` in `marketData.js`
- For historical: check `fetchHistoricalCandles()` and date range parameters
