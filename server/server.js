import express from 'express';
import cors from 'cors';
import YahooFinance from 'yahoo-finance2';
import connectDB from './db.js';

import Account from './models/Account.js';
import Position from './models/Position.js';
import TradeHistory from './models/TradeHistory.js';
import Ledger from './models/Ledger.js';

const app = express();
const PORT = process.env.PORT || 5050;

app.use(cors());
app.use(express.json());

// Initialize Yahoo Finance Client with Notice Suppression
const yahooFinance = new YahooFinance({ suppressNotices: ['yahooSurvey'] });

// Connect MongoDB
connectDB();

// Helper: Format Yahoo Symbol for Indian Markets
function getYahooSymbol(symbolStr) {
  if (!symbolStr) return 'RELIANCE.NS';
  const clean = symbolStr.trim().toUpperCase();
  if (clean === 'NIFTY50' || clean === 'NIFTY' || clean === '^NSEI') return '^NSEI';
  if (clean === 'BANKNIFTY' || clean === '^NSEBANK') return '^NSEBANK';
  if (clean === 'SENSEX' || clean === '^BSESN') return '^BSESN';
  if (clean === 'BTCINR' || clean === 'BTC') return 'BTC-INR';
  if (clean.includes('.')) return clean;
  return `${clean}.NS`;
}

// Helper: Get or Create Default Account
async function getOrCreateAccount() {
  let account = await Account.findOne();
  if (!account) {
    account = await Account.create({
      username: 'Trader Harish',
      accountId: `ACT-492104`,
      tokenBalance: 100000,
      initialTokens: 100000,
    });

    await Ledger.create({
      txId: 'TX-1001',
      accountId: account.accountId,
      type: 'ACCOUNT_CREATED',
      description: 'Account Created in MongoDB with 1,00,000 Demo Tokens',
      amount: 100000,
      balanceAfter: 100000,
    });
  }
  return account;
}

