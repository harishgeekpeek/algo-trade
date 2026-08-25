import React, { useState, useEffect } from 'react';
import {
  createPaperSessionAPI,
  fetchPaperSessionsAPI,
  fetchPaperSessionStateAPI,
  sendPaperSessionActionAPI,
} from '../services/paperApiService';
import { fetchPaperScorecardAPI } from '../services/paperAnalyticsApiService';

export default function PaperStudioDashboard({ onClose }) {
  const [activeTab, setActiveTab] = useState('POSITIONS'); // POSITIONS | TRADES | SCORECARD | SESSIONS

  const [timeframe, setTimeframe] = useState('5m');
  const [strategyId, setStrategyId] = useState('MULTI_CONFLUENCE');

  const [currentSession, setCurrentSession] = useState(null);
  const [portfolio, setPortfolio] = useState({
    initialCapital: 100000,
    availableCapital: 100000,
    totalEquity: 100000,
    realizedPnL: 0,
    unrealizedPnL: 0,
    openPositions: [],
    completedTrades: [],
    connectionStatus: 'DATA_CONNECTED',
  });

  const [scorecard, setScorecard] = useState(null);
  const [sessionsList, setSessionsList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Load active sessions on mount
  useEffect(() => {
    loadSessions();
  }, []);

  const loadSessions = async () => {
    const res = await fetchPaperSessionsAPI();
    if (res && res.sessions && res.sessions.length > 0) {
      setSessionsList(res.sessions);
      const latest = res.sessions[0];
      loadSessionState(latest.sessionId);
    }
  };

  const loadSessionState = async (sessId) => {
    const res = await fetchPaperSessionStateAPI(sessId);
    if (res && res.portfolio) {
      setCurrentSession(sessId);
      setPortfolio(res.portfolio);
      loadScorecard(sessId);
    }
  };

  const loadScorecard = async (sessId) => {
    const res = await fetchPaperScorecardAPI(sessId);
    if (res && res.scorecard) {
      setScorecard(res.scorecard);
    }
  };

  const handleCreateSession = async () => {
    setLoading(true);
    setErrorMsg('');
    const res = await createPaperSessionAPI({
      symbols: ['RELIANCE', 'TCS', 'INFY', 'HDFCBANK', 'NIFTY50', 'BANKNIFTY'],
      timeframe,
      strategy: strategyId,
      initialCapital: 100000,
    });
    setLoading(false);

    if (res && res.success) {
      setCurrentSession(res.sessionId);
      loadSessions();
    } else {
      setErrorMsg(res?.error || 'Failed to create paper trading session.');
    }
  };

  const handleSessionAction = async (action) => {
    if (!currentSession) return;
    const res = await sendPaperSessionActionAPI(currentSession, action);
    if (res && res.success) {
      loadSessionState(currentSession);
    }
  };

  const getStatusBadge = (status) => {
    if (status === 'HEALTHY') return <span className="px-3 py-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 rounded-md font-bold text-xs">🟢 HEALTHY</span>;
    if (status === 'STABLE') return <span className="px-3 py-1 bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 rounded-md font-bold text-xs">🔵 STABLE</span>;
    if (status === 'WARNING') return <span className="px-3 py-1 bg-amber-500/20 text-amber-400 border border-amber-500/40 rounded-md font-bold text-xs">⚠️ WARNING</span>;
    if (status === 'UNHEALTHY') return <span className="px-3 py-1 bg-rose-500/20 text-rose-400 border border-rose-500/40 rounded-md font-bold text-xs">🚨 UNHEALTHY</span>;
    return <span className="px-3 py-1 bg-amber-500/20 text-amber-400 border border-amber-500/40 rounded-md font-bold text-xs">⏳ INSUFFICIENT DATA</span>;
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#070a10]/95 backdrop-blur-xl flex flex-col text-white font-sans overflow-hidden">
      {/* Top Header */}
      <header className="px-6 py-4 border-b border-slate-800 bg-[#0d131f] flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <span className="p-2 bg-gradient-to-tr from-emerald-500 to-teal-600 rounded-lg text-white font-black text-lg">🤖</span>
          <div>
            <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent flex items-center space-x-2">
              <span>Phase 7 Live Paper Trading & Validation Analytics</span>
              <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 rounded text-[10px] font-mono">
                TRADING_MODE = PAPER 🔒
              </span>
            </h1>
            <p className="text-xs text-slate-400">Backtest vs Paper Deviation Analytics • Strategy Health Scorecard • Zero Broker Risk</p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          {/* Connection Status Badge */}
          <div className="flex items-center space-x-2 px-3 py-1.5 bg-[#121a2b] border border-slate-800 rounded-lg text-xs font-mono">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span className="text-emerald-400 font-bold">DATA_CONNECTED</span>
          </div>

          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-sm font-semibold transition"
          >
            ✕ Close Studio
          </button>
        </div>
      </header>

      {/* Account Overview Cards */}
      <div className="bg-[#0b101b] border-b border-slate-800/80 px-6 py-4 grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="p-3 bg-[#0d1320] border border-slate-800 rounded-xl">
          <span className="text-[10px] text-slate-400 block uppercase">Initial Capital</span>
          <span className="text-sm font-mono font-bold text-white">₹{portfolio.initialCapital?.toLocaleString('en-IN')}</span>
        </div>

        <div className="p-3 bg-[#0d1320] border border-slate-800 rounded-xl">
          <span className="text-[10px] text-slate-400 block uppercase">Total Portfolio Equity</span>
          <span className="text-sm font-mono font-bold text-cyan-400">₹{portfolio.totalEquity?.toLocaleString('en-IN')}</span>
        </div>

        <div className="p-3 bg-[#0d1320] border border-slate-800 rounded-xl">
          <span className="text-[10px] text-slate-400 block uppercase">Available Balance</span>
          <span className="text-sm font-mono font-bold text-slate-200">₹{portfolio.availableCapital?.toLocaleString('en-IN')}</span>
        </div>

        <div className="p-3 bg-[#0d1320] border border-slate-800 rounded-xl">
          <span className="text-[10px] text-slate-400 block uppercase">Realized Net P&L</span>
          <span className={`text-sm font-mono font-bold ${portfolio.realizedPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {portfolio.realizedPnL >= 0 ? '+' : ''}₹{portfolio.realizedPnL}
          </span>
        </div>

        <div className="p-3 bg-[#0d1320] border border-slate-800 rounded-xl">
          <span className="text-[10px] text-slate-400 block uppercase">Open Positions</span>
          <span className="text-sm font-mono font-bold text-amber-400">{portfolio.openPositionsCount || 0} Assets</span>
        </div>

        <div className="p-3 bg-[#0d1320] border border-slate-800 rounded-xl flex items-center justify-center space-x-2">
          <button
            onClick={() => handleSessionAction('START')}
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded text-xs"
          >
            ▶️ Start
          </button>
          <button
            onClick={() => handleSessionAction('PAUSE')}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded text-xs"
          >
            ⏸️ Pause
          </button>
          <button
            onClick={() => handleSessionAction('STOP')}
            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded text-xs"
          >
            ⏹️ Stop
          </button>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="bg-[#0b101b] border-b border-slate-800/80 px-6 py-2 flex items-center space-x-2 overflow-x-auto">
        {[
          { id: 'POSITIONS', label: '📈 Active Paper Positions' },
          { id: 'TRADES', label: '📜 Completed Trades Ledger' },
          { id: 'SCORECARD', label: '📊 Paper Scorecard & Health' },
          { id: 'SESSIONS', label: '⚙️ Paper Sessions' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 shadow-lg shadow-emerald-500/10'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
            }`}
          >
            <span>{tab.label}</span>
          </button>
        ))}

        <button
          onClick={handleCreateSession}
          disabled={loading}
          className="ml-auto px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-bold rounded-lg text-xs transition"
        >
          {loading ? 'Creating...' : '+ New Paper Session'}
        </button>
      </div>

      {/* Workspace Body */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {errorMsg && (
          <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-sm font-medium">
            ⚠️ {errorMsg}
          </div>
        )}

        {/* TAB 1: POSITIONS */}
        {activeTab === 'POSITIONS' && (
          <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-white uppercase">Live Open Paper Positions</h2>
            {portfolio.openPositions?.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left text-slate-300">
                  <thead className="bg-[#121a2b] text-slate-400 uppercase">
                    <tr>
                      <th className="px-3 py-2">Symbol</th>
                      <th className="px-3 py-2">Side</th>
                      <th className="px-3 py-2">Quantity</th>
                      <th className="px-3 py-2">Entry Price</th>
                      <th className="px-3 py-2">Stop Loss</th>
                      <th className="px-3 py-2">Take Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {portfolio.openPositions.map((pos) => (
                      <tr key={pos.id} className="hover:bg-slate-800/40">
                        <td className="px-3 py-2 font-bold text-white">{pos.asset}</td>
                        <td className="px-3 py-2 font-bold text-emerald-400">{pos.type}</td>
                        <td className="px-3 py-2 font-mono">{pos.quantity}</td>
                        <td className="px-3 py-2 font-mono">₹{pos.entryPrice}</td>
                        <td className="px-3 py-2 font-mono text-rose-400">₹{pos.sl}</td>
                        <td className="px-3 py-2 font-mono text-emerald-400">₹{pos.tp}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-12 text-center text-slate-500">No active open positions. Paper engine monitoring market stream...</div>
            )}
          </div>
        )}

        {/* TAB 2: COMPLETED TRADES */}
        {activeTab === 'TRADES' && (
          <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-white uppercase">Completed Paper Trades Ledger</h2>
            {portfolio.completedTrades?.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left text-slate-300">
                  <thead className="bg-[#121a2b] text-slate-400 uppercase">
                    <tr>
                      <th className="px-3 py-2">Symbol</th>
                      <th className="px-3 py-2">Side</th>
                      <th className="px-3 py-2">Entry Price</th>
                      <th className="px-3 py-2">Exit Price</th>
                      <th className="px-3 py-2">Gross P&L</th>
                      <th className="px-3 py-2">Charges</th>
                      <th className="px-3 py-2">Net P&L</th>
                      <th className="px-3 py-2">Exit Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {portfolio.completedTrades.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-800/40">
                        <td className="px-3 py-2 font-bold text-white">{t.asset}</td>
                        <td className="px-3 py-2 font-bold text-emerald-400">{t.type}</td>
                        <td className="px-3 py-2 font-mono">₹{t.entryPrice}</td>
                        <td className="px-3 py-2 font-mono">₹{t.exitPrice}</td>
                        <td className={`px-3 py-2 font-mono ${t.grossPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>₹{t.grossPnl}</td>
                        <td className="px-3 py-2 font-mono text-slate-400">₹{t.totalCharges}</td>
                        <td className={`px-3 py-2 font-bold ${t.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>₹{t.netPnl}</td>
                        <td className="px-3 py-2 text-slate-400">{t.exitReason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-12 text-center text-slate-500">No completed paper trades recorded in this session yet.</div>
            )}
          </div>
        )}

        {/* TAB 3: SCORECARD & STRATEGY HEALTH */}
        {activeTab === 'SCORECARD' && (
          <div className="space-y-6">
            {scorecard ? (
              <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-6 space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-white">Paper Trading Session Scorecard</h2>
                    <p className="text-xs text-slate-400">Objective comparison of Live Paper trading metrics against historical Backtest expectations.</p>
                  </div>

                  <div className="flex items-center space-x-3">
                    {getStatusBadge(scorecard.status)}
                    <span className="text-xs text-slate-300">
                      Strategy Health Score: <strong className="text-emerald-400 font-mono text-base">{scorecard.healthScore}/100</strong>
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl">
                    <span className="text-xs text-slate-400">Paper Win Rate %</span>
                    <p className="text-xl font-bold text-emerald-400 mt-1">{scorecard.winRatePct}%</p>
                  </div>

                  <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl">
                    <span className="text-xs text-slate-400">Paper Profit Factor</span>
                    <p className="text-xl font-bold text-cyan-400 mt-1">{scorecard.profitFactor}</p>
                  </div>

                  <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl">
                    <span className="text-xs text-slate-400">Backtest vs Paper Deviation</span>
                    <p className={`text-xl font-bold mt-1 ${scorecard.backtestPaperDeviationPct >= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {scorecard.backtestPaperDeviationPct}%
                    </p>
                  </div>

                  <div className="p-4 bg-[#121a2b] border border-slate-800 rounded-xl">
                    <span className="text-xs text-slate-400">Signal Match Rate</span>
                    <p className="text-xl font-bold text-indigo-400 mt-1">
                      {scorecard.signalMatchPct !== null && scorecard.signalMatchPct !== undefined
                        ? `${scorecard.signalMatchPct}%`
                        : 'INSUFFICIENT DATA'}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-12 text-center bg-[#0d1320] border border-slate-800 rounded-2xl text-slate-500">
                Loading scorecard metrics...
              </div>
            )}
          </div>
        )}

        {/* TAB 4: SESSIONS */}
        {activeTab === 'SESSIONS' && (
          <div className="bg-[#0d1320] border border-slate-800 rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-white uppercase">Saved Paper Sessions History</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left text-slate-300">
                <thead className="bg-[#121a2b] text-slate-400 uppercase">
                  <tr>
                    <th className="px-3 py-2">Session ID</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Strategy</th>
                    <th className="px-3 py-2">Capital</th>
                    <th className="px-3 py-2">Created Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {sessionsList.map((s) => (
                    <tr key={s.sessionId} className="hover:bg-slate-800/40">
                      <td className="px-3 py-2 font-mono text-cyan-400">{s.sessionId}</td>
                      <td className="px-3 py-2 font-bold text-emerald-400">{s.status}</td>
                      <td className="px-3 py-2 text-white">{s.strategy}</td>
                      <td className="px-3 py-2 font-mono">₹{s.initialCapital?.toLocaleString('en-IN')}</td>
                      <td className="px-3 py-2 text-slate-400">{new Date(s.createdAt).toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
