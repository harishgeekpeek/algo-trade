import mongoose from 'mongoose';

const TradeHistorySchema = new mongoose.Schema({
  tradeId: { type: String, required: true },
  accountId: { type: String, required: true },
  asset: { type: String, required: true },
  type: { type: String, enum: ['BUY', 'SELL'], required: true },
  entryPrice: { type: Number, required: true },
  exitPrice: { type: Number, required: true },
  amount: { type: Number, required: true },
  pnl: { type: Number, required: true },
  pnlPct: { type: Number, required: true },
  reason: { type: String, required: true },
  closeTime: { type: Date, default: Date.now }
});

export default mongoose.model('TradeHistory', TradeHistorySchema);