// 🟢 GET /api/market/search - Live Yahoo Search for ANY Stock / Index
app.get('/api/market/search', async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length === 0) {
      return res.json({ success: true, results: [] });
    }

    const searchRes = await yahooFinance.search(q.trim());
    if (searchRes && searchRes.quotes) {
      const filtered = searchRes.quotes
        .filter((item) => item.symbol && (item.shortname || item.longname))
        .map((item) => ({
          symbol: item.symbol.replace('.NS', '').replace('.BO', ''),
          yahooSymbol: item.symbol,
          name: item.shortname || item.longname || item.symbol,
          exchange: item.exchange || 'NSE',
          type: item.quoteType || 'EQUITY',
        }));

      return res.json({ success: true, results: filtered.slice(0, 10) });
    }

    res.json({ success: true, results: [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 🟢 GET /api/market/chart - 100% Real Live Yahoo Finance Chart API for NSE/BSE Stocks
app.get('/api/market/chart', async (req, res) => {
  try {
    const { symbol = 'RELIANCE', timeframe = '1m' } = req.query;
    const yahooSym = getYahooSymbol(symbol);

    const daysMap = {
      '1m': 1,
      '5m': 5,
      '15m': 5,
      '1h': 30,
      '1d': 365,
    };
    const days = daysMap[timeframe] || 7;
    const period1 = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const chartRes = await yahooFinance.chart(yahooSym, { period1, interval: timeframe });

    if (chartRes && chartRes.quotes && chartRes.quotes.length > 0) {
      const candles = chartRes.quotes
        .filter((q) => q.open !== null && q.close !== null)
        .map((q) => ({
          time: Math.floor(new Date(q.date).getTime() / 1000),
          open: Number(q.open.toFixed(2)),
          high: Number(q.high.toFixed(2)),
          low: Number(q.low.toFixed(2)),
          close: Number(q.close.toFixed(2)),
          volume: Math.floor(q.volume || 100),
        }));

      return res.json({ success: true, symbol, yahooSymbol: yahooSym, candles });
    }

    res.status(500).json({ error: 'No quotes returned from Yahoo Finance' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 🟢 GET /api/market/ticker - 100% Real Live Yahoo Finance Ticker API for NSE/BSE Stocks
app.get('/api/market/ticker', async (req, res) => {
  try {
    const { symbol = 'RELIANCE' } = req.query;
    const yahooSym = getYahooSymbol(symbol);

    const quote = await yahooFinance.quote(yahooSym);
    if (quote && quote.regularMarketPrice) {
      return res.json({
        success: true,
        symbol,
        yahooSymbol: yahooSym,
        price: Number(quote.regularMarketPrice.toFixed(2)),
        changePct: Number(quote.regularMarketChangePercent?.toFixed(2) || 0),
        time: Math.floor(Date.now() / 1000),
        volume: quote.regularMarketVolume || 1000,
      });
    }

    res.status(500).json({ error: 'No price returned from Yahoo Finance' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/account - Fetch Full Account State from MongoDB
app.get('/api/account', async (req, res) => {
  try {
    const account = await getOrCreateAccount();
    const positions = await Position.find({ accountId: account.accountId }).sort({ openTime: -1 });
    const tradeHistory = await TradeHistory.find({ accountId: account.accountId }).sort({ closeTime: -1 });
    const ledger = await Ledger.find({ accountId: account.accountId }).sort({ timestamp: -1 });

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
        pnl: t.pnl,
        pnlPct: t.pnlPct,
        reason: t.reason,
        closeTime: t.closeTime,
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

// PUT /api/account/username - Update Username
app.put('/api/account/username', async (req, res) => {
  try {
    const { username } = req.body;
    const account = await getOrCreateAccount();
    account.username = username;
    await account.save();
    res.json({ success: true, username: account.username });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/account/topup - Refill Virtual Tokens
app.post('/api/account/topup', async (req, res) => {
  try {
    const { amount } = req.body;
    const account = await getOrCreateAccount();
    
    account.tokenBalance += amount;
    await account.save();

    const txId = `TX-${Date.now().toString().slice(-6)}`;
    await Ledger.create({
      txId,
      accountId: account.accountId,
      type: 'TOKEN_TOPUP',
      description: `Added +${amount.toLocaleString()} Demo Tokens via MongoDB`,
      amount,
      balanceAfter: account.tokenBalance,
    });

    res.json({ success: true, tokenBalance: account.tokenBalance });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/positions - Open Position in MongoDB
app.post('/api/positions', async (req, res) => {
  try {
    const { positionId, asset, type, entryPrice, amount, sl, tp, isBot } = req.body;
    const account = await getOrCreateAccount();

    const tradeCost = entryPrice * amount;
    if (account.tokenBalance < tradeCost) {
      return res.status(400).json({ error: 'Insufficient Token Balance' });
    }

    account.tokenBalance -= tradeCost;
    await account.save();

    await Position.create({
      positionId,
      accountId: account.accountId,
      asset,
      type,
      entryPrice,
      amount,
      sl,
      tp,
      isBot,
    });

    const txId = `TX-${Date.now().toString().slice(-6)}`;
    await Ledger.create({
      txId,
      accountId: account.accountId,
      type: 'ORDER_OPENED',
      description: `${isBot ? 'Bot' : 'Manual'} Opened ${type} ${asset} @ ₹${entryPrice}`,
      amount: -tradeCost,
      balanceAfter: account.tokenBalance,
    });

    res.json({ success: true, tokenBalance: account.tokenBalance });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/positions/close - Close Position (Square Off) in MongoDB
app.post('/api/positions/close', async (req, res) => {
  try {
    const { positionId, exitPrice, reason } = req.body;
    const account = await getOrCreateAccount();

    const position = await Position.findOne({ positionId });
    if (!position) {
      return res.status(404).json({ error: 'Position not found' });
    }

    const pnl = position.type === 'BUY'
      ? (exitPrice - position.entryPrice) * position.amount
      : (position.entryPrice - exitPrice) * position.amount;

    const returnedCapital = position.entryPrice * position.amount + pnl;
    account.tokenBalance += returnedCapital;
    account.realizedPnL += pnl;

    if (pnl > 0) account.winCount += 1;
    else account.lossCount += 1;

    await account.save();

    // Create Trade History Record
    await TradeHistory.create({
      tradeId: position.positionId,
      accountId: account.accountId,
      asset: position.asset,
      type: position.type,
      entryPrice: position.entryPrice,
      exitPrice,
      amount: position.amount,
      pnl,
      pnlPct: (pnl / (position.entryPrice * position.amount)) * 100,
      reason: reason || 'Square Off',
    });

    // Create Ledger Transaction
    const txId = `TX-${Date.now().toString().slice(-6)}`;
    await Ledger.create({
      txId,
      accountId: account.accountId,
      type: pnl >= 0 ? 'TRADE_PROFIT' : 'TRADE_LOSS',
      description: `${reason || 'Closed'}: ${position.type} ${position.asset} (P&L: ${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)} Tokens)`,
      amount: returnedCapital,
      balanceAfter: account.tokenBalance,
    });

    // Remove from active positions
    await Position.deleteOne({ positionId });

    res.json({ success: true, tokenBalance: account.tokenBalance, pnl });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/account/reset - Reset Account MongoDB Data
app.post('/api/account/reset', async (req, res) => {
  try {
    const account = await getOrCreateAccount();
    account.tokenBalance = 100000;
    account.realizedPnL = 0;
    account.winCount = 0;
    account.lossCount = 0;
    await account.save();

    await Position.deleteMany({ accountId: account.accountId });
    await TradeHistory.deleteMany({ accountId: account.accountId });
    await Ledger.deleteMany({ accountId: account.accountId });

    await Ledger.create({
      txId: `TX-${Date.now().toString().slice(-6)}`,
      accountId: account.accountId,
      type: 'ACCOUNT_RESET',
      description: 'Reset Account & Tokens in MongoDB',
      amount: 100000,
      balanceAfter: 100000,
    });

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 MongoDB & Real Yahoo Finance Backend Server running on http://localhost:${PORT}`);
});
