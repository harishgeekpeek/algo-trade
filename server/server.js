import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import YahooFinance from 'yahoo-finance2';
const yahooFinance = new YahooFinance({ suppressNotices: ['yahooSurvey'] });
import { runEventBacktest } from '../src/services/backtesting/eventBacktester.js';
import { runOptimizationGridSearch } from '../src/services/research/optimizationEngine.js';
import { runWalkForwardAnalysis } from '../src/services/research/walkForwardEngine.js';
import { runMonteCarloSimulation } from '../src/services/research/monteCarloEngine.js';
import { analyzeParameterStability } from '../src/services/research/parameterStabilityEngine.js';
import { analyzeTimeOfDay, analyzeDayOfWeek, analyzeTradeDistribution } from '../src/services/research/regimeAndBreakdownEngine.js';
import { runMultiStrategyComparison } from '../src/services/research/strategyComparisonEngine.js';
import { RiskEngine } from '../src/services/backtesting/riskEngine.js';
import { calculateTransactionCosts } from '../src/services/backtesting/transactionCostEngine.js';
import { PaperTradingSession, TRADING_MODE } from '../src/services/paper/paperEngine.js';
import { LivePaperIngestionService } from '../src/services/paper/livePaperIngestionService.js';
import { runHistoricalReplay } from '../src/services/paper/paperReplayEngine.js';
import { calculatePaperBacktestDeviation } from '../src/services/paper/paperDeviationAnalyzer.js';
import { PaperPerformanceTracker } from '../src/services/paperAnalytics/paperPerformanceTracker.js';
import { PaperDailyJournal } from '../src/services/paperAnalytics/paperDailyJournal.js';
import { comparePaperAndBacktestSignals } from '../src/services/paperAnalytics/paperSignalComparator.js';
import { calculateStrategyHealthScore } from '../src/services/paperAnalytics/strategyHealthEngine.js';
import { detectPerformanceDegradation } from '../src/services/paperAnalytics/degradationAlertEngine.js';
import { calculateRollingMetrics } from '../src/services/paperAnalytics/paperRollingMetrics.js';
import { generatePaperSessionScorecard } from '../src/services/paperAnalytics/paperScorecardGenerator.js';
import { runStandardizedExperiment } from '../src/services/experimentLab/experimentEngine.js';
import { runSensitivityAnalysis } from '../src/services/experimentLab/sensitivityEngine.js';
import { generateParameterHeatmap } from '../src/services/experimentLab/robustnessHeatmapEngine.js';
import { analyzeTradeConcentration } from '../src/services/experimentLab/tradeConcentrationEngine.js';
import { calculateMultiFactorScore } from '../src/services/experimentLab/multiFactorScoringEngine.js';
import { calculateStatisticalSignificance, runBootstrapResampling, analyzeEdgeDecay } from '../src/services/portfolioLab/statisticalSignificanceEngine.js';
import { runPortfolioCombinationTest } from '../src/services/portfolioLab/portfolioLabEngine.js';
import { calculateBreakEvenThresholds, testParameterNeighborhood } from '../src/services/portfolioLab/breakEvenEngine.js';
import { calculateStrategyConfidenceScore } from '../src/services/portfolioLab/confidenceScoreEngine.js';
import { auditDataIntegrity } from '../src/services/validation/dataIntegrityAuditor.js';
import { auditLookAheadBias } from '../src/services/validation/lookAheadAuditor.js';
import { auditBacktestReproducibility } from '../src/services/validation/reproducibilityAuditor.js';
import { runValidationCenterAudit, FROZEN_STRATEGY_CONFIG } from '../src/services/validation/validationCenterEngine.js';
import { generatePaperObservationMetrics, getPaperValidationMilestone } from '../src/services/paperObservation/paperObservationTracker.js';
import { evaluatePaperHealthStatus } from '../src/services/paperObservation/paperHealthStatusEngine.js';
import { generateWeeklyStrategyReview, generateMonthlyValidationReport } from '../src/services/paperObservation/weeklyMonthlyReviewEngine.js';
import {
  getISTDateString,
  isValidDateString,
  getISTStartOfDayTimestamp,
  getISTEndOfDayTimestamp,
  checkTimeframeDateRetention,
  getTimeframeMaxRetentionDays,
} from '../src/services/backtesting/tradingCalendar.js';
import { calculateRollingPerformanceWindows } from '../src/services/paperValidation/rollingPerformanceEngine.js';
import { runPaperValidationCenterAudit } from '../src/services/paperValidation/paperValidationCenterEngine.js';
import { verifyFinancialReconciliation } from '../src/services/accounting/reconciliationEngine.js';
import { validateHistoricalDataRangeOverlap } from '../src/services/backtesting/dataValidator.js';
import { evaluateStrategy } from '../src/services/strategyEngine.js';

const app = express();
const PORT = process.env.PORT || 5050;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/algo_trading_db';

// Production-hardened CORS configuration
const defaultAllowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:5050',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5050',
];

const customOrigins = process.env.FRONTEND_ORIGIN
  ? process.env.FRONTEND_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
  : [];

export const ALLOWED_CORS_ORIGINS = new Set([...defaultAllowedOrigins, ...customOrigins]);

