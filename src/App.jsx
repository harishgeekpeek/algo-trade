import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import Navbar from './components/Navbar';
import TradingChart from './components/TradingChart';
import SignalPanel from './components/SignalPanel';
import PaperTradingPanel from './components/PaperTradingPanel';
import BacktestStudioDashboard from './components/BacktestStudioDashboard';
import ResearchStudioDashboard from './components/ResearchStudioDashboard';
import PaperStudioDashboard from './components/PaperStudioDashboard';
import ExperimentLabDashboard from './components/ExperimentLabDashboard';
import PortfolioLabDashboard from './components/PortfolioLabDashboard';
import ValidationCenterDashboard from './components/ValidationCenterDashboard';
import PaperObservationDashboard from './components/PaperObservationDashboard';
import PaperValidationCenterDashboard from './components/PaperValidationCenterDashboard';
import EducationalGuide from './components/EducationalGuide';
import AccountLedgerModal from './components/AccountLedgerModal';
import AuthModal from './components/AuthModal';
import LoginScreen from './components/LoginScreen';
import { AuthProvider, useAuth } from './context/AuthContext';

import { fetchHistoricalCandles, subscribeLiveKline, fetchLiveTicker } from './services/marketData';
import { evaluateStrategy } from './services/strategyEngine';
import {
  fetchMongoDBAccount,
  openPositionMongoDB,
  closePositionMongoDB,
  resetAccountMongoDB,
  DEFAULT_ACCOUNT
} from './services/accountService';
import {
  createPaperSessionAPI,
  fetchPaperSessionsAPI,
  fetchPaperSessionStateAPI,
  sendPaperSessionActionAPI,
  fetchAuthoritativeSignalAPI,
} from './services/paperApiService';
import { calculatePositionSize } from './services/backtesting/positionSizer';

