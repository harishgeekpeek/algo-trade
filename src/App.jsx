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

import { fetchHistoricalCandles, subscribeLiveKline, fetchLiveTicker } from './services/marketData';
import { evaluateStrategy } from './services/strategyEngine';
import {
  fetchMongoDBAccount,
  openPositionMongoDB,
  closePositionMongoDB,
  resetAccountMongoDB,
  DEFAULT_ACCOUNT
} from './services/accountService';
import { PaperTradingSession } from './services/paper/paperEngine';
import { calculatePositionSize } from './services/backtesting/positionSizer';

export default function App() {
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

  // Synchronous Execution Guard & Active Assets Set (Prevents Duplicate Order Placement)
  const isExecutingRef = useRef(false);
  const activeAssetsRef = useRef(new Set());
  const exitCooldownMapRef = useRef(new Map()); // symbolKey -> { exitTimestamp, exitCandleTime, exitType, exitReason }
  const lastStateSignalMapRef = useRef(new Map()); // symbolKey -> lastEvaluatedSignal
  const paperSessionRef = useRef(null); // Unified Hardened PaperTradingSession Instance
  const lastProcessedCandleTimeRef = useRef(0); // Strictly tracks processed completed candles
  const lastEvaluatedCandleTimeRef = useRef(0); // Strictly tracks candle-close strategy evaluations

  // Keep activeAssetsRef synchronized with account.positions
  useEffect(() => {
    if (account.positions) {
      const symbols = new Set(account.positions.map((p) => p.asset.toUpperCase()));
      activeAssetsRef.current = symbols;
    }
  }, [account.positions]);

  // Load MongoDB Account State on Mount
  useEffect(() => {
    async function initAccount() {
      const res = await fetchMongoDBAccount();
      if (res && res.account) {
        setAccount(res.account);
        setIsMongoConnected(res.success);
      }
    }
    initAccount();
  }, []);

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

  // 🤖 ROBUST SINGLE STOCK ALGO BOT ENGINE (ROUTED 100% THROUGH HARDENED PaperTradingSession ENGINE)
  // Strictly evaluates ONCE at Candle Close (Idempotent per completed candle)
  useEffect(() => {
    if (!candles || candles.length < 25) return;

    // Evaluate strategy on closed completed candles to avoid intra-candle repainting
    const completedCandles = candles.length > 1 ? candles.slice(0, -1) : candles;
    const latestClosedCandle = completedCandles[completedCandles.length - 1];
    if (!latestClosedCandle) return;

    // Idempotent Candle-Close Guard: Evaluate strategy strictly ONCE per completed candle
    const isNewCompletedCandle = latestClosedCandle.time > lastEvaluatedCandleTimeRef.current;
    if (isNewCompletedCandle) {
      lastEvaluatedCandleTimeRef.current = latestClosedCandle.time;
      const evalResult = evaluateStrategy(completedCandles, selectedStrategy);
      setAnalysis(evalResult);

      const symbolKey = selectedAsset.toUpperCase();
      const currentSignal = evalResult.signal;
      lastStateSignalMapRef.current.set(symbolKey, currentSignal);
    }

    if (autoBotEnabled) {
      if (!paperSessionRef.current) {
        paperSessionRef.current = new PaperTradingSession({
          sessionId: `BOT-${selectedAsset}`,
          userId: account.accountId || 'ACT-492104',
          symbols: [selectedAsset],
          timeframe: selectedTimeframe,
          strategy: selectedStrategy,
          initialCapital: account.tokenBalance || 100000,
          availableCapital: account.tokenBalance || 100000,
          costPreset: 'INDIAN_EQUITY_MIS_V1',
          executionModel: 'NEXT_CANDLE_OPEN',
          slippagePct: 0.05,
          onPositionOpened: async (position) => {
            await openPositionMongoDB({
              positionId: position.id,
              asset: position.asset,
              type: position.type,
              entryPrice: position.entryPrice,
              amount: position.quantity,
              sl: position.sl,
              tp: position.tp,
              isBot: true,
              timestamp: position.entryTimestamp,
            });
            const accRes = await fetchMongoDBAccount();
            if (accRes && accRes.account) setAccount(accRes.account);
          },
          onPositionClosed: async (trade) => {
            if (trade.netPnl > 0) {
              try { confetti({ particleCount: 50, spread: 60, origin: { y: 0.8 } }); } catch (e) { }
            }
            await closePositionMongoDB(trade.id, trade.exitPrice, trade.exitReason);
            const accRes = await fetchMongoDBAccount();
            if (accRes && accRes.account) setAccount(accRes.account);
          },
        });
        paperSessionRef.current.startSession();
      } else {
        paperSessionRef.current.symbols = [selectedAsset];
        paperSessionRef.current.strategy = selectedStrategy;
        paperSessionRef.current.timeframe = selectedTimeframe;
        paperSessionRef.current.startSession();
      }

      // Process strictly closed completed candles through the PaperTradingSession state machine (Once per candle)
      if (!isExecutingRef.current && latestClosedCandle.time > lastProcessedCandleTimeRef.current) {
        lastProcessedCandleTimeRef.current = latestClosedCandle.time;
        isExecutingRef.current = true;
        (async () => {
          await paperSessionRef.current.processCandle(latestClosedCandle);
        })().finally(() => {
          isExecutingRef.current = false;
        });
      }
    } else if (paperSessionRef.current) {
      paperSessionRef.current.pauseSession();
    }
  }, [candles, selectedStrategy, autoBotEnabled, selectedAsset, selectedTimeframe]);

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
        onResetWallet={handleResetWallet}
        autoBotEnabled={autoBotEnabled}
        setAutoBotEnabled={setAutoBotEnabled}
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
    </div>
  );
}