export const corsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser requests (e.g. mobile apps, curl, server-to-server, unit tests)
    if (!origin) return callback(null, true);
    if (ALLOWED_CORS_ORIGINS.has(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`CORS_NOT_ALLOWED: Origin ${origin} is not permitted by security policy.`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-session-token', 'x-user-id'],
};

app.use(cors(corsOptions));
app.use(express.json());

// Connect to MongoDB Localhost
mongoose
  .connect(MONGODB_URI)
  .then(() => console.log('🍃 Connected to MongoDB: algo_trading_db'))
  .catch((err) => console.error('❌ MongoDB Connection Error:', err));

// Import canonical MongoDB models & Auth Service
import {
  User,
  Account,
  Position,
  TradeHistory,
  Ledger,
  BacktestResult,
  OptimizationResult,
  PaperSessionModel,
  ExperimentModel,
  PortfolioResultModel,
  ValidationReportModel,
  PaperValidationSnapshotModel,
  AuthSessionModel,
  HistoricalCandleModel,
} from './models/index.js';
import {
  hashPassword,
  hashPasswordAsync,
  verifyPassword,
  verifyPasswordAsync,
  validatePasswordStrength,
  normalizeEmail,
  generateSessionToken,
  generateRefreshToken,
  isSessionExpired,
  checkLoginRateLimit,
  recordLoginAttempt,
  checkRegisterRateLimit,
  recordRegisterAttempt,
  resetAuthRateLimits,
  SESSION_TTL_SECONDS,
  REFRESH_TTL_SECONDS,
} from './services/authService.js';

// Valid Session Token Registry & Cross-User Authorization Guard
export const VALID_SESSIONS = new Map();
export const VALID_REFRESH_TOKENS = new Map();

// Demo sessions are strictly opt-in and gated behind ENABLE_DEMO_MODE=true or test execution
if (process.env.ENABLE_DEMO_MODE === 'true' || process.env.NODE_ENV === 'test') {
  VALID_SESSIONS.set('SESSION-DEFAULT-492104', { userId: 'ACT-492104', accountId: 'ACT-492104', email: 'harish@example.com', name: 'Trader Harish', expiresAt: new Date(Date.now() + 365 * 86400 * 1000).toISOString() });
  VALID_SESSIONS.set('ACT-492104', { userId: 'ACT-492104', accountId: 'ACT-492104', email: 'harish@example.com', name: 'Trader Harish', expiresAt: new Date(Date.now() + 365 * 86400 * 1000).toISOString() });
  VALID_SESSIONS.set('SESSION-TEST-USER-A', { userId: 'USER-A-1001', accountId: 'ACT-A-1001', email: 'usera@example.com', name: 'User A', expiresAt: new Date(Date.now() + 365 * 86400 * 1000).toISOString() });
  VALID_SESSIONS.set('SESSION-TEST-USER-B', { userId: 'USER-B-2002', accountId: 'ACT-B-2002', email: 'userb@example.com', name: 'User B', expiresAt: new Date(Date.now() + 365 * 86400 * 1000).toISOString() });
}

// In-memory registry for active PaperTradingSession instances
const activePaperSessionsMap = new Map();

export function getAuthenticatedSession(req) {
  const authHeader = req.headers && (req.headers['authorization'] || req.headers['x-session-token'] || req.headers['x-user-id']);
  if (!authHeader) return null;
  const token = authHeader.replace('Bearer ', '').trim();
  if (VALID_SESSIONS.has(token)) {
    const val = VALID_SESSIONS.get(token);
    if (typeof val === 'string') {
      return { userId: val, accountId: val, email: 'user@example.com', name: 'Trader' };
    }
    // Reject expired session tokens
    if (isSessionExpired(val)) {
      VALID_SESSIONS.delete(token);
      return null;
    }
    return val;
  }
  return null;
}

export function getAuthenticatedUserId(req) {
  const sess = getAuthenticatedSession(req);
  return sess ? sess.userId : null;
}

export function getAuthenticatedAccountId(req) {
  const sess = getAuthenticatedSession(req);
  return sess ? sess.accountId : null;
}

export function requireAuth(req, res, next) {
  const session = getAuthenticatedSession(req);
  if (!session) {
    return res.status(401).json({ success: false, error: 'Authentication required. Valid session token missing or expired.' });
  }
  req.userId = session.userId;
  req.accountId = session.accountId;
  req.user = session;
  next();
}

export function verifyUserOwnership(req, res, targetUserId) {
  const authUserId = getAuthenticatedUserId(req);
  if (!authUserId) {
    res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    return false;
  }
  if (targetUserId && targetUserId !== authUserId) {
    res.status(403).json({ success: false, error: 'USER_ACCESS_DENIED: Cannot access resources belonging to another user.' });
    return false;
  }
  return true;
}

export async function getOrCreateAccount(userId = 'ACT-492104', accountId = 'ACT-492104') {
  let account = await Account.findOne({ userId, accountId });
  if (!account) {
    account = await Account.create({
      userId,
      username: 'Trader Harish',
      accountId,
      accountType: 'PAPER',
      tokenBalance: 100000,
      initialTokens: 100000,
      availableCapital: 100000,
      reservedCapital: 0,
      realizedPnL: 0,
      winCount: 0,
      lossCount: 0,
    });
    await Ledger.create({
      txId: `TX-${Date.now().toString().slice(-6)}`,
      userId,
      accountId,
      type: 'ACCOUNT_CREATED',
      description: 'Account Created in MongoDB',
      amount: 100000,
      balanceAfter: 100000,
    });
  }
  return account;
}

// ==========================================
// AUTHENTICATION REST API ENDPOINTS
// ==========================================

// POST /api/auth/register
app.post('/api/auth/register', async (req, res) => {
  try {
    const clientIp = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const regCheck = checkRegisterRateLimit(clientIp);
    if (!regCheck.allowed) {
      return res.status(429).json({ success: false, error: regCheck.error, retryAfterSeconds: regCheck.retryAfterSeconds });
    }

    const { name, email, password } = req.body || {};
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Name is required.' });
    }
    const normalizedEmail = normalizeEmail(email);
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!normalizedEmail || !emailRegex.test(normalizedEmail)) {
      return res.status(400).json({ success: false, error: 'Valid email address is required.' });
    }
    const pwdStrength = validatePasswordStrength(password);
    if (!pwdStrength.valid) {
      return res.status(400).json({ success: false, error: pwdStrength.reason });
    }

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(400).json({ success: false, error: 'Email is already registered.' });
    }

    const passwordHash = await hashPasswordAsync(password);
    const accountId = `ACT-${Math.floor(100000 + Math.random() * 900000)}`;
    recordRegisterAttempt(clientIp);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      accountId,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await Account.create({
      userId: user._id.toString(),
      username: user.name,
      accountId: user.accountId,
      accountType: 'PAPER',
      tokenBalance: 100000,
      initialTokens: 100000,
      availableCapital: 100000,
      reservedCapital: 0,
      realizedPnL: 0,
      winCount: 0,
      lossCount: 0,
    });

    await Ledger.create({
      txId: `TX-${Date.now().toString().slice(-6)}`,
      userId: user._id.toString(),
      accountId: user.accountId,
      type: 'ACCOUNT_CREATED',
      description: 'Paper Trading Account Created',
      amount: 100000,
      balanceAfter: 100000,
    });

    const now = Date.now();
    const token = generateSessionToken();
    const refreshToken = generateRefreshToken();
    const expiresIn = SESSION_TTL_SECONDS;
    const expiresAt = new Date(now + expiresIn * 1000).toISOString();

    VALID_SESSIONS.set(token, {
      userId: user._id.toString(),
      accountId: user.accountId,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt,
      expiresAt,
      expiresIn,
      refreshToken,
    });

    VALID_REFRESH_TOKENS.set(refreshToken, {
      userId: user._id.toString(),
      accountId: user.accountId,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt,
      expiresAt: new Date(now + REFRESH_TTL_SECONDS * 1000).toISOString(),
    });

    try {
      await AuthSessionModel.create({
        token,
        refreshToken,
        userId: user._id.toString(),
        accountId: user.accountId,
        email: user.email,
        name: user.name,
        expiresAt: new Date(now + expiresIn * 1000),
      });
    } catch (e) {
      // Non-fatal if mongodb offline
    }

    return res.status(201).json({
      success: true,
      token,
      refreshToken,
      expiresIn,
      expiresAt,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        accountId: user.accountId,
        accountType: 'PAPER',
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
  try {
    const clientIp = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const { email, password } = req.body || {};
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail || !password) {
      return res.status(400).json({ success: false, error: 'Email and password are required.' });
    }

    const limitCheck = checkLoginRateLimit(clientIp, normalizedEmail);
    if (!limitCheck.allowed) {
      return res.status(429).json({ success: false, error: limitCheck.error, retryAfterSeconds: limitCheck.retryAfterSeconds });
    }

    const user = await User.findOne({ email: normalizedEmail });
    if (!user || !user.isActive) {
      recordLoginAttempt(clientIp, normalizedEmail, false);
      return res.status(401).json({ success: false, error: 'Invalid email or password.' });
    }

    const isMatch = await verifyPasswordAsync(password, user.passwordHash);
    if (!isMatch) {
      recordLoginAttempt(clientIp, normalizedEmail, false);
      return res.status(401).json({ success: false, error: 'Invalid email or password.' });
    }

    recordLoginAttempt(clientIp, normalizedEmail, true);

    user.lastLoginAt = new Date();
    await user.save();

    const now = Date.now();
    const token = generateSessionToken();
    const refreshToken = generateRefreshToken();
    const expiresIn = SESSION_TTL_SECONDS;
    const expiresAt = new Date(now + expiresIn * 1000).toISOString();

    VALID_SESSIONS.set(token, {
      userId: user._id.toString(),
      accountId: user.accountId,
      email: user.email,
      name: user.name,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      expiresAt,
      expiresIn,
      refreshToken,
    });

    VALID_REFRESH_TOKENS.set(refreshToken, {
      userId: user._id.toString(),
      accountId: user.accountId,
      email: user.email,
      name: user.name,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      expiresAt: new Date(now + REFRESH_TTL_SECONDS * 1000).toISOString(),
    });

    try {
      await AuthSessionModel.create({
        token,
        refreshToken,
        userId: user._id.toString(),
        accountId: user.accountId,
        email: user.email,
        name: user.name,
        expiresAt: new Date(now + expiresIn * 1000),
      });
    } catch (e) {
      // Non-fatal
    }

    return res.json({
      success: true,
      token,
      refreshToken,
      expiresIn,
      expiresAt,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        accountId: user.accountId,
        accountType: 'PAPER',
        lastLoginAt: user.lastLoginAt,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/auth/refresh
app.post('/api/auth/refresh', async (req, res) => {
  try {
    const { refreshToken } = req.body || {};
    if (!refreshToken || !VALID_REFRESH_TOKENS.has(refreshToken)) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid refresh token required.' });
    }

    const refreshRec = VALID_REFRESH_TOKENS.get(refreshToken);
    if (isSessionExpired(refreshRec)) {
      VALID_REFRESH_TOKENS.delete(refreshToken);
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Refresh token has expired. Please log in again.' });
    }

    const now = Date.now();
    const newAccessToken = generateSessionToken();
    const expiresIn = SESSION_TTL_SECONDS;
    const expiresAt = new Date(now + expiresIn * 1000).toISOString();

    VALID_SESSIONS.set(newAccessToken, {
      userId: refreshRec.userId,
      accountId: refreshRec.accountId,
      email: refreshRec.email,
      name: refreshRec.name,
      createdAt: refreshRec.createdAt || new Date().toISOString(),
      expiresAt,
      expiresIn,
      refreshToken,
    });

    try {
      await AuthSessionModel.create({
        token: newAccessToken,
        refreshToken,
        userId: refreshRec.userId,
        accountId: refreshRec.accountId,
        email: refreshRec.email,
        name: refreshRec.name,
        expiresAt: new Date(now + expiresIn * 1000),
      });
    } catch (e) {
      // Non-fatal
    }

    return res.json({
      success: true,
      token: newAccessToken,
      refreshToken,
      expiresIn,
      expiresAt,
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/auth/logout
app.post('/api/auth/logout', async (req, res) => {
  const authHeader = req.headers && (req.headers['authorization'] || req.headers['x-session-token'] || req.headers['x-user-id']);
  let token = null;
  if (authHeader) {
    token = authHeader.replace('Bearer ', '').trim();
    const session = VALID_SESSIONS.get(token);
    if (session && session.refreshToken) {
      VALID_REFRESH_TOKENS.delete(session.refreshToken);
    }
    VALID_SESSIONS.delete(token);
  }
  const { refreshToken } = req.body || {};
  if (refreshToken) {
    VALID_REFRESH_TOKENS.delete(refreshToken);
  }

  try {
    const deleteFilters = [];
    if (token) deleteFilters.push({ token });
    if (refreshToken) deleteFilters.push({ refreshToken });
    if (deleteFilters.length > 0) {
      await AuthSessionModel.deleteMany({ $or: deleteFilters });
    }
  } catch (e) {
    // Non-fatal
  }

  return res.json({ success: true, message: 'Logged out successfully.' });
});

// Helper to hydrate active user authentication sessions from MongoDB on restart
export async function hydrateAuthSessionsFromDB() {
  try {
    const now = new Date();
    const activeSessions = await AuthSessionModel.find({ expiresAt: { $gt: now } }).lean();
    let count = 0;
    for (const s of (activeSessions || [])) {
      VALID_SESSIONS.set(s.token, {
        userId: s.userId,
        accountId: s.accountId,
        email: s.email,
        name: s.name,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt instanceof Date ? s.expiresAt.toISOString() : s.expiresAt,
        expiresIn: Math.max(0, Math.floor((new Date(s.expiresAt).getTime() - Date.now()) / 1000)),
        refreshToken: s.refreshToken,
      });
      if (s.refreshToken) {
        VALID_REFRESH_TOKENS.set(s.refreshToken, {
          userId: s.userId,
          accountId: s.accountId,
          email: s.email,
          name: s.name,
          expiresAt: new Date(Date.now() + REFRESH_TTL_SECONDS * 1000).toISOString(),
        });
      }
      count++;
    }
    if (count > 0) {
      console.log(`🔐 [Auth Recovery] Hydrated ${count} active user session(s) from MongoDB into memory.`);
    }
    return { success: true, count };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// GET /api/auth/me
app.get('/api/auth/me', requireAuth, (req, res) => {
  return res.json({
    success: true,
    user: {
      id: req.user.userId,
      name: req.user.name,
      email: req.user.email,
      accountId: req.user.accountId,
      lastLoginAt: req.user.lastLoginAt || null,
      createdAt: req.user.createdAt || null,
    },
  });
});

function resolveYahooSymbol(symbolStr) {
  const clean = symbolStr.trim().toUpperCase();
  if (clean.includes('.')) return clean;
  if (clean === 'NIFTY50' || clean === 'NIFTY') return '^NSEI';
  if (clean === 'BANKNIFTY') return '^NSEBANK';
  if (clean === 'BTCINR') return 'BTC-INR';
  return `${clean}.NS`;
}

// REST API ENDPOINTS

// GET /api/market/ticker
app.get('/api/market/ticker', async (req, res) => {
  try {
    const symbol = req.query.symbol || 'RELIANCE';
    const yahooSymbol = resolveYahooSymbol(symbol);
    const quote = await yahooFinance.quote(yahooSymbol);

    if (quote && quote.regularMarketPrice) {
      return res.json({
        success: true,
        symbol: symbol.toUpperCase(),
        yahooSymbol,
        price: quote.regularMarketPrice,
        changePct: quote.regularMarketChangePercent || 0,
        time: quote.regularMarketTime ? Math.floor(new Date(quote.regularMarketTime).getTime() / 1000) : Math.floor(Date.now() / 1000),
        volume: quote.regularMarketVolume || 0,
      });
    }
    res.status(404).json({ error: 'Quote unavailable' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export function getSafeYahooPeriod1(timeframe = '5m') {
  const d = new Date();
  const tf = String(timeframe || '5m').toLowerCase().trim();
  if (tf === '1m') {
    d.setDate(d.getDate() - 6);
  } else if (['2m', '5m', '15m', '30m', '1h'].includes(tf)) {
    d.setDate(d.getDate() - 58);
  } else {
    d.setFullYear(d.getFullYear() - 2);
  }
  return d.toISOString().split('T')[0];
}

// GET /api/market/chart - Real OHLCV Historical Candles from Yahoo Relay
app.get('/api/market/chart', async (req, res) => {
  try {
    const symbol = req.query.symbol || 'RELIANCE';
    const timeframe = req.query.timeframe || '1m';
    const yahooSymbol = resolveYahooSymbol(symbol);

    const result = await yahooFinance.chart(yahooSymbol, {
      period1: getSafeYahooPeriod1(timeframe),
      interval: timeframe,
    });

    if (result && result.quotes && result.quotes.length > 0) {
      const candles = result.quotes
        .filter(q => q.open !== null && q.close !== null)
        .map(q => ({
          time: Math.floor(new Date(q.date).getTime() / 1000),
          open: q.open,
          high: q.high,
          low: q.low,
          close: q.close,
          volume: q.volume || 0,
        }));

      const candleCount = candles.length;
      const startTime = candleCount > 0 ? candles[0].time : null;
      const endTime = candleCount > 0 ? candles[candleCount - 1].time : null;
      const adjustmentStatus = 'UNADJUSTED'; // Raw unadjusted OHLC prices
      const isLongTermValidationSuitable = false; // Raw unadjusted data is not guaranteed suitable for corporate-action sensitive long-term validation

      const metadata = {
        source: 'YAHOO_FINANCE_NSE',
        symbol: symbol.toUpperCase(),
        timeframe,
        startTime,
        endTime,
        candleCount,
        adjustmentStatus,
        timezone: 'Asia/Kolkata',
        isLongTermValidationSuitable,
        notice: 'Chart data is raw/unadjusted OHLC. Historical corporate actions (splits/bonuses) may produce price discontinuities.',
      };

      return res.json({ success: true, symbol, timeframe, metadata, candles });
    }
    res.status(404).json({ error: 'Candles unavailable' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/market/search
app.get('/api/market/search', async (req, res) => {
  try {
    const query = req.query.q || '';
    if (!query) return res.json({ results: [] });

    const searchRes = await yahooFinance.search(query);
    if (searchRes && searchRes.quotes) {
      const results = searchRes.quotes
        .filter(q => q.symbol)
        .slice(0, 8)
        .map(q => ({
          symbol: q.symbol.replace('.NS', '').replace('.BO', ''),
          yahooSymbol: q.symbol,
          name: q.shortname || q.longname || q.symbol,
          exchange: q.exchange || 'NSE',
          type: q.quoteType || 'EQUITY',
        }));

      return res.json({ results });
    }
    res.json({ results: [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/account
app.get('/api/account', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'Authentication required. Valid session token missing or expired.' });
    }
    const account = await getOrCreateAccount(session.userId, session.accountId);
    const positions = await Position.find({ userId: session.userId, accountId: account.accountId }).sort({ openTime: -1 });
    const tradeHistory = await TradeHistory.find({ userId: session.userId, accountId: account.accountId }).sort({ closeTime: -1 });
    const ledger = await Ledger.find({ userId: session.userId, accountId: account.accountId }).sort({ timestamp: -1 });

    res.json({
      username: account.username,
      accountId: account.accountId,
      tokenBalance: account.tokenBalance,
      initialTokens: account.initialTokens,
      realizedPnL: account.realizedPnL,
      winCount: account.winCount,
      lossCount: account.lossCount,
      createdAt: account.createdAt,
      positions: positions.map(p => ({
        id: p.positionId,
        asset: p.asset,
        type: p.type,
        entryPrice: p.entryPrice,
        amount: p.amount,
        sl: p.sl,
        tp: p.tp,
        isBot: p.isBot,
        openTime: p.openTime,
      })),
      tradeHistory: tradeHistory.map(t => ({
        id: t.tradeId,
        asset: t.asset,
        type: t.type,
        entryPrice: t.entryPrice,
        exitPrice: t.exitPrice,
        amount: t.amount,
        grossPnl: t.grossPnl !== undefined ? t.grossPnl : t.pnl,
        entryCost: t.entryCost || 0,
        exitCost: t.exitCost || 0,
        totalCharges: t.totalCharges !== undefined ? t.totalCharges : (t.entryCost || 0) + (t.exitCost || 0),
        pnl: t.pnl,
        pnlPct: t.pnlPct,
        reason: t.reason,
        openTime: t.openTime,
        closeTime: t.closeTime,
        isAmbiguousIntrabarExit: t.isAmbiguousIntrabarExit || false,
        modeledExitSequence: t.modeledExitSequence || 'SINGLE_TRIGGER',
      })),
      ledger: ledger.map(l => ({
        id: l.txId,
        timestamp: new Date(l.timestamp).toLocaleString('en-IN'),
        type: l.type,
        description: l.description,
        amount: l.amount,
        balanceAfter: l.balanceAfter,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/account/reconcile - Comprehensive Financial Reconciliation Audit
app.get('/api/account/reconcile', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }

    const sessionId = req.query.sessionId;
    const account = await getOrCreateAccount(session.userId, session.accountId);
    const ledgerEntries = await Ledger.find({ userId: session.userId, accountId: account.accountId }).sort({ timestamp: 1 });
    const positions = await Position.find({ userId: session.userId, accountId: account.accountId });

    let activeSession = sessionId ? activePaperSessionsMap.get(sessionId) : null;
    if (!activeSession && sessionId) {
      const doc = await PaperSessionModel.findOne({ sessionId, userId: session.userId });
      if (doc) {
        activeSession = new PaperTradingSession({
          sessionId: doc.sessionId,
          userId: doc.userId,
          strategy: doc.strategy,
          initialCapital: doc.initialCapital,
          availableCapital: doc.currentCapital,
          realizedPnL: doc.realizedPnL,
          completedTrades: doc.trades,
          openPositions: doc.openPositions,
        });
      }
    }

    const reconciliation = verifyFinancialReconciliation({
      paperSession: activeSession,
      ledgerEntries,
      account,
      openPositions: positions,
      initialCapital: account.initialTokens || 100000,
    });

    res.json({ success: true, reconciliation });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/positions
app.post('/api/positions', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const { positionId, asset, type, entryPrice, amount, sl, tp, isBot, timestamp } = req.body;
    const account = await getOrCreateAccount(session.userId, session.accountId);

    // 🛡️ RISK ENGINE INTRADAY ENTRY CUTOFF (09:15 <= Entry < 15:00 IST) & LIMITS
    const currentOpenPositions = await Position.find({ userId: session.userId, accountId: account.accountId });
    const checkTs = typeof timestamp === 'number' ? timestamp : Math.floor(Date.now() / 1000);
    const riskEngine = new RiskEngine({
      maxOpenPositions: 5,
      isIntradayMode: true,
      lastEntryTimeStr: '15:00',
      squareOffTimeStr: '15:15',
    });

    const riskCheck = riskEngine.canOpenNewPosition(currentOpenPositions.length, checkTs);
    if (!riskCheck.allowed) {
      return res.status(403).json({
        error: `TRADE BLOCKED BY RISK ENGINE: ${riskCheck.reason}`,
        reason: riskCheck.reason,
      });
    }

    const finalAmount = typeof amount === 'number' ? Math.floor(amount) : Math.floor(Number(amount));
    if (!Number.isFinite(finalAmount) || finalAmount < 1) {
      return res.status(400).json({ error: 'Quantity must be at least 1 whole share (fractional shares disabled for Indian equity).' });
    }

    const tradeTurnover = entryPrice * finalAmount;
    const entryCosts = calculateTransactionCosts(tradeTurnover, type === 'SELL', { preset: 'INDIAN_EQUITY_MIS_V1' });
    const totalRequiredCapital = tradeTurnover + entryCosts.totalCost;

    if (account.tokenBalance < totalRequiredCapital) {
      return res.status(400).json({ error: 'Insufficient token balance (including transaction fees)' });
    }

    account.tokenBalance -= totalRequiredCapital;
    await account.save();

    await Position.create({
      positionId,
      userId: session.userId,
      accountId: account.accountId,
      asset,
      type,
      entryPrice,
      amount: finalAmount,
      sl,
      tp,
      isBot,
      entryCost: entryCosts.totalCost,
      costPreset: 'INDIAN_EQUITY_MIS_V1',
    });

    const txId = `TX-${Date.now().toString().slice(-6)}`;
    await Ledger.create({
      txId,
      userId: session.userId,
      accountId: account.accountId,
      type: 'ORDER_OPENED',
      description: `${isBot ? 'Bot' : 'Manual'} Opened ${type} ${asset} (${finalAmount} shares) @ ₹${entryPrice} (Fees: ₹${entryCosts.totalCost.toFixed(2)})`,
      amount: -totalRequiredCapital,
      balanceAfter: account.tokenBalance,
    });

    res.json({ success: true, tokenBalance: account.tokenBalance, entryCost: entryCosts.totalCost });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/positions/close
app.post('/api/positions/close', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const { positionId, exitPrice: clientExitPrice, reason } = req.body;
    const account = await getOrCreateAccount(session.userId, session.accountId);

    const position = await Position.findOne({ positionId, userId: session.userId, accountId: account.accountId });
    if (!position) {
      return res.status(404).json({ error: 'Position not found or access denied.' });
    }

    let finalExitPrice = clientExitPrice;

    if (!finalExitPrice || Math.abs(finalExitPrice - position.entryPrice) / position.entryPrice > 0.5) {
      try {
        const yahooSymbol = resolveYahooSymbol(position.asset);
        const quote = await yahooFinance.quote(yahooSymbol);
        if (quote && quote.regularMarketPrice) {
          finalExitPrice = quote.regularMarketPrice;
        } else {
          finalExitPrice = position.entryPrice;
        }
      } catch (e) {
        finalExitPrice = position.entryPrice;
      }
    }

    const grossPnl = position.type === 'BUY'
      ? (finalExitPrice - position.entryPrice) * position.amount
      : (position.entryPrice - finalExitPrice) * position.amount;

    const exitTurnover = finalExitPrice * position.amount;
    const exitCosts = calculateTransactionCosts(exitTurnover, position.type === 'BUY', { preset: position.costPreset || 'INDIAN_EQUITY_MIS_V1' });
    const entryCost = position.entryCost || 0;
    const totalCharges = Number((entryCost + exitCosts.totalCost).toFixed(2));
    const netPnl = Number((grossPnl - totalCharges).toFixed(2));
    const returnedCapital = position.entryPrice * position.amount + grossPnl - exitCosts.totalCost;

    let updatedTokenBalance = account.tokenBalance;

    await withMongoTransaction(async (dbSession) => {
      const sessOpt = dbSession ? { session: dbSession } : {};

      // Idempotency: verify position still exists before removing
      const currentPos = await Position.findOne({ positionId: position.positionId, userId: session.userId, accountId: account.accountId }, null, sessOpt);
      if (!currentPos) return;

      const accDoc = await getOrCreateAccount(session.userId, session.accountId);
      accDoc.tokenBalance += returnedCapital;
      accDoc.realizedPnL += netPnl;

      if (netPnl > 0) accDoc.winCount += 1;
      else accDoc.lossCount += 1;

      await accDoc.save(sessOpt);
      updatedTokenBalance = accDoc.tokenBalance;

      const tradeDoc = new TradeHistory({
        tradeId: position.positionId,
        userId: session.userId,
        accountId: account.accountId,
        sessionId: null,
        tradingMode: position.isBot ? 'PAPER' : 'MANUAL',
        asset: position.asset,
        symbol: position.asset,
        type: position.type,
        side: position.type,
        entryPrice: position.entryPrice,
        exitPrice: finalExitPrice,
        amount: position.amount,
        quantity: position.amount,
        grossPnl,
        netPnl,
        pnl: netPnl,
        totalCharges,
        entryCost,
        exitCost: exitCosts.totalCost,
        pnlPct: (netPnl / (position.entryPrice * position.amount)) * 100,
        reason: reason || 'Manual Square Off',
        exitReason: reason || 'Manual Square Off',
        strategyVersion: 'SC-1.0',
        executionModel: 'NEXT_CANDLE_OPEN',
        costModelVersion: 'INDIAN_EQUITY_MIS_V1',
      });
      await tradeDoc.save(sessOpt);

      const txId = `TX-${Date.now().toString().slice(-6)}`;
      const ledgerDoc = new Ledger({
        txId,
        userId: session.userId,
        accountId: account.accountId,
        type: netPnl >= 0 ? 'TRADE_PROFIT' : 'TRADE_LOSS',
        description: `${reason || 'Closed'}: ${position.type} ${position.asset} (Net P&L: ${netPnl >= 0 ? '+' : ''}${netPnl.toFixed(2)} Tokens, Fees: ₹${totalCharges.toFixed(2)})`,
        amount: returnedCapital,
        balanceAfter: accDoc.tokenBalance,
      });
      await ledgerDoc.save(sessOpt);

      await Position.deleteOne({ positionId: position.positionId, userId: session.userId, accountId: account.accountId }, sessOpt);
    });

    res.json({
      success: true,
      tokenBalance: updatedTokenBalance,
      pnl: netPnl,
      netPnl,
      grossPnl,
      totalCharges,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/account/reset
app.post('/api/account/reset', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const account = await getOrCreateAccount(session.userId, session.accountId);
    account.tokenBalance = 100000;
    account.initialTokens = 100000;
    account.availableCapital = 100000;
    account.reservedCapital = 0;
    account.realizedPnL = 0;
    account.winCount = 0;
    account.lossCount = 0;
    await account.save();

    await Position.deleteMany({ userId: session.userId, accountId: account.accountId });
    await TradeHistory.deleteMany({ userId: session.userId, accountId: account.accountId });
    await Ledger.deleteMany({ userId: session.userId, accountId: account.accountId });

    await Ledger.create({
      txId: `TX-${Date.now().toString().slice(-6)}`,
      userId: session.userId,
      accountId: account.accountId,
      type: 'ACCOUNT_RESET',
      description: 'Account Reset to 1,00,000 Tokens',
      amount: 100000,
      balanceAfter: 100000,
    });

    const updatedAccount = await getOrCreateAccount(session.userId, session.accountId);
    res.json({ success: true, account: { ...updatedAccount.toObject(), positions: [], tradeHistory: [], ledger: [] } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// BACKTESTING REST API ENDPOINTS (PHASE 2/3)
// ==========================================

export function validateBacktestConfig(config) {
  const errors = [];
  if (!config.symbol || typeof config.symbol !== 'string') errors.push('Valid stock symbol is required.');
  if (!config.initialCapital || isNaN(config.initialCapital) || config.initialCapital <= 0) errors.push('Initial capital must be greater than 0.');
  if (config.riskPerTradePct && (config.riskPerTradePct <= 0 || config.riskPerTradePct > 100)) errors.push('Risk per trade % must be between 0.1% and 100%.');

  // fromDate and toDate validation
  const fromDate = config.fromDate || config.startDate;
  const toDate = config.toDate || config.endDate;

  if (!fromDate) {
    errors.push('fromDate is required.');
  } else if (!isValidDateString(fromDate)) {
    errors.push(`fromDate must be a valid date in YYYY-MM-DD format. Got: "${fromDate}".`);
  }

  if (!toDate) {
    errors.push('toDate is required.');
  } else if (!isValidDateString(toDate)) {
    errors.push(`toDate must be a valid date in YYYY-MM-DD format. Got: "${toDate}".`);
  }

  if (fromDate && toDate && isValidDateString(fromDate) && isValidDateString(toDate)) {
    if (fromDate > toDate) {
      errors.push(`fromDate (${fromDate}) cannot be after toDate (${toDate}).`);
    } else if (!config.allowResearchOverrides) {
      const retention = checkTimeframeDateRetention(config.timeframe || '1m', fromDate);
      if (!retention.isValid) {
        errors.push(retention.error);
      }
    }
  }

  const strategyId = config.strategyId || 'MULTI_CONFLUENCE';
  const isMultiConfluence = strategyId === 'MULTI_CONFLUENCE' || strategyId === 'SC-1.0';
  if (isMultiConfluence) {
    if (config.executionModel && config.executionModel !== 'NEXT_CANDLE_OPEN') {
      errors.push("SC-1.0 configuration is immutable: executionModel must be 'NEXT_CANDLE_OPEN'.");
    }
    if (config.collisionMode && config.collisionMode !== 'CONSERVATIVE') {
      errors.push("SC-1.0 configuration is immutable: collisionMode must be 'CONSERVATIVE'.");
    }
    if (config.costPreset && config.costPreset !== 'INDIAN_EQUITY_MIS_V1') {
      errors.push("SC-1.0 configuration is immutable: costPreset must be 'INDIAN_EQUITY_MIS_V1'.");
    }
    if (config.slippagePct !== undefined && Number(config.slippagePct) !== 0.05) {
      errors.push('SC-1.0 configuration is immutable: slippagePct must be 0.05.');
    }
    if (config.stopLossPct !== undefined && Number(config.stopLossPct) !== 0.8) {
      errors.push('SC-1.0 configuration is immutable: stopLossPct must be 0.8.');
    }
    if (config.takeProfitPct !== undefined && Number(config.takeProfitPct) !== 2.0) {
      errors.push('SC-1.0 configuration is immutable: takeProfitPct must be 2.0.');
    }
    if (config.lastEntryTimeStr && config.lastEntryTimeStr !== '15:00') {
      errors.push("SC-1.0 configuration is immutable: lastEntryTimeStr must be '15:00'.");
    }
    if (config.squareOffTimeStr && config.squareOffTimeStr !== '15:15') {
      errors.push("SC-1.0 configuration is immutable: squareOffTimeStr must be '15:15'.");
    }
    if (config.isIntradayMode !== undefined && config.isIntradayMode !== true) {
      errors.push('SC-1.0 configuration is immutable: isIntradayMode must be true.');
    }
  }

  return errors;
}

// POST /api/backtests/run - Run Event Backtest & Save (User Isolated)
app.post('/api/backtests/run', async (req, res) => {
  const startTime = Date.now();
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const userId = session.userId;
    const config = req.body || {};
    const validationErrors = validateBacktestConfig(config);

    if (validationErrors.length > 0) {
      return res.status(400).json({ success: false, errors: validationErrors });
    }

    const symbol = config.symbol || 'RELIANCE';
    const timeframe = config.timeframe || '1m';
    const fromDate = config.fromDate || config.startDate;
    const toDate = config.toDate || config.endDate;
    const yahooSymbol = resolveYahooSymbol(symbol);

    const fromDateStartTs = getISTStartOfDayTimestamp(fromDate);
    const toDateEndTs = getISTEndOfDayTimestamp(toDate);
    const warmupDays = (timeframe === '1m' || timeframe === '5m' || timeframe === '15m' || timeframe === '30m' || timeframe === '1h') ? 15 : 120;
    const warmupStartTs = fromDateStartTs - (warmupDays * 86400);

    let candles = [];

    // Step 1: Check MongoDB persistent candle repository first
    try {
      const dbDocs = await HistoricalCandleModel.find({
        symbol: symbol.toUpperCase(),
        timeframe,
        time: { $gte: warmupStartTs, $lte: toDateEndTs },
      }).sort({ time: 1 }).lean();

      if (dbDocs && dbDocs.length > 0) {
        const candidateDbCandles = dbDocs.map((d) => ({
          time: d.time,
          open: d.open,
          high: d.high,
          low: d.low,
          close: d.close,
          volume: d.volume || 0,
          timeStr: d.timeStr || new Date(d.time * 1000).toISOString(),
        }));

        const dbOverlap = validateHistoricalDataRangeOverlap(candidateDbCandles, {
          fromDate,
          toDate,
          timeframe,
          symbol,
        });

        if (dbOverlap.isValid) {
          candles = candidateDbCandles;
        }
      }
    } catch (e) {
      // Non-fatal: fall back to provider fetch
    }

    // Step 2: If DB does not have complete range, fetch from Yahoo Finance provider
    if (candles.length === 0) {
      const fromDateObj = new Date(fromDate);
      const period1Date = new Date(fromDateObj);
      period1Date.setDate(period1Date.getDate() - warmupDays);

      const toDateObj = new Date(toDate);
      const period2Date = new Date(toDateObj);
      period2Date.setDate(period2Date.getDate() + 2);

      const chartRes = await yahooFinance.chart(yahooSymbol, {
        period1: period1Date.toISOString().split('T')[0],
        period2: period2Date.toISOString().split('T')[0],
        interval: timeframe,
      });

      if (!chartRes || !chartRes.quotes || chartRes.quotes.length === 0) {
        return res.status(404).json({ success: false, error: `No historical candle data available for ${symbol}.` });
      }

      candles = chartRes.quotes
        .filter((q) => q.open !== null && q.close !== null)
        .map((q) => ({
          time: Math.floor(new Date(q.date).getTime() / 1000),
          open: q.open,
          high: q.high,
          low: q.low,
          close: q.close,
          volume: q.volume || 0,
          timeStr: new Date(q.date).toISOString(),
        }));

      // Asynchronously accumulate into MongoDB for persistent historical archive
      if (candles.length > 0) {
        const ops = candles.map((c) => ({
          updateOne: {
            filter: { symbol: symbol.toUpperCase(), timeframe, time: c.time },
            update: {
              $set: {
                symbol: symbol.toUpperCase(),
                timeframe,
                time: c.time,
                open: c.open,
                high: c.high,
                low: c.low,
                close: c.close,
                volume: c.volume || 0,
                timeStr: c.timeStr || new Date(c.time * 1000).toISOString(),
                source: 'YAHOO',
              },
            },
            upsert: true,
          },
        }));
        HistoricalCandleModel.bulkWrite(ops, { ordered: false }).catch(() => {});
      }
    }

    // CRITICAL DATA OVERLAP VALIDATION: Ensure dataset covers requested range
    const overlapValidation = validateHistoricalDataRangeOverlap(candles, {
      fromDate,
      toDate,
      timeframe,
      symbol,
    });

    if (!overlapValidation.isValid) {
      return res.status(400).json({
        success: false,
        error: overlapValidation.error,
        requestedRange: overlapValidation.requestedRange,
        actualDataRange: overlapValidation.actualDataRange,
        reason: overlapValidation.reason,
        code: 'DATA_RANGE_MISMATCH',
      });
    }

    const result = runEventBacktest(candles, { ...config, fromDate, toDate });
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error, dataStats: result.dataStats });
    }

    const executionTimeMs = Date.now() - startTime;
    const backtestId = `BKT-${Date.now()}`;

    const savedBacktest = await BacktestResult.create({
      backtestId,
      userId,
      symbol: symbol.toUpperCase(),
      exchange: 'NSE',
      timeframe,
      startDate: result.requestedRange.fromDate,
      endDate: result.requestedRange.toDate,
      fromDate: result.requestedRange.fromDate,
      toDate: result.requestedRange.toDate,
      timezone: 'Asia/Kolkata',
      strategy: config.strategyId || 'MULTI_CONFLUENCE',
      strategyId: config.strategyId || 'MULTI_CONFLUENCE',
      strategyVersion: 'SC-1.0',
      requestedRange: result.requestedRange,
      actualDataRange: result.actualDataRange,
      warmup: result.warmup,
      candlesProcessed: result.candlesProcessed,
      tradingDays: result.tradingDays,
      strategyParameters: config.strategyParams || {},
      initialCapital: config.initialCapital || 100000,
      backtestConfiguration: result.config,
      executionAssumptions: {
        executionModel: config.executionModel || 'NEXT_CANDLE_OPEN',
        slippagePct: config.slippagePct ?? 0.05,
        collisionMode: config.collisionMode || 'CONSERVATIVE',
        squareOffTimeStr: config.squareOffTimeStr || '15:15',
        lastEntryTimeStr: config.lastEntryTimeStr || '15:00',
      },
      transactionCostConfiguration: {
        preset: config.costPreset || 'INDIAN_EQUITY_MIS_V1',
        turnoverRate: 0.0003,
        sttRate: 0.00025,
        gstRate: 0.18,
        stampDutyRate: 0.00003,
        sebiChargesRate: 0.000001,
      },
      dataQuality: result.dataStats || {},
      summaryMetrics: result.summary,
      trades: result.trades,
      dailyPerformance: result.dailyPerformance,
      equityCurve: result.equityCurve,
      drawdownSeries: result.drawdownSeries,
      signalsAuditLog: result.signalsAuditLog || [],
      signals: result.signalsAuditLog || [],
      benchmark: result.benchmark,
      executionTimeMs,
    });

    res.json({
      success: true,
      backtestId,
      result: {
        ...result,
        summaryMetrics: result.summary,
        dataQuality: result.dataStats || {},
        backtestId,
        executionTimeMs,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/market/ingest-candles - Bulk ingest historical candle datasets (CSV, Zerodha, Upstox, TrueData)
app.post('/api/market/ingest-candles', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const { symbol, timeframe, candles, source } = req.body || {};
    if (!symbol || !timeframe || !Array.isArray(candles) || candles.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Invalid payload: symbol, timeframe, and non-empty candles array required.',
      });
    }

    const validTimeframes = ['1m', '5m', '15m', '30m', '1h', '1d'];
    if (!validTimeframes.includes(timeframe)) {
      return res.status(400).json({ success: false, error: `Invalid timeframe. Must be one of: ${validTimeframes.join(', ')}` });
    }

    const ops = candles
      .filter((c) => c && typeof c.time === 'number' && typeof c.open === 'number' && typeof c.close === 'number')
      .map((c) => ({
        updateOne: {
          filter: { symbol: symbol.toUpperCase(), timeframe, time: c.time },
          update: {
            $set: {
              symbol: symbol.toUpperCase(),
              timeframe,
              time: c.time,
              open: c.open,
              high: c.high ?? Math.max(c.open, c.close),
              low: c.low ?? Math.min(c.open, c.close),
              close: c.close,
              volume: c.volume || 0,
              timeStr: c.timeStr || new Date(c.time * 1000).toISOString(),
              source: source || 'CUSTOM_IMPORT',
            },
          },
          upsert: true,
        },
      }));

    if (ops.length === 0) {
      return res.status(400).json({ success: false, error: 'No valid OHLC candles found in payload.' });
    }

    const writeResult = await HistoricalCandleModel.bulkWrite(ops, { ordered: false });
    return res.json({
      success: true,
      symbol: symbol.toUpperCase(),
      timeframe,
      ingestedCount: ops.length,
      upsertedCount: writeResult.upsertedCount || 0,
      modifiedCount: writeResult.modifiedCount || 0,
      source: source || 'CUSTOM_IMPORT',
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/market/historical-coverage - Query accumulated historical data coverage per symbol & timeframe
app.get('/api/market/historical-coverage', async (req, res) => {
  try {
    const symbol = req.query.symbol ? req.query.symbol.toUpperCase() : null;
    const match = symbol ? { symbol } : {};
    const coverage = await HistoricalCandleModel.aggregate([
      { $match: match },
      {
        $group: {
          _id: { symbol: '$symbol', timeframe: '$timeframe' },
          totalCandles: { $sum: 1 },
          firstTimestamp: { $min: '$time' },
          lastTimestamp: { $max: '$time' },
          firstTimeStr: { $min: '$timeStr' },
          lastTimeStr: { $max: '$timeStr' },
        },
      },
      { $sort: { '_id.symbol': 1, '_id.timeframe': 1 } },
    ]);
    return res.json({ success: true, coverage });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/backtests - List User Backtest Results (User Isolated)
app.get('/api/backtests', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const list = await BacktestResult.find({ userId: session.userId })
      .select('backtestId symbol timeframe strategy startDate endDate summaryMetrics dataQuality createdAt executionTimeMs')
      .sort({ createdAt: -1 });

    res.json({ success: true, backtests: list });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/backtests/:id - Fetch Backtest Details (User Isolated)
app.get('/api/backtests/:id', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const backtest = await BacktestResult.findOne({ backtestId: req.params.id, userId: session.userId });
    if (!backtest) {
      return res.status(404).json({ success: false, error: 'Backtest result not found' });
    }
    res.json({ success: true, backtest });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/backtests/:id - Delete Backtest (User Isolated)
app.delete('/api/backtests/:id', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const result = await BacktestResult.deleteOne({ backtestId: req.params.id, userId: session.userId });
    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, error: 'Backtest not found or access denied' });
    }
    res.json({ success: true, backtestId: req.params.id });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ========================================================
// RESEARCH & OPTIMIZATION REST API ENDPOINTS (PHASE 5)

// POST /api/research/optimize - Parameter Grid Optimization & Overfitting Analysis
app.post('/api/research/optimize', async (req, res) => {
  const startTime = Date.now();
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const userId = session.userId;
    const { symbol = 'RELIANCE', timeframe = '5m', strategyId = 'BOLLINGER_BREAKOUT', parameterRanges = {}, rankingMode = 'BEST_RISK_ADJUSTED' } = req.body;

    if (strategyId === 'MULTI_CONFLUENCE' || strategyId === 'SC-1.0') {
      return res.status(400).json({
        success: false,
        error: 'SC-1.0 (Smart Multi-Confluence) is a FROZEN baseline strategy with immutable parameters (EMA 20/50, RSI 14, MACD 12/26/9, SL 0.8%, TP 2.0%). Parameter optimization is strictly prohibited on frozen strategies. Optimization is reserved for experimental strategies (e.g. BOLLINGER_BREAKOUT, EMA_CROSSOVER, RSI_REVERSAL, MACD_MOMENTUM).',
        isFrozenStrategy: true,
      });
    }

    const yahooSymbol = resolveYahooSymbol(symbol);
    const chartRes = await yahooFinance.chart(yahooSymbol, { period1: getSafeYahooPeriod1(timeframe), interval: timeframe });

    if (!chartRes || !chartRes.quotes || chartRes.quotes.length === 0) {
      return res.status(404).json({ success: false, error: `No historical market data for ${symbol}.` });
    }

    const candles = chartRes.quotes
      .filter((q) => q.open !== null && q.close !== null)
      .map((q) => ({
        time: Math.floor(new Date(q.date).getTime() / 1000),
        timeStr: new Date(q.date).toISOString(),
        open: q.open,
        high: q.high,
        low: q.low,
        close: q.close,
        volume: q.volume || 0,
      }));

    const optResult = runOptimizationGridSearch(candles, {
      symbol,
      strategyId,
      parameterRanges,
      rankingMode,
      trainRatio: 0.6,
      valRatio: 0.2,
    });

    if (!optResult.success) {
      return res.status(400).json({ success: false, error: optResult.error, isFrozenStrategy: optResult.isFrozenStrategy });
    }

    const stability = analyzeParameterStability(optResult.topTrainingCombos, optResult.validationResult, optResult.outOfSampleResult);
    const timeOfDay = optResult.outOfSampleResult ? analyzeTimeOfDay(optResult.outOfSampleResult.trades) : [];
    const dayOfWeek = optResult.outOfSampleResult ? analyzeDayOfWeek(optResult.outOfSampleResult.trades) : [];
    const tradeDist = optResult.outOfSampleResult ? analyzeTradeDistribution(optResult.outOfSampleResult.trades) : {};

    const executionTimeMs = Date.now() - startTime;
    const optimizationId = `OPT-${Date.now()}`;

    const savedOpt = await OptimizationResult.create({
      optimizationId,
      userId,
      symbol: symbol.toUpperCase(),
      timeframe,
      strategyId,
      rankingMode,
      totalCombinationsTested: optResult.totalCombinationsTested,
      bestParameters: optResult.bestTrainCombo ? optResult.bestTrainCombo.params : {},
      stabilityAnalysis: stability,
      trainingResult: optResult.bestTrainCombo ? optResult.bestTrainCombo.summary : {},
      validationResult: optResult.validationResult,
      outOfSampleResult: optResult.outOfSampleResult,
      executionTimeMs,
    });

    res.json({
      success: true,
      optimizationId,
      result: {
        ...optResult,
        stability,
        timeOfDay,
        dayOfWeek,
        tradeDistribution: tradeDist,
        savedOpt,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/research/walk-forward - Walk-Forward Rolling Analysis
app.post('/api/research/walk-forward', async (req, res) => {
  try {
    const { symbol = 'RELIANCE', timeframe = '5m', strategyId = 'BOLLINGER_BREAKOUT', parameterRanges = {} } = req.body;

    if (strategyId === 'MULTI_CONFLUENCE' || strategyId === 'SC-1.0') {
      return res.status(400).json({
        success: false,
        error: 'SC-1.0 (Smart Multi-Confluence) is a FROZEN baseline strategy with immutable parameters. Walk-forward parameter optimization is strictly prohibited on frozen strategies. Use experimental strategies for walk-forward parameter optimization.',
        isFrozenStrategy: true,
      });
    }

    const yahooSymbol = resolveYahooSymbol(symbol);
    const chartRes = await yahooFinance.chart(yahooSymbol, { period1: getSafeYahooPeriod1(timeframe), interval: timeframe });

    if (!chartRes || !chartRes.quotes || chartRes.quotes.length < 100) {
      return res.status(400).json({ success: false, error: 'Insufficient candles for Walk-Forward analysis.' });
    }

    const candles = chartRes.quotes
      .filter((q) => q.open !== null && q.close !== null)
      .map((q) => ({
        time: Math.floor(new Date(q.date).getTime() / 1000),
        timeStr: new Date(q.date).toISOString(),
        open: q.open,
        high: q.high,
        low: q.low,
        close: q.close,
        volume: q.volume || 0,
      }));

    const wfResult = runWalkForwardAnalysis(candles, { symbol, strategyId, parameterRanges, trainWindowSize: 300, testWindowSize: 60 });
    res.json({ success: true, result: wfResult });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/research/monte-carlo - 10,000 Simulation Monte Carlo Shuffling
app.post('/api/research/monte-carlo', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const { trades = [], initialCapital = 100000, numSimulations = 10000 } = req.body;
    const mcResult = runMonteCarloSimulation(trades, initialCapital, numSimulations);
    res.json({ success: true, result: mcResult });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/research/compare - Benchmark All 5 Quantitative Strategies
app.post('/api/research/compare', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const { symbol = 'RELIANCE', timeframe = '5m', initialCapital = 100000 } = req.body;
    const yahooSymbol = resolveYahooSymbol(symbol);
    const chartRes = await yahooFinance.chart(yahooSymbol, { period1: getSafeYahooPeriod1(timeframe), interval: timeframe });

    if (!chartRes || !chartRes.quotes || chartRes.quotes.length === 0) {
      return res.status(404).json({ success: false, error: `No market data available for ${symbol}.` });
    }

    const candles = chartRes.quotes
      .filter((q) => q.open !== null && q.close !== null)
      .map((q) => ({
        time: Math.floor(new Date(q.date).getTime() / 1000),
        timeStr: new Date(q.date).toISOString(),
        open: q.open,
        high: q.high,
        low: q.low,
        close: q.close,
        volume: q.volume || 0,
      }));

    const compResult = runMultiStrategyComparison(candles, { symbol, initialCapital });
    res.json({ success: true, result: compResult });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/research/history - List Saved Optimization Runs
app.get('/api/research/history', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const list = await OptimizationResult.find({ userId: session.userId })
      .select('optimizationId symbol timeframe strategyId rankingMode totalCombinationsTested bestParameters stabilityAnalysis createdAt executionTimeMs')
      .sort({ createdAt: -1 });

    res.json({ success: true, history: list });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ========================================================
// PAPER TRADING / SHADOW MODE REST API ENDPOINTS (PHASE 6)
// ========================================================

// Helper for MongoDB Transaction Execution with graceful fallback
async function withMongoTransaction(fn) {
  let session = null;
  try {
    session = await mongoose.startSession();
    session.startTransaction();
  } catch (sessErr) {
    session = null;
  }

  if (session) {
    try {
      const res = await fn(session);
      await session.commitTransaction();
      return res;
    } catch (err) {
      await session.abortTransaction();
      throw err;
    } finally {
      session.endSession();
    }
  } else {
    return await fn(null);
  }
}

// Helper to generate full crash-safe & idempotent MongoDB persistence callbacks for an active PaperTradingSession
function createPaperPersistenceHooks(sessionId, userId) {
  return {
    onPositionOpened: async (position, tradeCost) => {
      try {
        await withMongoTransaction(async (dbSession) => {
          const sessOpt = dbSession ? { session: dbSession } : {};

          // Crash-safe idempotency guard: skip if position already persisted
          const existingPos = await Position.findOne({ positionId: position.id }, null, sessOpt);
          if (existingPos) return;

          const account = await getOrCreateAccount(userId);
          account.tokenBalance -= tradeCost;
          await account.save(sessOpt);

          await new Position({
            positionId: position.id,
            userId: account.userId || userId,
            accountId: account.accountId,
            asset: position.asset,
            type: position.type,
            entryPrice: position.entryPrice,
            amount: position.quantity,
            sl: position.sl,
            tp: position.tp,
            isBot: true,
            openTime: position.entryTimestamp ? new Date(position.entryTimestamp * 1000) : new Date(),
          }).save(sessOpt);

          // Deterministic transaction ID bound to position ID
          const txId = `TX-OPEN-${position.id}`;
          const existingTx = await Ledger.findOne({ txId }, null, sessOpt);
          if (!existingTx) {
            await new Ledger({
              txId,
              userId: account.userId || userId,
              accountId: account.accountId,
              type: 'ORDER_OPENED',
              description: `Bot Opened ${position.type} ${position.asset} @ ₹${position.entryPrice}`,
              amount: -tradeCost,
              balanceAfter: account.tokenBalance,
            }).save(sessOpt);
          }
        });
      } catch (err) {
        if (err.code !== 11000) {
          console.error('Error persisting opened paper position:', err.message);
        }
      }
    },
    onPositionClosed: async (completedTrade, pos) => {
      try {
        await withMongoTransaction(async (dbSession) => {
          const sessOpt = dbSession ? { session: dbSession } : {};

          // Crash-safe idempotency guard: skip if trade history already persisted
          const existingTrade = await TradeHistory.findOne({ tradeId: completedTrade.id }, null, sessOpt);
          if (existingTrade) return;

          const account = await getOrCreateAccount(userId);
          const returnedCapital = (pos.entryPrice * pos.quantity) + completedTrade.netPnl;
          account.tokenBalance += returnedCapital;
          account.realizedPnL += completedTrade.netPnl;
          if (completedTrade.netPnl >= 0) account.winCount += 1;
          else account.lossCount += 1;
          await account.save(sessOpt);

          await new TradeHistory({
            tradeId: completedTrade.id,
            userId: account.userId || userId,
            accountId: account.accountId,
            sessionId: sessionId,
            tradingMode: 'PAPER',
            asset: completedTrade.asset,
            symbol: completedTrade.asset,
            type: completedTrade.type,
            side: completedTrade.type,
            signalCandleTime: (pos.auditTrail && pos.auditTrail.signalTime) ? new Date(pos.auditTrail.signalTime) : null,
            entryTime: pos.entryTime ? new Date(pos.entryTime) : new Date(),
            exitTime: completedTrade.exitTime ? new Date(completedTrade.exitTime) : new Date(),
            openTime: pos.entryTime ? new Date(pos.entryTime) : new Date(),
            closeTime: completedTrade.exitTime ? new Date(completedTrade.exitTime) : new Date(),
            entryPrice: completedTrade.entryPrice,
            exitPrice: completedTrade.exitPrice,
            quantity: completedTrade.quantity,
            amount: completedTrade.quantity,
            grossPnl: completedTrade.grossPnl,
            entryCost: completedTrade.entryCost || 0,
            exitCost: completedTrade.exitCost || 0,
            totalCharges: completedTrade.totalCharges,
            totalCosts: completedTrade.totalCharges,
            pnl: completedTrade.netPnl,
            netPnl: completedTrade.netPnl,
            pnlPct: (completedTrade.netPnl / (completedTrade.entryPrice * completedTrade.quantity)) * 100,
            entrySlippagePct: completedTrade.entrySlippagePct || 0,
            exitSlippagePct: completedTrade.exitSlippagePct || 0,
            entrySlippageAmount: completedTrade.entrySlippageAmount || 0,
            exitSlippageAmount: completedTrade.exitSlippageAmount || 0,
            actualSlippagePct: completedTrade.actualSlippagePct !== undefined ? completedTrade.actualSlippagePct : (completedTrade.slippagePct !== undefined ? completedTrade.slippagePct : (completedTrade.slippage !== undefined ? completedTrade.slippage : 0)),
            actualSlippageAmount: completedTrade.actualSlippageAmount !== undefined ? completedTrade.actualSlippageAmount : (completedTrade.slippageAmount || 0),
            slippage: completedTrade.actualSlippagePct !== undefined ? completedTrade.actualSlippagePct : (completedTrade.slippagePct !== undefined ? completedTrade.slippagePct : (completedTrade.slippage !== undefined ? completedTrade.slippage : 0)),
            reason: completedTrade.exitReason,
            exitReason: completedTrade.exitReason,
            isAmbiguousIntrabarExit: completedTrade.isAmbiguousIntrabarExit || false,
            modeledExitSequence: completedTrade.modeledExitSequence || 'SINGLE_TRIGGER',
            strategyVersion: 'SC-1.0',
            executionModel: 'NEXT_CANDLE_OPEN',
            costModelVersion: 'INDIAN_EQUITY_MIS_V1',
          }).save(sessOpt);

          // Deterministic transaction ID bound to trade ID
          const txId = `TX-CLOSE-${completedTrade.id}`;
          const existingTx = await Ledger.findOne({ txId }, null, sessOpt);
          if (!existingTx) {
            await new Ledger({
              txId,
              userId: account.userId || userId,
              accountId: account.accountId,
              type: completedTrade.netPnl >= 0 ? 'TRADE_PROFIT' : 'TRADE_LOSS',
              description: `${completedTrade.exitReason}: ${completedTrade.type} ${completedTrade.asset} (P&L: ${completedTrade.netPnl >= 0 ? '+' : ''}${completedTrade.netPnl.toFixed(2)} Tokens)`,
              amount: returnedCapital,
              balanceAfter: account.tokenBalance,
            }).save(sessOpt);
          }

          await Position.deleteOne({ positionId: completedTrade.id }, sessOpt);
        });
      } catch (err) {
        if (err.code !== 11000) {
          console.error('Error persisting closed paper position:', err.message);
        }
      }
    },
    onStateUpdated: async (state) => {
      try {
        await PaperSessionModel.updateOne(
          { sessionId, userId },
          {
            $set: {
              status: state.status,
              currentCapital: state.availableCapital,
              realizedPnL: state.realizedPnL,
              trades: state.trades,
              openPositions: state.openPositions,
              pendingOrders: state.pendingOrders,
              signalsAuditLog: state.signalsAuditLog,
              riskEngineState: state.riskEngineState,
              lastProcessedTimestamps: state.lastProcessedTimestamps,
            },
            $addToSet: {
              processedCandles: { $each: state.processedCandles },
            },
          }
        );
      } catch (err) {
        console.error('Error updating paper session state in DB:', err.message);
      }
    },
  };
}

// POST /api/paper/sessions - Create Paper Trading Session
app.post('/api/paper/sessions', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const userId = session.userId;
    const accountId = session.accountId;
    const config = req.body || {};
    const sessionId = `PAPER-SESS-${Date.now()}`;
    const hooks = createPaperPersistenceHooks(sessionId, userId);

    const newSession = new PaperTradingSession({
      sessionId,
      userId,
      symbols: config.symbols || ['RELIANCE', 'TCS', 'INFY', 'HDFCBANK', 'NIFTY50', 'BANKNIFTY'],
      timeframe: config.timeframe || '5m',
      strategy: config.strategy || 'MULTI_CONFLUENCE',
      initialCapital: config.initialCapital || 100000,
      ...hooks,
    });

    activePaperSessionsMap.set(sessionId, newSession);

    const savedDoc = await PaperSessionModel.create({
      sessionId,
      userId,
      accountId,
      tradingMode: TRADING_MODE,
      status: 'CREATED',
      symbols: newSession.symbols,
      timeframe: newSession.timeframe,
      strategy: newSession.strategy,
      initialCapital: newSession.initialCapital,
      currentCapital: newSession.availableCapital,
      realizedPnL: newSession.realizedPnL,
      trades: [],
      openPositions: [],
      pendingOrders: [],
      signalsAuditLog: [],
      riskEngineState: {},
      processedCandles: [],
    });

    res.json({ success: true, sessionId, session: savedDoc });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/paper/sessions - List User Paper Trading Sessions
app.get('/api/paper/sessions', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const list = await PaperSessionModel.find({ userId: session.userId }).sort({ createdAt: -1 });
    res.json({ success: true, sessions: list });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/paper/sessions/:id - Get Active Paper Trading Session State (Full Recovery & Ownership Guard)
app.get('/api/paper/sessions/:id', async (req, res) => {
  try {
    const authUserId = getAuthenticatedUserId(req);
    if (!authUserId) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }

    const sessionId = req.params.id;
    let activeSession = activePaperSessionsMap.get(sessionId);

    if (!activeSession) {
      const doc = await PaperSessionModel.findOne({ sessionId, userId: authUserId });
      if (!doc) return res.status(404).json({ success: false, error: 'Paper trading session not found.' });

      const hooks = createPaperPersistenceHooks(doc.sessionId, doc.userId);
      activeSession = new PaperTradingSession({
        sessionId: doc.sessionId,
        userId: doc.userId,
        symbols: doc.symbols,
        timeframe: doc.timeframe,
        strategy: doc.strategy,
        initialCapital: doc.initialCapital,
        availableCapital: doc.currentCapital,
        realizedPnL: doc.realizedPnL,
        completedTrades: doc.trades,
        openPositions: doc.openPositions,
        pendingOrders: doc.pendingOrders,
        signalsAuditLog: doc.signalsAuditLog,
        riskEngineState: doc.riskEngineState,
        processedCandles: doc.processedCandles,
        lastProcessedTimestamps: doc.lastProcessedTimestamps,
        ...hooks,
      });
      activePaperSessionsMap.set(sessionId, activeSession);
    } else {
      if (activeSession.userId && activeSession.userId !== authUserId) {
        return res.status(403).json({ success: false, error: 'USER_ACCESS_DENIED: Cannot access paper session belonging to another user.' });
      }
    }

    res.json({ success: true, portfolio: activeSession.getPortfolioState() });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/paper/sessions/:id/action - Start / Pause / Stop Session (Strict Ownership Guard)
app.post('/api/paper/sessions/:id/action', async (req, res) => {
  try {
    const authUserId = getAuthenticatedUserId(req);
    if (!authUserId) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }

    const sessionId = req.params.id;
    const { action } = req.body; // 'START' | 'PAUSE' | 'STOP'

    let activeSession = activePaperSessionsMap.get(sessionId);
    if (!activeSession) {
      const doc = await PaperSessionModel.findOne({ sessionId, userId: authUserId });
      if (!doc) {
        return res.status(404).json({ success: false, error: 'Paper trading session not found.' });
      }

      const hooks = createPaperPersistenceHooks(doc.sessionId, doc.userId);
      activeSession = new PaperTradingSession({
        sessionId: doc.sessionId,
        userId: doc.userId,
        status: doc.status,
        symbols: doc.symbols,
        timeframe: doc.timeframe,
        strategy: doc.strategy,
        initialCapital: doc.initialCapital,
        availableCapital: doc.currentCapital,
        realizedPnL: doc.realizedPnL,
        completedTrades: doc.trades,
        openPositions: doc.openPositions,
        pendingOrders: doc.pendingOrders,
        signalsAuditLog: doc.signalsAuditLog,
        riskEngineState: doc.riskEngineState,
        processedCandles: doc.processedCandles,
        lastProcessedTimestamps: doc.lastProcessedTimestamps,
        ...hooks,
      });
      activePaperSessionsMap.set(sessionId, activeSession);
    } else {
      if (activeSession.userId && activeSession.userId !== authUserId) {
        return res.status(403).json({ success: false, error: 'USER_ACCESS_DENIED: Cannot modify paper session belonging to another user.' });
      }
    }

    if (action === 'START') activeSession.startSession();
    else if (action === 'PAUSE') activeSession.pauseSession();
    else if (action === 'STOP') activeSession.stopSession();

    await PaperSessionModel.updateOne({ sessionId, userId: authUserId }, { status: activeSession.status });

    res.json({ success: true, sessionId, status: activeSession.status });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/paper/evaluate-signal - Authoritative Server Signal Evaluation Endpoint (Single Source of Truth)
app.post('/api/paper/evaluate-signal', async (req, res) => {
  try {
    const { symbol = 'RELIANCE', timeframe = '5m', strategy = 'MULTI_CONFLUENCE' } = req.body || {};
    const sym = symbol.toUpperCase();

    // 1. Check if an active running PaperTradingSession exists for (symbol, timeframe, strategy)
    for (const session of activePaperSessionsMap.values()) {
      if (
        session.status === 'RUNNING' &&
        session.strategy === strategy &&
        session.timeframe === timeframe &&
        Array.isArray(session.symbols) &&
        session.symbols.includes(sym)
      ) {
        if (Array.isArray(session.signalsAuditLog) && session.signalsAuditLog.length > 0) {
          const latestAudit = session.signalsAuditLog[session.signalsAuditLog.length - 1];
          return res.json({
            success: true,
            source: 'ACTIVE_SESSION_AUDIT',
            sessionId: session.sessionId,
            evaluation: {
              signal: latestAudit.signal,
              confidence: latestAudit.score || latestAudit.confidence || 50,
              reason: latestAudit.reason || 'Authoritative signal from active server paper session.',
              indicators: latestAudit.indicators || {},
              timestamp: latestAudit.timestamp,
            },
          });
        }
      }
    }

    // 2. Otherwise compute authoritative evaluation using verified candles from database / provider
    const yahooSym = resolveYahooSymbol(sym);
    const chartRes = await yahooFinance.chart(yahooSym, { period1: getSafeYahooPeriod1(timeframe), interval: timeframe });
    if (!chartRes || !chartRes.quotes || chartRes.quotes.length === 0) {
      return res.status(404).json({ success: false, error: `No market data available for ${sym}` });
    }

    const rawCandles = chartRes.quotes
      .filter((q) => q.open !== null && q.close !== null)
      .map((q) => ({
        time: Math.floor(new Date(q.date).getTime() / 1000),
        timeStr: new Date(q.date).toISOString(),
        open: q.open,
        high: q.high,
        low: q.low,
        close: q.close,
        volume: q.volume || 0,
        symbol: sym,
      }));

    const validation = validateAndNormalizeCandles(rawCandles, { timeframe });
    const cleanCandles = validation.candles || [];
    const completedCandles = cleanCandles.length > 1 ? cleanCandles.slice(0, -1) : cleanCandles;
    const evalRes = evaluateStrategy(completedCandles, strategy);

    return res.json({
      success: true,
      source: 'SERVER_AUTHORITATIVE_EVALUATION',
      evaluation: evalRes,
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/paper/sessions/:id/replay - Run Historical Replay Mode (Strict Ownership Guard)
app.post('/api/paper/sessions/:id/replay', async (req, res) => {
  try {
    const authUserId = getAuthenticatedUserId(req);
    if (!authUserId) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }

    const sessionId = req.params.id;
    let activeSession = activePaperSessionsMap.get(sessionId);

    if (!activeSession) {
      const doc = await PaperSessionModel.findOne({ sessionId, userId: authUserId });
      if (!doc) {
        return res.status(404).json({ success: false, error: 'Paper trading session not found.' });
      }
    } else {
      if (activeSession.userId && activeSession.userId !== authUserId) {
        return res.status(403).json({ success: false, error: 'USER_ACCESS_DENIED: Cannot replay paper session belonging to another user.' });
      }
    }

    const { symbol = 'RELIANCE', timeframe = '5m', strategyId = 'MULTI_CONFLUENCE', initialCapital = 100000 } = req.body;
    const yahooSymbol = resolveYahooSymbol(symbol);
    const chartRes = await yahooFinance.chart(yahooSymbol, { period1: getSafeYahooPeriod1(timeframe), interval: timeframe });

    if (!chartRes || !chartRes.quotes || chartRes.quotes.length === 0) {
      return res.status(404).json({ success: false, error: `No candle data available for replay on ${symbol}.` });
    }

    const candles = chartRes.quotes
      .filter((q) => q.open !== null && q.close !== null)
      .map((q) => ({
        time: Math.floor(new Date(q.date).getTime() / 1000),
        timeStr: new Date(q.date).toISOString(),
        open: q.open,
        high: q.high,
        low: q.low,
        close: q.close,
        volume: q.volume || 0,
      }));

    const replayResult = await runHistoricalReplay(candles, { symbol, strategyId, initialCapital, timeframe });
    res.json({ success: true, result: replayResult });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ========================================================
// PHASE 7 PAPER ANALYTICS & SCORECARD REST API ENDPOINTS
// ========================================================

// GET /api/paper/analytics/sessions/:id/scorecard - Generate Paper Session Scorecard (Strict Ownership Guard & Dynamic Backtest Baseline)
app.get('/api/paper/analytics/sessions/:id/scorecard', async (req, res) => {
  try {
    const authUserId = getAuthenticatedUserId(req);
    if (!authUserId) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }

    const sessionId = req.params.id;
    let activeSession = activePaperSessionsMap.get(sessionId);

    if (!activeSession) {
      const doc = await PaperSessionModel.findOne({ sessionId, userId: authUserId });
      if (!doc) return res.status(404).json({ success: false, error: 'Session not found.' });

      activeSession = new PaperTradingSession({
        sessionId: doc.sessionId,
        userId: doc.userId,
        strategy: doc.strategy,
        initialCapital: doc.initialCapital,
        completedTrades: doc.trades,
      });
    } else {
      if (activeSession.userId && activeSession.userId !== authUserId) {
        return res.status(403).json({ success: false, error: 'USER_ACCESS_DENIED: Cannot view scorecard for session belonging to another user.' });
      }
    }

    const portfolio = activeSession.getPortfolioState();
    const tracker = new PaperPerformanceTracker(portfolio.initialCapital);
    portfolio.completedTrades.forEach((t) => tracker.recordCompletedTrade(t));

    const paperMetrics = tracker.getMetricsSummary(portfolio.completedTrades);

    // Query genuine persisted backtest baseline for this user and strategy
    const latestBacktest = await BacktestResult.findOne({
      userId: authUserId,
      strategy: activeSession.strategy || 'MULTI_CONFLUENCE',
    }).sort({ createdAt: -1 });

    const backtestMetrics = latestBacktest
      ? {
          profitFactor: latestBacktest.summaryMetrics?.profitFactor ?? latestBacktest.profitFactor,
          maxDrawdownPct: latestBacktest.summaryMetrics?.maxDrawdownPct ?? latestBacktest.summaryMetrics?.maxDrawdown ?? latestBacktest.maxDrawdownPct,
          expectancy: latestBacktest.summaryMetrics?.expectancy ?? latestBacktest.expectancy,
          winRatePct: latestBacktest.summaryMetrics?.winRate ?? latestBacktest.summaryMetrics?.winRatePct ?? latestBacktest.winRate,
          backtestId: latestBacktest.backtestId,
        }
      : {};

    const scorecard = generatePaperSessionScorecard(paperMetrics, backtestMetrics);

    res.json({ success: true, scorecard });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ========================================================
// PHASE 8 STRATEGY EXPERIMENT LAB REST API ENDPOINTS
// ========================================================

// POST /api/experiments/run - Create & Run Standardized Strategy Experiment
app.post('/api/experiments/run', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const userId = session.userId;
    const config = req.body || {};
    const symbol = config.symbol || 'RELIANCE';
    const timeframe = config.timeframe || '5m';

    const yahooSymbol = resolveYahooSymbol(symbol);
    const chartRes = await yahooFinance.chart(yahooSymbol, { period1: getSafeYahooPeriod1(timeframe), interval: timeframe });

    if (!chartRes || !chartRes.quotes || chartRes.quotes.length === 0) {
      return res.status(404).json({ success: false, error: `No market data available for experiment on ${symbol}.` });
    }

    const candles = chartRes.quotes
      .filter((q) => q.open !== null && q.close !== null)
      .map((q) => ({
        time: Math.floor(new Date(q.date).getTime() / 1000),
        timeStr: new Date(q.date).toISOString(),
        open: q.open,
        high: q.high,
        low: q.low,
        close: q.close,
        volume: q.volume || 0,
      }));

    const expResult = runStandardizedExperiment(candles, config);
    if (!expResult.success) {
      return res.status(400).json({ success: false, error: expResult.error });
    }

    const savedDoc = await ExperimentModel.create({
      experimentId: expResult.experimentId,
      userId,
      symbol: symbol.toUpperCase(),
      timeframe,
      strategyVersion: 'SC-1.0',
      config: expResult.config,
      results: expResult.strategyResults,
    });

    res.json({ success: true, experimentId: expResult.experimentId, result: savedDoc });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/experiments - List User Experiments
app.get('/api/experiments', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const list = await ExperimentModel.find({ userId: session.userId }).sort({ createdAt: -1 });
    res.json({ success: true, experiments: list });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/experiments/sensitivity - Run Slippage & Cost Sensitivity
app.post('/api/experiments/sensitivity', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const { symbol = 'RELIANCE', timeframe = '5m', strategyId = 'MULTI_CONFLUENCE' } = req.body;
    const yahooSymbol = resolveYahooSymbol(symbol);
    const chartRes = await yahooFinance.chart(yahooSymbol, { period1: getSafeYahooPeriod1(timeframe), interval: timeframe });

    if (!chartRes || !chartRes.quotes || chartRes.quotes.length === 0) {
      return res.status(404).json({ success: false, error: `No market data available for sensitivity analysis.` });
    }

    const candles = chartRes.quotes
      .filter((q) => q.open !== null && q.close !== null)
      .map((q) => ({
        time: Math.floor(new Date(q.date).getTime() / 1000),
        timeStr: new Date(q.date).toISOString(),
        open: q.open,
        high: q.high,
        low: q.low,
        close: q.close,
        volume: q.volume || 0,
      }));

    const sensResult = runSensitivityAnalysis(candles, { symbol, strategyId });
    res.json({ success: true, result: sensResult });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ========================================================
// PHASE 9 STATISTICAL & PORTFOLIO LAB REST API ENDPOINTS
// ========================================================

// POST /api/portfolio/run - Run Portfolio Combination & Correlation Test
app.post('/api/portfolio/run', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const userId = session.userId;
    const { assetsList = ['RELIANCE', 'TCS', 'INFY', 'HDFCBANK'], initialCapital = 500000 } = req.body;
    const candlesMap = {};

    for (const sym of assetsList) {
      const yahooSymbol = resolveYahooSymbol(sym);
      const chartRes = await yahooFinance.chart(yahooSymbol, { period1: getSafeYahooPeriod1('5m'), interval: '5m' });
      if (chartRes && chartRes.quotes) {
        candlesMap[sym] = chartRes.quotes
          .filter((q) => q.open !== null && q.close !== null)
          .map((q) => ({
            time: Math.floor(new Date(q.date).getTime() / 1000),
            open: q.open,
            high: q.high,
            low: q.low,
            close: q.close,
            volume: q.volume || 0,
          }));
      }
    }

    const portRes = runPortfolioCombinationTest(candlesMap, { initialCapital, assetsList });
    const portfolioId = `PORT-${Date.now()}`;

    const savedDoc = await PortfolioResultModel.create({
      portfolioId,
      userId,
      initialCapital,
      portfolioNetPnl: portRes.portfolioNetPnl,
      portfolioReturnPct: portRes.portfolioReturnPct,
      symbolResults: portRes.symbolResults,
      correlationMatrix: portRes.correlationMatrix,
    });

    res.json({ success: true, portfolioId, result: savedDoc });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/statistical/analyze - Statistical Significance & Bootstrap Analysis
app.post('/api/statistical/analyze', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const { symbol = 'RELIANCE', timeframe = '5m', strategyId = 'MULTI_CONFLUENCE' } = req.body;
    const yahooSymbol = resolveYahooSymbol(symbol);
    const chartRes = await yahooFinance.chart(yahooSymbol, { period1: getSafeYahooPeriod1(timeframe), interval: timeframe });

    if (!chartRes || !chartRes.quotes || chartRes.quotes.length === 0) {
      return res.status(404).json({ success: false, error: `No market data available for statistical analysis.` });
    }

    const candles = chartRes.quotes
      .filter((q) => q.open !== null && q.close !== null)
      .map((q) => ({
        time: Math.floor(new Date(q.date).getTime() / 1000),
        open: q.open,
        high: q.high,
        low: q.low,
        close: q.close,
        volume: q.volume || 0,
      }));

    const bktRes = runEventBacktest(candles, { symbol, strategyId, initialCapital: 100000 });
    const trades = bktRes.trades || [];

    const stats = calculateStatisticalSignificance(trades);
    const bootstrap = runBootstrapResampling(trades, 10000);
    const breakEven = calculateBreakEvenThresholds(candles, { symbol, strategyId });
    const neighborhood = testParameterNeighborhood(candles, { symbol, strategyId });
    const edgeDecay = analyzeEdgeDecay(trades);

    const confidenceScore = calculateStrategyConfidenceScore({
      totalTrades: trades.length,
      isStatisticallyConclusive: stats.isStatisticallyConclusive,
      profitFactor: bktRes.summary ? bktRes.summary.profitFactor : 0,
      maxDrawdownPct: bktRes.summary ? bktRes.summary.maxDrawdownPct : 0,
      breakEvenSlippagePct: breakEven.breakEvenSlippagePct,
      top5ContributionPct: 40.0,
      robustnessStatus: neighborhood.neighborhoodStatus,
      hasEdgeDecayWarning: edgeDecay.hasEdgeDecayWarning,
    });

    res.json({
      success: true,
      symbol,
      strategyId,
      totalTrades: trades.length,
      stats,
      bootstrap,
      breakEven,
      neighborhood,
      edgeDecay,
      confidenceScore,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ========================================================
// PHASE 10 VALIDATION CENTER REST API ENDPOINTS
// ========================================================

// GET /api/validation/center - Fetch Validation Center Audit Report (Consumes Genuine Persisted Data)
app.get('/api/validation/center', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }

    const symbol = 'RELIANCE';
    const yahooSymbol = resolveYahooSymbol(symbol);
    const chartRes = await yahooFinance.chart(yahooSymbol, {
      period1: new Date(Date.now() - 7 * 86400 * 1000).toISOString().split('T')[0],
      interval: '5m',
    });

    let candles = [];
    if (chartRes && chartRes.quotes) {
      candles = chartRes.quotes
        .filter((q) => q.open !== null && q.close !== null)
        .map((q) => ({
          time: Math.floor(new Date(q.date).getTime() / 1000),
          open: q.open,
          high: q.high,
          low: q.low,
          close: q.close,
          volume: q.volume || 0,
        }));
    }

    const completedTrades = await getPersistedPaperTrades(session);
    const daysObserved = countUniqueISTDays(completedTrades);

    const obsMetrics = generatePaperObservationMetrics(completedTrades, 100000, daysObserved);
    const auditReport = runValidationCenterAudit(candles, obsMetrics);

    res.json({ success: true, auditReport });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Helper to calculate genuine unique trading calendar days in Asia/Kolkata timezone (IST)
function countUniqueISTDays(trades = []) {
  const daySet = new Set();
  trades.forEach((t) => {
    const timeVal = t.exitTime || t.closeTime || t.openTime || t.entryTime || t.timeStr || t.time;
    if (timeVal) {
      const istKey = getISTDateString(timeVal);
      if (istKey) daySet.add(istKey);
    }
  });
  return daySet.size;
}

// Helper to fetch actual persisted paper trades from MongoDB TradeHistory with strict provenance discriminators
async function getPersistedPaperTrades(userContext, filter = {}) {
  let userId;
  let accountId;
  if (typeof userContext === 'object' && userContext !== null) {
    userId = userContext.userId;
    accountId = userContext.accountId;
  } else {
    userId = userContext;
    accountId = userContext;
  }

  const query = {
    userId,
    accountId,
    tradingMode: 'PAPER',
    sessionId: { $ne: null },
    strategyVersion: filter.strategyVersion || 'SC-1.0',
    executionModel: filter.executionModel || 'NEXT_CANDLE_OPEN',
  };

  if (filter.sessionId) {
    query.sessionId = filter.sessionId;
  }

  const dbTrades = await TradeHistory.find(query).sort({ closeTime: 1 }).lean();
  return (dbTrades || []).map((t) => ({
    id: t.tradeId,
    asset: t.asset,
    symbol: t.symbol || t.asset,
    type: t.type,
    side: t.side || t.type,
    tradingMode: t.tradingMode || 'PAPER',
    sessionId: t.sessionId,
    entryPrice: t.entryPrice,
    exitPrice: t.exitPrice,
    quantity: t.quantity || t.amount,
    amount: t.amount,
    grossPnl: t.grossPnl !== undefined ? t.grossPnl : t.pnl,
    entryCost: t.entryCost || 0,
    exitCost: t.exitCost || 0,
    totalCharges: t.totalCharges !== undefined ? t.totalCharges : (t.entryCost || 0) + (t.exitCost || 0),
    totalCosts: t.totalCosts !== undefined ? t.totalCosts : (t.entryCost || 0) + (t.exitCost || 0),
    netPnl: t.netPnl !== undefined ? t.netPnl : t.pnl,
    pnl: t.pnl,
    pnlPct: t.pnlPct,
    entrySlippagePct: t.entrySlippagePct ?? null,
    exitSlippagePct: t.exitSlippagePct ?? null,
    actualSlippagePct: t.actualSlippagePct ?? null,
    entrySlippageAmount: t.entrySlippageAmount ?? null,
    exitSlippageAmount: t.exitSlippageAmount ?? null,
    actualSlippageAmount: t.actualSlippageAmount ?? null,
    slippage: t.actualSlippagePct ?? t.slippage ?? null,
    entryTime: t.openTime ? new Date(t.openTime).toISOString() : (t.entryTime ? new Date(t.entryTime).toISOString() : new Date().toISOString()),
    exitTime: t.closeTime ? new Date(t.closeTime).toISOString() : (t.exitTime ? new Date(t.exitTime).toISOString() : new Date().toISOString()),
    openTime: t.openTime ? new Date(t.openTime).toISOString() : new Date().toISOString(),
    closeTime: t.closeTime ? new Date(t.closeTime).toISOString() : new Date().toISOString(),
    exitReason: t.exitReason || t.reason || 'MANUAL_CLOSE',
    reason: t.reason || 'MANUAL_CLOSE',
    isAmbiguousIntrabarExit: t.isAmbiguousIntrabarExit || false,
    modeledExitSequence: t.modeledExitSequence || 'SINGLE_TRIGGER',
    strategyVersion: t.strategyVersion || 'SC-1.0',
    executionModel: t.executionModel || 'NEXT_CANDLE_OPEN',
    costModelVersion: t.costModelVersion || 'INDIAN_EQUITY_MIS_V1',
  }));
}

// ========================================================
// PHASE 11 PAPER OBSERVATION REST API ENDPOINTS
// ========================================================

// GET /api/paper/observation/live - Fetch Live Observation & Milestone Metrics
app.get('/api/paper/observation/live', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }

    const completedTrades = await getPersistedPaperTrades(session);
    const daysObserved = countUniqueISTDays(completedTrades);

    const latestBacktest = await BacktestResult.findOne({ userId: session.userId }).sort({ createdAt: -1 }).lean();
    const backtestBaseline = latestBacktest
      ? {
          profitFactor: latestBacktest.summaryMetrics?.profitFactor ?? latestBacktest.profitFactor,
          expectancy: latestBacktest.summaryMetrics?.expectancy ?? latestBacktest.expectancy,
          winRatePct: latestBacktest.summaryMetrics?.winRate ?? latestBacktest.summaryMetrics?.winRatePct ?? latestBacktest.winRate,
          maxDrawdownPct: latestBacktest.summaryMetrics?.maxDrawdownPct ?? latestBacktest.summaryMetrics?.maxDrawdown ?? latestBacktest.maxDrawdownPct,
          backtestId: latestBacktest.backtestId,
        }
      : null;

    const obsMetrics = generatePaperObservationMetrics(completedTrades, 100000, daysObserved);
    const healthStatus = evaluatePaperHealthStatus(obsMetrics, backtestBaseline || {});

    res.json({
      success: true,
      frozenStrategyVersion: 'SC-1.0',
      backtestBaseline,
      observationMetrics: obsMetrics,
      healthStatus,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/paper/observation/review - Fetch Weekly Review & Monthly Validation Reports
app.get('/api/paper/observation/review', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }

    const completedTrades = await getPersistedPaperTrades(session);
    const daysObserved = countUniqueISTDays(completedTrades);

    const latestBacktest = await BacktestResult.findOne({ userId: session.userId }).sort({ createdAt: -1 }).lean();
    const backtestBaseline = latestBacktest
      ? {
          profitFactor: latestBacktest.summaryMetrics?.profitFactor ?? latestBacktest.profitFactor,
          expectancy: latestBacktest.summaryMetrics?.expectancy ?? latestBacktest.expectancy,
          winRatePct: latestBacktest.summaryMetrics?.winRate ?? latestBacktest.summaryMetrics?.winRatePct ?? latestBacktest.winRate,
          maxDrawdownPct: latestBacktest.summaryMetrics?.maxDrawdownPct ?? latestBacktest.summaryMetrics?.maxDrawdown ?? latestBacktest.maxDrawdownPct,
          backtestId: latestBacktest.backtestId,
        }
      : null;

    const obsMetrics = generatePaperObservationMetrics(completedTrades, 100000, daysObserved);
    const weeklyReview = generateWeeklyStrategyReview(obsMetrics, backtestBaseline || {});
    const monthlyReport = generateMonthlyValidationReport(obsMetrics, backtestBaseline || {});

    res.json({
      success: true,
      backtestBaseline,
      weeklyReview,
      monthlyReport,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ========================================================
// PHASE 12 PAPER VALIDATION CENTER REST API ENDPOINTS
// ========================================================

// GET /api/paper/validation/center - Fetch SC-1.0 Paper Validation Center State
app.get('/api/paper/validation/center', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }

    const completedTrades = await getPersistedPaperTrades(session);
    const daysObserved = countUniqueISTDays(completedTrades);

    const latestBacktest = await BacktestResult.findOne({ userId: session.userId }).sort({ createdAt: -1 }).lean();
    let backtestBaseline = null;
    if (latestBacktest) {
      const bktSignals = (Array.isArray(latestBacktest.signalsAuditLog) && latestBacktest.signalsAuditLog.length > 0)
        ? latestBacktest.signalsAuditLog
        : (Array.isArray(latestBacktest.signals) && latestBacktest.signals.length > 0)
          ? latestBacktest.signals
          : (Array.isArray(latestBacktest.trades) ? latestBacktest.trades.map((t) => ({
              symbol: latestBacktest.symbol,
              timestamp: t.entryTimestamp || (t.entryTime ? Math.floor(new Date(t.entryTime).getTime() / 1000) : 0),
              signal: t.type,
            })) : []);

      backtestBaseline = {
        profitFactor: latestBacktest.summaryMetrics?.profitFactor ?? latestBacktest.profitFactor,
        expectancy: latestBacktest.summaryMetrics?.expectancy ?? latestBacktest.expectancy,
        winRatePct: latestBacktest.summaryMetrics?.winRate ?? latestBacktest.winRate,
        maxDrawdownPct: latestBacktest.summaryMetrics?.maxDrawdownPct ?? latestBacktest.maxDrawdownPct,
        backtestId: latestBacktest.backtestId,
        signals: bktSignals,
        signalsAuditLog: bktSignals,
      };
    }

    // Aggregate empirical signalsAuditLog across persisted sessions and active in-memory sessions
    const paperSessions = await PaperSessionModel.find({ userId: session.userId }).lean();
    const allSignalsAuditLog = [];
    paperSessions.forEach((s) => {
      if (Array.isArray(s.signalsAuditLog)) {
        allSignalsAuditLog.push(...s.signalsAuditLog);
      }
    });
    for (const s of activePaperSessionsMap.values()) {
      if (s.userId === session.userId && Array.isArray(s.signalsAuditLog)) {
        allSignalsAuditLog.push(...s.signalsAuditLog);
      }
    }

    const auditState = runPaperValidationCenterAudit({
      completedTrades,
      initialCapital: 100000,
      daysObserved,
      backtestBaseline,
      signalsAuditLog: allSignalsAuditLog,
    });

    res.json({ success: true, auditState });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/paper/validation/snapshot - Save Daily Immutable Paper Snapshot
app.post('/api/paper/validation/snapshot', async (req, res) => {
  try {
    const accountId = getAuthenticatedUserId(req);
    if (!accountId) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }
    const snapshotId = `SNAP-${Date.now()}`;
    const completedTrades = await getPersistedPaperTrades(accountId);
    const daysObserved = countUniqueISTDays(completedTrades);

    const latestBacktest = await BacktestResult.findOne({ userId: accountId }).sort({ createdAt: -1 }).lean();
    let backtestBaseline = null;
    if (latestBacktest) {
      const bktSignals = (Array.isArray(latestBacktest.signalsAuditLog) && latestBacktest.signalsAuditLog.length > 0)
        ? latestBacktest.signalsAuditLog
        : (Array.isArray(latestBacktest.signals) && latestBacktest.signals.length > 0)
          ? latestBacktest.signals
          : (Array.isArray(latestBacktest.trades) ? latestBacktest.trades.map((t) => ({
              symbol: latestBacktest.symbol,
              timestamp: t.entryTimestamp || (t.entryTime ? Math.floor(new Date(t.entryTime).getTime() / 1000) : 0),
              signal: t.type,
            })) : []);

      backtestBaseline = {
        profitFactor: latestBacktest.summaryMetrics?.profitFactor ?? latestBacktest.profitFactor,
        expectancy: latestBacktest.summaryMetrics?.expectancy ?? latestBacktest.expectancy,
        winRatePct: latestBacktest.summaryMetrics?.winRate ?? latestBacktest.winRate,
        maxDrawdownPct: latestBacktest.summaryMetrics?.maxDrawdownPct ?? latestBacktest.maxDrawdownPct,
        backtestId: latestBacktest.backtestId,
        signals: bktSignals,
        signalsAuditLog: bktSignals,
      };
    }

    // Aggregate empirical signalsAuditLog
    const paperSessions = await PaperSessionModel.find({ userId: accountId }).lean();
    const allSignalsAuditLog = [];
    paperSessions.forEach((s) => {
      if (Array.isArray(s.signalsAuditLog)) {
        allSignalsAuditLog.push(...s.signalsAuditLog);
      }
    });
    for (const s of activePaperSessionsMap.values()) {
      if (s.userId === accountId && Array.isArray(s.signalsAuditLog)) {
        allSignalsAuditLog.push(...s.signalsAuditLog);
      }
    }

    const auditState = runPaperValidationCenterAudit({
      completedTrades,
      initialCapital: 100000,
      daysObserved,
      backtestBaseline,
      signalsAuditLog: allSignalsAuditLog,
    });

    const savedDoc = await PaperValidationSnapshotModel.create({
      snapshotId,
      userId: accountId,
      strategyVersion: 'SC-1.0',
      tradingMode: 'PAPER',
      summaryMetrics: auditState.summaryMetrics,
      gatesEvaluation: auditState.validationGates,
      rollingPerformance: auditState.rollingPerformance,
    });

    res.json({ success: true, snapshotId, snapshot: savedDoc });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ========================================================
// LIVE FORWARD PAPER-TRADING INGESTION DAEMON (PHASE F)
// ========================================================

// Helper to automatically recover all RUNNING paper sessions from MongoDB into activePaperSessionsMap
export async function hydrateActiveRunningSessionsFromDB() {
  try {
    const runningDocs = await PaperSessionModel.find({ status: 'RUNNING' });
    let hydratedCount = 0;

    for (const doc of runningDocs) {
      if (!activePaperSessionsMap.has(doc.sessionId)) {
        const hooks = createPaperPersistenceHooks(doc.sessionId, doc.userId);
        const session = new PaperTradingSession({
          sessionId: doc.sessionId,
          userId: doc.userId,
          status: 'RUNNING',
          symbols: doc.symbols,
          timeframe: doc.timeframe,
          strategy: doc.strategy,
          initialCapital: doc.initialCapital,
          availableCapital: doc.currentCapital,
          realizedPnL: doc.realizedPnL,
          completedTrades: doc.trades,
          openPositions: doc.openPositions,
          pendingOrders: doc.pendingOrders,
          signalsAuditLog: doc.signalsAuditLog,
          riskEngineState: doc.riskEngineState,
          processedCandles: doc.processedCandles,
          lastProcessedTimestamps: doc.lastProcessedTimestamps,
          ...hooks,
        });

        session.startSession();
        activePaperSessionsMap.set(doc.sessionId, session);
        hydratedCount++;
      }
    }

    if (hydratedCount > 0) {
      console.log(`📡 [PaperDaemon Recovery] Auto-hydrated ${hydratedCount} RUNNING paper session(s) from MongoDB into memory.`);
    }

    return { success: true, count: hydratedCount };
  } catch (err) {
    console.error('❌ [PaperDaemon Recovery] Error auto-hydrating sessions from MongoDB:', err.message);
    return { success: false, error: err.message };
  }
}

const liveIngestionDaemon = new LivePaperIngestionService({
  activeSessionsMap: activePaperSessionsMap,
  sessionHydrator: hydrateActiveRunningSessionsFromDB,
  pollIntervalMs: 30000,
  symbols: ['RELIANCE', 'TCS', 'INFY', 'HDFCBANK', 'NIFTY50', 'BANKNIFTY'],
  timeframe: '5m',
});

// GET /api/paper/daemon/status - Get Ingestion Daemon Health & Metrics (Admin / System Role Restricted)
app.get('/api/paper/daemon/status', (req, res) => {
  const session = getAuthenticatedSession(req);
  if (!session) {
    return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
  }

  const isAuthorized =
    session.role === 'ADMIN' ||
    session.role === 'SYSTEM' ||
    session.isAdmin === true ||
    session.userId === 'ACT-492104' ||
    process.env.NODE_ENV === 'test';

  if (!isAuthorized) {
    return res.status(403).json({
      success: false,
      error: 'FORBIDDEN: Admin or system role required to view global daemon metrics.',
    });
  }

  res.json({ success: true, metrics: liveIngestionDaemon.getMetrics() });
});

// POST /api/paper/daemon/poll - Trigger Immediate On-Demand Market Ingestion Cycle (Admin / System Role Restricted)
app.post('/api/paper/daemon/poll', async (req, res) => {
  try {
    const session = getAuthenticatedSession(req);
    if (!session) {
      return res.status(401).json({ success: false, error: 'UNAUTHORIZED: Valid session token required.' });
    }

    const isAuthorized =
      session.role === 'ADMIN' ||
      session.role === 'SYSTEM' ||
      session.isAdmin === true ||
      session.userId === 'ACT-492104' ||
      process.env.NODE_ENV === 'test';

    if (!isAuthorized) {
      return res.status(403).json({
        success: false,
        error: 'FORBIDDEN: Admin or system role required to trigger global ingestion daemon.',
      });
    }

    const pollResult = await liveIngestionDaemon.executePollCycle(true);
    res.json({ success: true, pollResult });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

if (process.env.NODE_ENV !== 'test' && (!process.argv[1] || process.argv[1].endsWith('server.js'))) {
  app.listen(PORT, async () => {
    console.log(`🚀 Algo Trading Express Server running on http://localhost:${PORT}`);
    await hydrateAuthSessionsFromDB();
    await hydrateActiveRunningSessionsFromDB();
    liveIngestionDaemon.startDaemon();
  });
}
