import React, { useState, useEffect } from 'react';
import { 
  ArrowUpRight, 
  ArrowDownRight, 
  Layers, 
  History, 
  Sliders,
  XOctagon,
  Eye,
  Star,
  Plus,
  Trash2
} from 'lucide-react';
import { subscribeLiveKline } from '../services/marketData';

export default function PaperTradingPanel({
  portfolio,
  currentPrice,
  selectedAsset,
  onSelectAsset,
  onExecuteManualTrade,
  onClosePosition,
  botTargetStocks = [],
  onToggleBotTargetStock,
}) {
  const [tradeSizePct, setTradeSizePct] = useState(25);
  const [stopLossPct, setStopLossPct] = useState(1.0);
  const [takeProfitPct, setTakeProfitPct] = useState(2.0);
  const [activeTab, setActiveTab] = useState('POSITIONS');

  // Background ticker prices for all active stocks in portfolio
  const [assetPrices, setAssetPrices] = useState({});

  const { balance, positions, tradeHistory, realizedPnL, winCount, lossCount } = portfolio;

  // Update live asset prices for all open trades in background
  useEffect(() => {
    if (!positions || positions.length === 0) return;

    const unsubs = [];
    const uniqueAssets = Array.from(new Set(positions.map((p) => p.asset.toUpperCase())));

    uniqueAssets.forEach((symbol) => {
      const unsub = subscribeLiveKline(symbol, '1m', (tick) => {
        setAssetPrices((prev) => ({
          ...prev,
          [symbol]: tick.close,
        }));
      });
      unsubs.push(unsub);
    });

    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [positions]);

  // Sync current price of selected asset
  useEffect(() => {
    if (selectedAsset && currentPrice > 0) {
      setAssetPrices((prev) => ({
        ...prev,
        [selectedAsset.toUpperCase()]: currentPrice,
      }));
    }
  }, [selectedAsset, currentPrice]);

  // Compute total unrealized P&L across ALL active positions using live ticker prices
  let unrealizedPnL = 0;
  positions.forEach((pos) => {
    const symbolKey = pos.asset.toUpperCase();
    const livePrice = assetPrices[symbolKey] || (symbolKey === selectedAsset.toUpperCase() ? currentPrice : pos.entryPrice);
    if (pos.type === 'BUY') {
      unrealizedPnL += (livePrice - pos.entryPrice) * pos.amount;
    } else {
      unrealizedPnL += (pos.entryPrice - livePrice) * pos.amount;
    }
  });

  const totalEquity = balance + unrealizedPnL;
  const totalTrades = winCount + lossCount;
  const winRate = totalTrades > 0 ? ((winCount / totalTrades) * 100).toFixed(1) : '0.0';

  const positionCost = (balance * (tradeSizePct / 100));

  // Close All Active Positions
  const handleCloseAllPositions = () => {
    if (positions.length === 0) return;
    if (window.confirm(`Square Off ALL ${positions.length} active positions now?`)) {
      positions.forEach((pos) => onClosePosition(pos.id));
    }
  };

  const isCurrentAssetFlagged = botTargetStocks.includes(selectedAsset?.toUpperCase());

  return (
    <div className="glass-panel p-4 flex flex-col h-full">
      
      {/* Account Metrics Header in ₹ INR */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4 p-3 bg-gray-900/90 rounded-xl border border-gray-800 font-mono text-xs">
        <div>
          <span className="text-[10px] text-gray-400 block font-sans uppercase">Total Portfolio Equity</span>
          <span className="text-base font-bold text-white">₹{totalEquity.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
        </div>

        <div>
          <span className="text-[10px] text-gray-400 block font-sans uppercase">Available Balance</span>
          <span className="text-base font-bold text-gray-300">₹{balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
        </div>

        <div>
          <span className="text-[10px] text-gray-400 block font-sans uppercase">Live Unsettled P&L (All Positions)</span>
          <span className={`text-base font-bold ${unrealizedPnL >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
            {unrealizedPnL >= 0 ? '+' : ''}₹{unrealizedPnL.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </span>
        </div>

        <div>
          <span className="text-[10px] text-gray-400 block font-sans uppercase">Win Rate / Realized P&L</span>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-orange-400">{winRate}%</span>
            <span className={`text-xs font-bold ${realizedPnL >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
              ({realizedPnL >= 0 ? '+' : ''}₹{realizedPnL.toLocaleString('en-IN', { minimumFractionDigits: 2 })})
            </span>
          </div>
        </div>
      </div>

      {/* Flagged Bot Target Watchlist Bar */}
      <div className="p-3 bg-gray-900/90 rounded-xl border border-gray-800 mb-4 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-white flex items-center gap-1.5">
            <Star size={14} className="fill-emerald-400 text-emerald-400" />
            Active Bot Target Watchlist ({botTargetStocks.length} Flagged Stocks)
          </span>
          
          <button
            onClick={() => onToggleBotTargetStock && onToggleBotTargetStock(selectedAsset)}
            className={`px-2.5 py-1 rounded text-[11px] font-bold transition flex items-center gap-1 border ${
              isCurrentAssetFlagged
                ? 'bg-red-500/20 text-red-400 border-red-500/30 hover:bg-red-500/30'
                : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/30'
            }`}
          >
            {isCurrentAssetFlagged ? (
              <>
                <Trash2 size={12} />
                <span>Unflag {selectedAsset}</span>
              </>
            ) : (
              <>
                <Plus size={12} />
                <span>Flag {selectedAsset} for Bot</span>
              </>
            )}
          </button>
        </div>

        {/* Flagged Badges */}
        <div className="flex items-center flex-wrap gap-1.5">
          {botTargetStocks.length === 0 ? (
            <span className="text-xs text-gray-500 italic">No stocks flagged yet. Click "Flag [Stock] for Bot" to add stocks for automatic bot trading.</span>
          ) : (
            botTargetStocks.map((sym) => (
              <div
                key={sym}
                className="flex items-center gap-1 px-2.5 py-1 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-xs font-mono font-bold text-emerald-400 shadow-sm"
              >
                <button
                  onClick={() => onSelectAsset && onSelectAsset(sym)}
                  className="hover:underline flex items-center gap-1"
                >
                  <Star size={12} className="fill-emerald-400" />
                  <span>{sym}</span>
                </button>
                <button
                  onClick={() => onToggleBotTargetStock && onToggleBotTargetStock(sym)}
                  className="ml-1 text-gray-500 hover:text-red-400 font-sans text-xs px-1"
                  title={`Remove ${sym} from Bot Targets`}
                >
                  ✕
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Order Controls */}
      <div className="p-3 bg-gray-900/60 rounded-xl border border-gray-800 mb-4">
        <div className="flex items-center justify-between mb-2 text-xs font-semibold text-gray-300">
          <span className="flex items-center gap-1.5">
            <Sliders size={14} className="text-orange-400" />
            Place Trade Order for <strong className="text-orange-400 font-mono text-sm">{selectedAsset}</strong>
          </span>
          <span className="text-gray-400 font-mono">Position Size: ₹{positionCost.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
        </div>

        {/* Sliders */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3 text-xs">
          <div>
            <label className="text-[11px] text-gray-400 block mb-1">
              Capital Allocation: <strong className="text-white">{tradeSizePct}% Balance</strong>
            </label>
            <input
              type="range"
              min="5"
              max="100"
              step="5"
              value={tradeSizePct}
              onChange={(e) => setTradeSizePct(Number(e.target.value))}
              className="w-full accent-orange-500 cursor-pointer"
            />
          </div>

          <div>
            <label className="text-[11px] text-gray-400 block mb-1">
              Stop Loss (SL): <strong className="text-red-400">{stopLossPct}%</strong>
            </label>
            <input
              type="range"
              min="0.2"
              max="5"
              step="0.1"
              value={stopLossPct}
              onChange={(e) => setStopLossPct(Number(e.target.value))}
              className="w-full accent-red-500 cursor-pointer"
            />
          </div>

          <div>
            <label className="text-[11px] text-gray-400 block mb-1">
              Take Profit (TP): <strong className="text-emerald-400">{takeProfitPct}%</strong>
            </label>
            <input
              type="range"
              min="0.5"
              max="10"
              step="0.5"
              value={takeProfitPct}
              onChange={(e) => setTakeProfitPct(Number(e.target.value))}
              className="w-full accent-emerald-500 cursor-pointer"
            />
          </div>
        </div>

        {/* Buy & Sell Buttons */}
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => onExecuteManualTrade('BUY', tradeSizePct, stopLossPct, takeProfitPct)}
            className="btn-buy w-full text-sm"
          >
            <ArrowUpRight size={18} />
            <span>BUY / LONG ({selectedAsset})</span>
          </button>

          <button
            onClick={() => onExecuteManualTrade('SELL', tradeSizePct, stopLossPct, takeProfitPct)}
            className="btn-sell w-full text-sm"
          >
            <ArrowDownRight size={18} />
            <span>SELL / SHORT ({selectedAsset})</span>
          </button>
        </div>
      </div>

      {/* Tabs Header & Close All Control */}
      <div className="flex items-center justify-between border-b border-gray-800 pb-2 mb-3">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('POSITIONS')}
            className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 ${
              activeTab === 'POSITIONS'
                ? 'bg-orange-600/20 text-orange-400 border border-orange-500/30'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Layers size={14} />
            Active Positions ({positions.length})
          </button>

          <button
            onClick={() => setActiveTab('HISTORY')}
            className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 ${
              activeTab === 'HISTORY'
                ? 'bg-orange-600/20 text-orange-400 border border-orange-500/30'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <History size={14} />
            Trade History Log ({tradeHistory.length})
          </button>
        </div>

        {/* Close All Button */}
        {positions.length > 1 && activeTab === 'POSITIONS' && (
          <button
            onClick={handleCloseAllPositions}
            className="px-2.5 py-1 bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/40 rounded-lg text-xs font-bold transition flex items-center gap-1"
          >
            <XOctagon size={13} />
            <span>Close ALL ({positions.length}) Positions</span>
          </button>
        )}
      </div>

      {/* Table Content */}
      <div className="flex-1 overflow-y-auto max-h-[240px]">
        {activeTab === 'POSITIONS' ? (
          positions.length === 0 ? (
            <div className="text-center py-8 text-gray-500 text-xs">
              No active positions in your portfolio. Place a manual order or enable ALGO BOT!
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-gray-800 text-[10px] text-gray-400 font-sans uppercase">
                  <th className="py-2 px-2">Stock/Asset</th>
                  <th className="py-2 px-2">Type</th>
                  <th className="py-2 px-2">Entry Price</th>
                  <th className="py-2 px-2">Current</th>
                  <th className="py-2 px-2">Live P&L (₹)</th>
                  <th className="py-2 px-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {positions.map((pos) => {
                  const symbolKey = pos.asset.toUpperCase();
                  const isCurrentlyViewed = symbolKey === selectedAsset.toUpperCase();
                  const livePrice = assetPrices[symbolKey] || (isCurrentlyViewed ? currentPrice : pos.entryPrice);
                  
                  const pnl = pos.type === 'BUY'
                    ? (livePrice - pos.entryPrice) * pos.amount
                    : (pos.entryPrice - livePrice) * pos.amount;
                  const pnlPct = (pnl / (pos.entryPrice * pos.amount)) * 100;

                  return (
                    <tr key={pos.id} className="border-b border-gray-800/60 hover:bg-gray-800/40">
                      <td className="py-2 px-2 font-bold text-white flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onSelectAsset) onSelectAsset(symbolKey);
                          }}
                          className="hover:text-orange-400 flex items-center gap-1 transition"
                          title="Switch main chart to this stock"
                        >
                          <Eye size={13} className="text-gray-400 hover:text-orange-400" />
                          <span>{pos.asset}</span>
                        </button>
                        {pos.isBot && <span className="text-[9px] bg-blue-500/20 text-blue-400 border border-blue-500/30 px-1 rounded">BOT</span>}
                      </td>
                      <td className="py-2 px-2">
                        <span className={`badge ${pos.type === 'BUY' ? 'badge-green' : 'badge-red'}`}>
                          {pos.type}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-gray-300">₹{pos.entryPrice.toLocaleString('en-IN')}</td>
                      <td className="py-2 px-2 text-gray-300">₹{livePrice.toLocaleString('en-IN')}</td>
                      <td className={`py-2 px-2 font-bold ${pnl >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                        {pnl >= 0 ? '+' : ''}₹{pnl.toLocaleString('en-IN', { minimumFractionDigits: 2 })} ({pnlPct.toFixed(2)}%)
                      </td>
                      <td className="py-2 px-2 text-right space-x-1">
                        {!isCurrentlyViewed && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onSelectAsset) onSelectAsset(symbolKey);
                            }}
                            className="px-2 py-1 bg-gray-800 hover:bg-gray-700 text-orange-400 rounded border border-gray-700 text-[10px] font-sans font-semibold transition"
                          >
                            View Chart
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onClosePosition(pos.id);
                          }}
                          className="px-2 py-1 bg-gray-800 hover:bg-red-900/50 text-red-400 rounded border border-gray-700 hover:border-red-600 text-[10px] font-sans font-semibold transition"
                        >
                          Square Off
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )
        ) : (
          tradeHistory.length === 0 ? (
            <div className="text-center py-8 text-gray-500 text-xs">
              No trade log history recorded yet.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-gray-800 text-[10px] text-gray-400 font-sans uppercase">
                  <th className="py-2 px-2">ID</th>
                  <th className="py-2 px-2">Type</th>
                  <th className="py-2 px-2">Entry / Exit</th>
                  <th className="py-2 px-2">P&L (₹)</th>
                  <th className="py-2 px-2">Trigger Reason</th>
                </tr>
              </thead>
              <tbody>
                {tradeHistory.slice().reverse().map((trade) => (
                  <tr key={trade.id} className="border-b border-gray-800/60 hover:bg-gray-800/40">
                    <td className="py-2 px-2 text-gray-400">{trade.id}</td>
                    <td className="py-2 px-2">
                      <span className={`badge ${trade.type === 'BUY' ? 'badge-green' : 'badge-red'}`}>
                        {trade.type}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-gray-300">
                      ₹{trade.entryPrice.toLocaleString('en-IN')} → ₹{trade.exitPrice.toLocaleString('en-IN')}
                    </td>
                    <td className={`py-2 px-2 font-bold ${trade.pnl >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                      {trade.pnl >= 0 ? '+' : ''}₹{trade.pnl.toLocaleString('en-IN', { minimumFractionDigits: 2 })} ({trade.pnlPct.toFixed(2)}%)
                    </td>
                    <td className="py-2 px-2 text-gray-400 font-sans text-[11px]">{trade.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        )}
      </div>
    </div>
  );
}
