import React from 'react';
import { X, BookOpen, ShieldCheck, CheckCircle2, TrendingUp, Cpu, IndianRupee } from 'lucide-react';

export default function EducationalGuide({ isOpen, onClose }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="glass-panel w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden border border-gray-700 shadow-2xl">
        
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-800 bg-gray-900/90">
          <div className="flex items-center gap-2">
            <BookOpen className="text-orange-400" size={20} />
            <h2 className="font-bold text-white text-base">Beginner's Guide to Algo Trading in India (NSE / BSE)</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6 text-sm text-gray-300">
          
          {/* Section 1: How the Bot Works */}
          <div className="p-4 bg-gray-900/80 rounded-xl border border-gray-800 space-y-2">
            <h3 className="font-bold text-white text-base flex items-center gap-2">
              <Cpu className="text-orange-400" size={18} />
              1. How Does the Trading Bot Work?
            </h3>
            <p>
              Instead of manually watching stock prices all day, an <strong>Algo Trading Bot</strong> follows mathematical rules automatically:
            </p>
            <ol className="list-decimal list-inside text-xs text-gray-300 space-y-1 mt-1 font-mono">
              <li><strong>Scans Chart Indicators:</strong> Evaluates Exponential Moving Averages (EMA), RSI, and MACD in real time.</li>
              <li><strong>Generates Signal:</strong> Triggers a <span className="text-emerald-400 font-bold">BUY SIGNAL</span> when bullish momentum forms, or <span className="text-red-400 font-bold">SELL SIGNAL</span> when overbought.</li>
              <li><strong>Executes Order:</strong> Places the trade automatically with predefined **Stop Loss (SL)** and **Take Profit (TP)** targets in ₹ (INR).</li>
            </ol>
          </div>

          {/* Section 2: What is Paper Trading */}
          <div className="p-4 bg-gray-900/80 rounded-xl border border-gray-800 space-y-2">
            <h3 className="font-bold text-white text-base flex items-center gap-2">
              <ShieldCheck className="text-emerald-400" size={18} />
              2. What is Paper Trading? (Virtual ₹1,00,000 Wallet)
            </h3>
            <p>
              Before risking real hard-earned money in the Indian Stock Market, <strong>Paper Trading</strong> gives you <strong>₹1,00,000 (1 Lakh Rupees) virtual balance</strong> to test your bot on real live NSE stock prices.
            </p>
            <p className="text-xs text-gray-400">
              ✅ Zero Risk • Live Indian Prices (Reliance, TCS, Nifty) • Test if your bot makes Profit or Loss over time!
            </p>
          </div>

          {/* Section 3: Connecting to Real Indian Brokers */}
          <div className="p-4 bg-gray-900/80 rounded-xl border border-gray-800 space-y-2">
            <h3 className="font-bold text-white text-base flex items-center gap-2">
              <IndianRupee className="text-blue-400" size={18} />
              3. How to Connect to Real Indian Brokers (When Ready)
            </h3>
            <p className="text-xs text-gray-300">
              Once you test your strategy on this simulator and confirm consistent profits, you can connect your code to real Indian broker APIs:
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono mt-2">
              <div className="p-2 bg-gray-800 rounded-lg text-center font-bold text-orange-400">Zerodha Kite API</div>
              <div className="p-2 bg-gray-800 rounded-lg text-center font-bold text-blue-400">Angel One SmartAPI</div>
              <div className="p-2 bg-gray-800 rounded-lg text-center font-bold text-emerald-400">Dhan API</div>
              <div className="p-2 bg-gray-800 rounded-lg text-center font-bold text-purple-400">Upstox API</div>
            </div>
          </div>

          {/* Section 4: Key Terms Explained */}
          <div className="p-4 bg-gray-900/80 rounded-xl border border-gray-800 space-y-2">
            <h3 className="font-bold text-white text-base flex items-center gap-2">
              <TrendingUp className="text-purple-400" size={18} />
              4. Key Terms for Beginners
            </h3>
            <ul className="space-y-2 text-xs">
              <li className="p-2 bg-gray-800/60 rounded-lg">
                <strong className="text-orange-400">EMA Crossover (Golden Cross):</strong>
                <p className="text-gray-300">When short-term trend line crosses above long-term trend line, stock price usually shoots UP.</p>
              </li>
              <li className="p-2 bg-gray-800/60 rounded-lg">
                <strong className="text-emerald-400">RSI (Relative Strength Index):</strong>
                <p className="text-gray-300">If RSI &lt; 30, stock is heavily oversold (Best time to BUY). If RSI &gt; 70, stock is overbought (Best time to SELL).</p>
              </li>
              <li className="p-2 bg-gray-800/60 rounded-lg">
                <strong className="text-red-400">Stop Loss (SL) & Take Profit (TP):</strong>
                <p className="text-gray-300"><strong>Stop Loss</strong> closes your trade if price drops by e.g. 1% to protect your wallet. <strong>Take Profit</strong> locks in your gain when target is hit!</p>
              </li>
            </ul>
          </div>

          {/* Section 5: How to start */}
          <div className="p-4 bg-emerald-950/40 border border-emerald-500/30 rounded-xl space-y-2">
            <h3 className="font-bold text-emerald-400 text-sm flex items-center gap-2">
              <CheckCircle2 size={16} />
              How to Start Testing Right Now:
            </h3>
            <ol className="list-decimal list-inside text-xs space-y-1 text-gray-300 font-medium">
              <li>Select your favorite Indian stock (e.g. <strong>RELIANCE</strong>, <strong>TCS</strong>, <strong>INFY</strong>, or <strong>NIFTY50</strong>).</li>
              <li>Observe live signals generated by the <strong>Indian Algo Engine</strong>.</li>
              <li>Click <strong>"ALGO BOT: AUTO-TRADING ON 🤖"</strong> to let the bot trade automatically!</li>
              <li>Or click <strong>"BUY (₹)"</strong> / <strong>"SELL (₹)"</strong> manually to test your own trading skills.</li>
              <li>Check your <strong>Win Rate %</strong> and <strong>Net Profit in ₹</strong> in your Paper Portfolio!</li>
            </ol>
          </div>

        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-800 bg-gray-900/90 text-right">
          <button onClick={onClose} className="btn-primary text-xs">
            Got it, Let's Start Testing Indian Stocks! 🚀
          </button>
        </div>

      </div>
    </div>
  );
}
