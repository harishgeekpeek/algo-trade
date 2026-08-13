import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import Navbar from './components/Navbar';
import TradingChart from './components/TradingChart';
import SignalPanel from './components/SignalPanel';
import PaperTradingPanel from './components/PaperTradingPanel';
import EducationalGuide from './components/EducationalGuide';
import AccountLedgerModal from './components/AccountLedgerModal';
import BacktestPage from './components/BacktestPage';

import { fetchHistoricalCandles, subscribeLiveKline } from './services/marketData';
import { evaluateStrategy } from './services/strategyEngine';
import { 
  fetchMongoDBAccount,
  openPositionMongoDB,
  closePositionMongoDB,
  resetAccountMongoDB,
  DEFAULT_ACCOUNT 
} from './services/accountService';

export default function App() {
  const [currentView, setCurrentView] = useState('DASHBOARD'); // 'DASHBOARD' or 'BACKTEST'

  const [selectedAsset, setSelectedAsset] = useState('RELIANCE');
  const [selectedTimeframe, setSelectedTimeframe] = useState('1m');
  const [candles, setCandles] = useState([]);
  const [currentPrice, setCurrentPrice] = useState(0);
  const [priceChange24h, setPriceChange24h] = useState(0);
  const [isLiveConnection, setIsLiveConnection] = useState(true);

  // Per-Stock Flagged Bot Target Watchlist (Starts EMPTY by default - User explicitly flags stocks!)
  const [botTargetStocks, setBotTargetStocks] = useState([]);

  // Loaded Candle Asset Guard to prevent race condition SL/TP triggers
  const [loadedCandleAsset, setLoadedCandleAsset] = useState('RELIANCE');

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
  const [autoBotEnabled, setAutoBotEnabled] = useState(false);

  // Modals
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);

  // Lock Guard to prevent double execution for any asset
  const isExecutingRef = useRef(new Set());

  // Toggle Bot Target Flag for any stock & AUTO-ENABLE Bot when flagging!
  const handleToggleBotTargetStock = (symbolStr) => {
    const symbol = symbolStr.toUpperCase();
    setBotTargetStocks((prev) => {
      const isAdding = !prev.includes(symbol);
      if (isAdding) {
        setAutoBotEnabled(true); // Automatically turn ALGO BOT ON when flagging a stock!
        return [...prev, symbol];
      } else {
        return prev.filter((s) => s !== symbol);
      }
    });
  };

  // Load MongoDB Account State on Mount (Persists across page refreshes)
  useEffect(() => {
    async function initAccount() {
      const res = await fetchMongoDBAccount();
      if (res && res.account) {
        setAccount(res.account);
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
        setLoadedCandleAsset(selectedAsset);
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

  // Subscribe to Real-Time Market Stream for currently selected asset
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

  // Update Strategy Signal Display & Perform Real-Time Signal Reversal / SL/TP Monitoring
  useEffect(() => {
    if (!candles || candles.length < 25 || loadedCandleAsset.toUpperCase() !== selectedAsset.toUpperCase()) {
      return;
    }

    const evalResult = evaluateStrategy(candles, selectedStrategy);
    setAnalysis(evalResult);

    const price = currentPrice || evalResult.recommendedEntry;
    const symbolKey = selectedAsset.toUpperCase();
    const isFlagged = botTargetStocks.includes(symbolKey);

    // REAL-TIME SIGNAL REVERSAL FOR VIEWED STOCK
    if (autoBotEnabled && isFlagged && !isExecutingRef.current.has(symbolKey)) {
      const existingPos = account.positions.find(
        (p) => p.asset.toUpperCase() === symbolKey
      );

      if (
        (evalResult.signal === 'BUY' || evalResult.signal === 'SELL') &&
        evalResult.confidence >= 70
      ) {
        // Case 1: No active position -> Open position!
        if (!existingPos) {
          if (account.positions.length < 10) {
            isExecutingRef.current.add(symbolKey);
            executeBotTradeForAsset(
              symbolKey,
              evalResult.signal,
              price,
              evalResult.stopLoss,
              evalResult.takeProfit
            ).finally(() => isExecutingRef.current.delete(symbolKey));
          }
        }
        // Case 2: Active position exists, BUT signal reversed -> Flip trade immediately!
        else if (existingPos.type !== evalResult.signal) {
          isExecutingRef.current.add(symbolKey);
          (async () => {
            await closePositionMongoDB(
              existingPos.id,
              price,
              `Signal Reversed to ${evalResult.signal} 🔄`
            );
            await executeBotTradeForAsset(
              symbolKey,
              evalResult.signal,
              price,
              evalResult.stopLoss,
              evalResult.takeProfit
            );
          })().finally(() => isExecutingRef.current.delete(symbolKey));
        }
      }
    }

    checkPositionSLTP(price);
  }, [candles, currentPrice, selectedStrategy, selectedAsset, loadedCandleAsset, account.positions, autoBotEnabled, botTargetStocks]);

  // 🤖 BACKGROUND MULTI-STOCK BOT SCANNER: Handles all other non-viewed flagged stocks
  useEffect(() => {
    if (!autoBotEnabled || botTargetStocks.length === 0) return;

    const runBackgroundScanPass = async () => {
      for (const bgAsset of botTargetStocks) {
        const symbolKey = bgAsset.toUpperCase();
        if (symbolKey === selectedAsset.toUpperCase()) continue; // Handled by real-time viewer effect above

        if (isExecutingRef.current.has(symbolKey)) continue;

        try {
          isExecutingRef.current.add(symbolKey);

          const res = await fetchHistoricalCandles(symbolKey, selectedTimeframe, 60);
          if (res && res.candles && res.candles.length >= 25) {
            const evalResult = evaluateStrategy(res.candles, selectedStrategy);

            if (
              (evalResult.signal === 'BUY' || evalResult.signal === 'SELL') &&
              evalResult.confidence >= 70
            ) {
              const lastCandle = res.candles[res.candles.length - 1];
              const price = lastCandle.close;

              const existingPos = account.positions.find(
                (p) => p.asset.toUpperCase() === symbolKey
              );

              if (!existingPos) {
                if (account.positions.length < 10) {
                  await executeBotTradeForAsset(
                    symbolKey,
                    evalResult.signal,
                    price,
                    evalResult.stopLoss,
                    evalResult.takeProfit
                  );
                }
              } else if (existingPos.type !== evalResult.signal) {
                await closePositionMongoDB(
                  existingPos.id,
                  price,
                  `Signal Reversed to ${evalResult.signal} 🔄`
                );
                await executeBotTradeForAsset(
                  symbolKey,
                  evalResult.signal,
                  price,
                  evalResult.stopLoss,
                  evalResult.takeProfit
                );
              }
            }
          }
        } catch (e) {
        } finally {
          isExecutingRef.current.delete(symbolKey);
        }
      }
    };

    runBackgroundScanPass();
    const backgroundScanInterval = setInterval(runBackgroundScanPass, 3000);

    return () => clearInterval(backgroundScanInterval);
  }, [autoBotEnabled, account.positions, botTargetStocks, selectedTimeframe, selectedStrategy, selectedAsset]);

  // Execute Bot Trade for Any Asset & Sync to MongoDB
  const executeBotTradeForAsset = async (targetAsset, type, price, sl, tp) => {
    if (account.positions.length >= 10) return;
    const tradeCapital = account.tokenBalance * 0.25;
    if (tradeCapital < 10) return;

    const amount = tradeCapital / price;
    const positionId = `BOT-${Date.now().toString().slice(-6)}`;

    const posData = {
      positionId,
      asset: targetAsset.toUpperCase(),
      type,
      entryPrice: price,
      amount,
      sl: sl || (type === 'BUY' ? price * 0.992 : price * 1.008), // 0.8% SL
      tp: tp || (type === 'BUY' ? price * 1.020 : price * 0.980), // 2.0% TP (1 : 2.5 RR)
      isBot: true,
    };

    const res = await openPositionMongoDB(posData);
    if (res && res.account) {
      setAccount(res.account);
    }
  };

  // Monitor SL & TP Hits ONLY for positions matching the currently active stock symbol
  const checkPositionSLTP = async (price) => {
    if (!account.positions || account.positions.length === 0) return;
    if (loadedCandleAsset.toUpperCase() !== selectedAsset.toUpperCase()) return;

    const matchingPositions = account.positions.filter(
      (p) => p.asset.toUpperCase() === selectedAsset.toUpperCase()
    );

    for (const pos of matchingPositions) {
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
          try { confetti({ particleCount: 50, spread: 60, origin: { y: 0.8 } }); } catch (e) {}
        }

        const res = await closePositionMongoDB(pos.id, exitPrice, triggerReason);
        if (res && res.account) {
          setAccount(res.account);
        }
      }
    }
  };

  // Manual Trade Execution in MongoDB
  const handleExecuteManualTrade = async (type, sizePct, slPct, tpPct) => {
    const price = currentPrice;
    if (!price || price <= 0) return;

    const tradeCapital = account.tokenBalance * (sizePct / 100);
    if (tradeCapital < 10) return;

    const amount = tradeCapital / price;
    const sl = type === 'BUY' ? price * (1 - slPct / 100) : price * (1 + slPct / 100);
    const tp = type === 'BUY' ? price * (1 + tpPct / 100) : price * (1 - tpPct / 100);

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
    };

    const res = await openPositionMongoDB(posData);
    if (res && res.account) {
      setAccount(res.account);
    }
  };

  // Manual Close Position in MongoDB
  const handleClosePosition = async (positionId) => {
    const pos = account.positions.find((p) => p.id === positionId);
    if (!pos) return;

    const price = pos.asset.toUpperCase() === selectedAsset.toUpperCase() ? currentPrice : pos.entryPrice;
    const pnl = pos.type === 'BUY'
      ? (price - pos.entryPrice) * pos.amount
      : (pos.entryPrice - price) * pos.amount;

    if (pnl > 0) {
      try { confetti({ particleCount: 60, spread: 70, origin: { y: 0.7 } }); } catch (e) {}
    }

    const res = await closePositionMongoDB(positionId, price, 'Manual Square Off');
    if (res && res.account) {
      setAccount(res.account);
    }
  };

  // Reset Account MongoDB Data
  const handleResetWallet = async () => {
    if (window.confirm('Reset Account & MongoDB Data back to 1,00,000 Tokens?')) {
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

  // Render Backtesting Studio View
  if (currentView === 'BACKTEST') {
    return (
      <BacktestPage
        onBackToDashboard={() => setCurrentView('DASHBOARD')}
      />
    );
  }

  // Render Main Dashboard View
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
        onOpenBacktest={() => setCurrentView('BACKTEST')}
        onOpenGuide={() => setIsGuideOpen(true)}
        onOpenAccountModal={() => setIsAccountModalOpen(true)}
        onResetWallet={handleResetWallet}
        autoBotEnabled={autoBotEnabled}
        setAutoBotEnabled={setAutoBotEnabled}
        account={account}
        botTargetStocks={botTargetStocks}
      />

      {/* Main Grid Workspace */}
      <main className="max-w-7xl mx-auto px-4 grid grid-cols-1 lg:grid-cols-3 gap-4">
        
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
            selectedAsset={selectedAsset}
            botTargetStocks={botTargetStocks}
            onToggleBotTargetStock={handleToggleBotTargetStock}
          />
        </div>

        {/* Bottom Full Width: Paper Trading Wallet & Token Ledger Log */}
        <div className="lg:col-span-3">
          <PaperTradingPanel
            portfolio={portfolioAdapter}
            currentPrice={currentPrice}
            selectedAsset={selectedAsset}
            onSelectAsset={setSelectedAsset}
            onExecuteManualTrade={handleExecuteManualTrade}
            onClosePosition={handleClosePosition}
            botTargetStocks={botTargetStocks}
            onToggleBotTargetStock={handleToggleBotTargetStock}
          />
        </div>

      </main>

      {/* Modals */}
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