function TradingDashboard() {
  const { user, isAuthenticated, logout } = useAuth();
  const [selectedAsset, setSelectedAsset] = useState('RELIANCE');
  const [selectedTimeframe, setSelectedTimeframe] = useState('1m');
  const [candles, setCandles] = useState([]);
  const [currentPrice, setCurrentPrice] = useState(0);
  const [priceChange24h, setPriceChange24h] = useState(0);
  const [isLiveConnection, setIsLiveConnection] = useState(true);

  const [selectedStrategy, setSelectedStrategy] = useState('MULTI_CONFLUENCE');
  const [analysis, setAnalysis] = useState({
    signal: 'NEUTRAL',
    confidence: 50,
    reason: 'Initializing market data...',
    indicators: {},
    recommendedEntry: 0,
    stopLoss: 0,
    takeProfit: 0,
  });

  const [signalsHistory, setSignalsHistory] = useState([]);

  // Account & Token Ledger State (Synced with MongoDB)
  const [account, setAccount] = useState(DEFAULT_ACCOUNT);
  const [isMongoConnected, setIsMongoConnected] = useState(false);

  const [autoBotEnabled, setAutoBotEnabled] = useState(false);
  const [activeServerSessionId, setActiveServerSessionId] = useState(null);

  // Modals & Dashboard Views
  const [isBacktestOpen, setIsBacktestOpen] = useState(false);
  const [isResearchOpen, setIsResearchOpen] = useState(false);
  const [isPaperOpen, setIsPaperOpen] = useState(false);
  const [isExperimentOpen, setIsExperimentOpen] = useState(false);
  const [isPortfolioOpen, setIsPortfolioOpen] = useState(false);
  const [isValidationOpen, setIsValidationOpen] = useState(false);
  const [isObservationOpen, setIsObservationOpen] = useState(false);
  const [isPaperCenterOpen, setIsPaperCenterOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // References for monotonic chronological order and execution guards
  const lastProcessedCandleTimeRef = useRef(0);
  const lastEvaluatedCandleTimeRef = useRef(0);
  const isExecutingRef = useRef(false);
  const lastStateSignalMapRef = useRef(new Map());
  const activeAssetsRef = useRef(new Set());
  const exitCooldownMapRef = useRef(new Map());

  // 🔄 HYDRATE BOT RUNNING STATE DIRECTLY FROM MONGODB SERVER SESSION
  useEffect(() => {
    let isMounted = true;
    async function hydrateServerBotStatus() {
      try {
        const sessList = await fetchPaperSessionsAPI();
        if (isMounted && sessList && Array.isArray(sessList.sessions)) {
          const matchingSession = sessList.sessions.find(
            (s) => s.strategy === selectedStrategy &&
                   s.timeframe === selectedTimeframe &&
                   Array.isArray(s.symbols) &&
                   s.symbols.includes(selectedAsset.toUpperCase())
          );
          if (matchingSession) {
            setActiveServerSessionId(matchingSession.sessionId);
            const isRunning = matchingSession.status === 'RUNNING';
            setAutoBotEnabled(isRunning);
          } else {
            setAutoBotEnabled(false);
            setActiveServerSessionId(null);
          }
        }
      } catch (err) {
        // Graceful fallback
      }
    }
    if (isAuthenticated) {
      hydrateServerBotStatus();
    }
    return () => { isMounted = false; };
  }, [isAuthenticated, user, selectedAsset, selectedTimeframe, selectedStrategy]);

  // 🤖 SERVER-PERSISTENT BOT AUTO TOGGLE HANDLER
  const handleToggleAutoBot = async (enable) => {
    setAutoBotEnabled(enable);
    try {
      if (enable) {
        // Query existing server session for this user, symbol & timeframe
        const sessList = await fetchPaperSessionsAPI();
        let targetSession = sessList?.sessions?.find(
          (s) => s.strategy === selectedStrategy &&
                 s.timeframe === selectedTimeframe &&
                 Array.isArray(s.symbols) &&
                 s.symbols.includes(selectedAsset.toUpperCase())
        );

        let sessionId = targetSession ? targetSession.sessionId : null;
        if (!sessionId) {
          const createRes = await createPaperSessionAPI({
            symbols: [selectedAsset.toUpperCase()],
            timeframe: selectedTimeframe,
            strategy: selectedStrategy,
            initialCapital: account.tokenBalance || 100000,
          });
          if (createRes && createRes.success) {
            sessionId = createRes.sessionId;
          }
        }

        if (sessionId) {
          setActiveServerSessionId(sessionId);
          await sendPaperSessionActionAPI(sessionId, 'START');
          const stateRes = await fetchPaperSessionStateAPI(sessionId);
          if (stateRes && stateRes.portfolio) {
            const accRes = await fetchMongoDBAccount();
            if (accRes && accRes.account) setAccount(accRes.account);
          }
        }
      } else {
        if (activeServerSessionId) {
          await sendPaperSessionActionAPI(activeServerSessionId, 'PAUSE');
        }
      }
    } catch (err) {
      console.error('Error toggling server paper trading bot:', err);
    }
  };

  // Synchronize server paper session state with UI when BOT AUTO is active
  useEffect(() => {
    if (!autoBotEnabled || !activeServerSessionId) return;

    const syncServerSession = async () => {
      try {
        const stateRes = await fetchPaperSessionStateAPI(activeServerSessionId);
        if (stateRes && stateRes.portfolio) {
          const accRes = await fetchMongoDBAccount();
          if (accRes && accRes.account) setAccount(accRes.account);

          if (Array.isArray(stateRes.portfolio.signalsAuditLog) && stateRes.portfolio.signalsAuditLog.length > 0) {
            const latestAudit = stateRes.portfolio.signalsAuditLog[stateRes.portfolio.signalsAuditLog.length - 1];
            if (latestAudit && latestAudit.signal) {
              setAnalysis((prev) => ({
                ...prev,
                signal: latestAudit.signal,
                confidence: latestAudit.score || latestAudit.confidence || prev.confidence,
                reason: latestAudit.reason || prev.reason,
                indicators: latestAudit.indicators || prev.indicators,
              }));
            }
          }
        }
      } catch (err) {
        // Non-blocking sync error
      }
    };

    syncServerSession();
    const interval = setInterval(syncServerSession, 3000);
    return () => clearInterval(interval);
  }, [autoBotEnabled, activeServerSessionId]);

  // Fetch single authoritative strategy signal from server for UI display
  useEffect(() => {
    if (!candles || candles.length < 25) return;

    const completedCandles = candles.length > 1 ? candles.slice(0, -1) : candles;
    const latestClosedCandle = completedCandles[completedCandles.length - 1];
    if (!latestClosedCandle) return;

    const isNewCompletedCandle = latestClosedCandle.time > lastEvaluatedCandleTimeRef.current;
    if (isNewCompletedCandle) {
      lastEvaluatedCandleTimeRef.current = latestClosedCandle.time;

      // Query single authoritative server signal endpoint
      fetchAuthoritativeSignalAPI(selectedAsset, selectedTimeframe, selectedStrategy).then((res) => {
        if (res && res.success && res.evaluation) {
          setAnalysis(res.evaluation);
          const symbolKey = selectedAsset.toUpperCase();
          lastStateSignalMapRef.current.set(symbolKey, res.evaluation.signal);
        } else {
          // Fallback to local evaluation if server endpoint is temporarily unavailable
          const evalResult = evaluateStrategy(completedCandles, selectedStrategy);
          setAnalysis(evalResult);
        }
      });
    }
  }, [candles, selectedStrategy, selectedAsset, selectedTimeframe]);

  // Keep activeAssetsRef synchronized with account.positions
  useEffect(() => {
    if (account.positions) {
      const symbols = new Set(account.positions.map((p) => p.asset.toUpperCase()));
      activeAssetsRef.current = symbols;
    }
  }, [account.positions]);

  // Load MongoDB Account State on Mount or when authenticated user changes
  const syncUserAccount = async () => {
    const res = await fetchMongoDBAccount();
    if (res && res.account) {
      setAccount(res.account);
      setIsMongoConnected(res.success);
    }
    // Reset active in-memory paper session for user isolation
    activeAssetsRef.current = new Set();
    exitCooldownMapRef.current = new Map();
    lastProcessedCandleTimeRef.current = 0;
    lastEvaluatedCandleTimeRef.current = 0;
  };

  useEffect(() => {
    syncUserAccount();
  }, [user]);

  // Load Historical Candles on Asset / Timeframe change
  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      const res = await fetchHistoricalCandles(selectedAsset, selectedTimeframe, 200);
      if (isMounted && res.candles && res.candles.length > 0) {
        setCandles(res.candles);
        const last = res.candles[res.candles.length - 1];
        setCurrentPrice(last.close);

        const first = res.candles[0];
        const pctChange = ((last.close - first.close) / first.close) * 100;
        setPriceChange24h(pctChange);
        setIsLiveConnection(res.isLive);
      }
    }
    loadData();

    return () => {
      isMounted = false;
    };
  }, [selectedAsset, selectedTimeframe]);

  // Subscribe to Fast 1-Second Real-Time Market Stream for currently selected asset
  useEffect(() => {
    const unsubscribe = subscribeLiveKline(
      selectedAsset,
      selectedTimeframe,
      (tick, isLiveWs) => {
        setIsLiveConnection(isLiveWs);

        setCandles((prevCandles) => {
          if (!prevCandles || prevCandles.length === 0) return [tick];

          const newCandles = [...prevCandles];
          const lastCandle = newCandles[newCandles.length - 1];

          if (tick.time === lastCandle.time) {
            newCandles[newCandles.length - 1] = {
              ...lastCandle,
              high: Math.max(lastCandle.high, tick.high),
              low: Math.min(lastCandle.low, tick.low),
              close: tick.close,
              volume: lastCandle.volume + tick.volume,
            };
          } else if (tick.time > lastCandle.time) {
            newCandles.push(tick);
            if (newCandles.length > 300) newCandles.shift();
          }

          return newCandles;
        });

        setCurrentPrice(tick.close);
      }
    );

    return () => unsubscribe();
  }, [selectedAsset, selectedTimeframe]);

  // 🛡️ BACKGROUND SL/TP MONITOR FOR ALL OPEN POSITIONS (REGARDLESS OF CHART VIEWED)
  useEffect(() => {
    if (!account.positions || account.positions.length === 0) return;

    const monitorAllPositions = async () => {
      for (const pos of account.positions) {
        try {
          const symbolKey = pos.asset.toUpperCase();
          const isCurrentlyViewed = symbolKey === selectedAsset.toUpperCase();
          const price = isCurrentlyViewed ? currentPrice : (await fetchLiveTicker(pos.asset)).price;

          if (!price || price <= 0) continue;

          let triggerReason = null;
          let exitPrice = price;

          if (pos.type === 'BUY') {
            if (price <= pos.sl) {
              triggerReason = 'Stop Loss Hit 🛑';
              exitPrice = pos.sl;
            } else if (price >= pos.tp) {
              triggerReason = 'Take Profit Hit 🎯';
              exitPrice = pos.tp;
            }
          } else if (pos.type === 'SELL') {
            if (price >= pos.sl) {
              triggerReason = 'Stop Loss Hit 🛑';
              exitPrice = pos.sl;
            } else if (price <= pos.tp) {
              triggerReason = 'Take Profit Hit 🎯';
              exitPrice = pos.tp;
            }
          }

          if (triggerReason) {
            const pnl = pos.type === 'BUY'
              ? (exitPrice - pos.entryPrice) * pos.amount
              : (pos.entryPrice - exitPrice) * pos.amount;

            if (pnl > 0) {
              try { confetti({ particleCount: 50, spread: 60, origin: { y: 0.8 } }); } catch (e) { }
            }

            activeAssetsRef.current.delete(symbolKey);

            // Register strict anti-chasing cooldown for this symbol
            const latestCandleTime = (candles && candles.length > 0) ? candles[candles.length - 1].time : Math.floor(Date.now() / 1000);
            exitCooldownMapRef.current.set(symbolKey, {
              exitTimestamp: Date.now(),
              exitCandleTime: latestCandleTime,
              exitType: pos.type,
              exitReason: triggerReason,
            });

            const res = await closePositionMongoDB(pos.id, exitPrice, triggerReason);
            if (res && res.account) {
              setAccount(res.account);
            }
          }
        } catch (e) { }
      }
    };

    monitorAllPositions();
    const interval = setInterval(monitorAllPositions, 2000);
    return () => clearInterval(interval);
  }, [account.positions, selectedAsset, currentPrice, candles]);

  // Manual Trade Execution in MongoDB
  const handleExecuteManualTrade = async (type, sizePct, slPct, tpPct) => {
    const price = currentPrice;
    if (!price || price <= 0) return;

    // Check 15:00 IST Cutoff for Manual Intraday Orders
    const now = new Date();
    const istHours = (now.getUTCHours() + 5 + Math.floor((now.getUTCMinutes() + 30) / 60)) % 24;
    const istMinutes = (now.getUTCMinutes() + 30) % 60;
    const isPast1500 = istHours > 15 || (istHours === 15 && istMinutes >= 0);
    const isBefore0915 = istHours < 9 || (istHours === 9 && istMinutes < 15);

    if (isPast1500 || isBefore0915) {
      alert(`Intraday orders are only permitted between 09:15 and 15:00 IST. Current IST time is ${String(istHours).padStart(2, '0')}:${String(istMinutes).padStart(2, '0')}.`);
      return;
    }

    const sl = type === 'BUY' ? price * (1 - slPct / 100) : price * (1 + slPct / 100);
    const tp = type === 'BUY' ? price * (1 + tpPct / 100) : price * (1 - tpPct / 100);

    const posSize = calculatePositionSize({
      sizingModel: 'FIXED_CAPITAL_ALLOCATION',
      capital: account.tokenBalance,
      allocationPct: sizePct,
      entryPrice: price,
      stopLossPrice: sl,
      allowFractional: false,
    });

    if (!posSize || posSize.quantity < 1) {
      alert('Insufficient capital to purchase at least 1 whole share (fractional shares disabled for Indian equity).');
      return;
    }

    const amount = posSize.quantity;
    const positionId = `MAN-${Date.now().toString().slice(-6)}`;
    const posData = {
      positionId,
      asset: selectedAsset,
      type,
      entryPrice: price,
      amount,
      sl,
      tp,
      isBot: false,
      timestamp: Math.floor(Date.now() / 1000),
    };

    activeAssetsRef.current.add(selectedAsset.toUpperCase());
    const res = await openPositionMongoDB(posData);
    if (res && res.account) {
      setAccount(res.account);
    }
  };

  // Manual Close Position with ASSET MATCHING PRICE FIX!
  const handleClosePosition = async (positionId) => {
    const pos = account.positions.find((p) => p.id === positionId);
    if (!pos) return;

    let exitPrice = currentPrice;

    // FIX: If the closed position asset doesn't match the currently viewed asset, fetch REAL ticker price!
    if (pos.asset.toUpperCase() !== selectedAsset.toUpperCase()) {
      try {
        const tick = await fetchLiveTicker(pos.asset);
        if (tick && tick.price) {
          exitPrice = tick.price;
        } else {
          exitPrice = pos.entryPrice; // Fallback to entry price to avoid fake P&L spike
        }
      } catch (e) {
        exitPrice = pos.entryPrice;
      }
    }

    const pnl = pos.type === 'BUY'
      ? (exitPrice - pos.entryPrice) * pos.amount
      : (pos.entryPrice - exitPrice) * pos.amount;

    if (pnl > 0) {
      try { confetti({ particleCount: 60, spread: 70, origin: { y: 0.7 } }); } catch (e) { }
    }

    activeAssetsRef.current.delete(pos.asset.toUpperCase());
    const latestCandleTime = (candles && candles.length > 0) ? candles[candles.length - 1].time : Math.floor(Date.now() / 1000);
    exitCooldownMapRef.current.set(pos.asset.toUpperCase(), {
      exitTimestamp: Date.now(),
      exitCandleTime: latestCandleTime,
      exitType: pos.type,
      exitReason: 'Manual Square Off',
    });

    const res = await closePositionMongoDB(positionId, exitPrice, 'Manual Square Off');
    if (res && res.account) {
      setAccount(res.account);
    }
  };

  // Reset Account MongoDB Data back to 1,00,000 Tokens
  const handleResetWallet = async () => {
    if (window.confirm('Reset Account & MongoDB Data back to 1,00,000 Tokens?')) {
      activeAssetsRef.current.clear();
      const res = await resetAccountMongoDB();
      if (res && res.account) {
        setAccount(res.account);
      }
    }
  };

  // Adapter portfolio format for PaperTradingPanel
  const portfolioAdapter = {
    balance: account.tokenBalance,
    positions: account.positions,
    tradeHistory: account.tradeHistory,
    realizedPnL: account.realizedPnL,
    winCount: account.winCount,
    lossCount: account.lossCount,
  };

  return (
    <div className="min-h-screen bg-[#0a0e17] text-white font-sans pb-8">
      {/* Top Navigation */}
      <Navbar
        selectedAsset={selectedAsset}
        setSelectedAsset={setSelectedAsset}
        selectedTimeframe={selectedTimeframe}
        setSelectedTimeframe={setSelectedTimeframe}
        currentPrice={currentPrice}
        priceChange24h={priceChange24h}
        isLiveConnection={isLiveConnection}
        onOpenBacktest={() => setIsBacktestOpen(true)}
        onOpenResearch={() => setIsResearchOpen(true)}
        onOpenPaper={() => setIsPaperOpen(true)}
        onOpenExperiment={() => setIsExperimentOpen(true)}
        onOpenPortfolio={() => setIsPortfolioOpen(true)}
        onOpenValidation={() => setIsValidationOpen(true)}
        onOpenObservation={() => setIsObservationOpen(true)}
        onOpenPaperCenter={() => setIsPaperCenterOpen(true)}
        onOpenGuide={() => setIsGuideOpen(true)}
        onOpenAccountModal={() => setIsAccountModalOpen(true)}
        onOpenAuthModal={() => setIsAuthModalOpen(true)}
        onResetWallet={handleResetWallet}
        autoBotEnabled={autoBotEnabled}
        setAutoBotEnabled={handleToggleAutoBot}
        account={account}
      />

      {/* Main Grid Workspace */}
      <main className="max-w-7xl mx-auto p-4 grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* Left Column (2 Cols): Live Chart */}
        <div className="lg:col-span-2 space-y-4">
          <TradingChart
            candles={candles}
            signals={signalsHistory}
            selectedAsset={selectedAsset}
            timeframe={selectedTimeframe}
          />
        </div>

        {/* Right Column (1 Col): Algo Analysis Engine Panel */}
        <div className="space-y-4">
          <SignalPanel
            selectedStrategy={selectedStrategy}
            setSelectedStrategy={setSelectedStrategy}
            analysis={analysis}
            currentPrice={currentPrice}
            autoBotEnabled={autoBotEnabled}
          />
        </div>

        {/* Bottom Full Width: Paper Trading Wallet & Token Ledger Log */}
        <div className="lg:col-span-3">
          <PaperTradingPanel
            portfolio={portfolioAdapter}
            currentPrice={currentPrice}
            selectedAsset={selectedAsset}
            onExecuteManualTrade={handleExecuteManualTrade}
            onClosePosition={handleClosePosition}
          />
        </div>

      </main>

      {/* Modals & Studio Dashboards */}
      {isBacktestOpen && (
        <BacktestStudioDashboard onClose={() => setIsBacktestOpen(false)} />
      )}

      {isResearchOpen && (
        <ResearchStudioDashboard onClose={() => setIsResearchOpen(false)} />
      )}

      {isPaperOpen && (
        <PaperStudioDashboard onClose={() => setIsPaperOpen(false)} />
      )}

      {isExperimentOpen && (
        <ExperimentLabDashboard onClose={() => setIsExperimentOpen(false)} />
      )}

      {isPortfolioOpen && (
        <PortfolioLabDashboard onClose={() => setIsPortfolioOpen(false)} />
      )}

      {isValidationOpen && (
        <ValidationCenterDashboard onClose={() => setIsValidationOpen(false)} />
      )}

      {isObservationOpen && (
        <PaperObservationDashboard onClose={() => setIsObservationOpen(false)} />
      )}

      {isPaperCenterOpen && (
        <PaperValidationCenterDashboard onClose={() => setIsPaperCenterOpen(false)} />
      )}

      <EducationalGuide
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
      />

      <AccountLedgerModal
        isOpen={isAccountModalOpen}
        onClose={() => setIsAccountModalOpen(false)}
        account={account}
        setAccount={setAccount}
      />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthSuccess={syncUserAccount}
      />
    </div>
  );
}

function AppContent() {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#070a12] flex flex-col items-center justify-center text-white space-y-4">
        <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-xs font-mono text-gray-400">Loading Trading Terminal Session...</p>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <LoginScreen />;
  }

  return <TradingDashboard />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
