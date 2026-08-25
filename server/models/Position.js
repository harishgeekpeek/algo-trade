import mongoose from 'mongoose';

const PositionSchema = new mongoose.Schema({
  positionId: { type: String, required: true, unique: true, index: true },
  userId: { type: String, default: 'ACT-492104', index: true },
  accountId: { type: String, default: 'ACT-492104', index: true },
  asset: { type: String, required: true },
  symbol: { type: String, default: null },
  side: { type: String, enum: ['BUY', 'SELL'], required: true, default: 'BUY', index: true },
  type: { type: String, default: 'BUY' }, // Backward compatibility alias
  rawEntryPrice: { type: Number, default: null },
  entryPrice: { type: Number, required: true },
  quantity: { type: Number, default: null },
  amount: { type: Number, required: true },
  sl: { type: Number, required: true },
  tp: { type: Number, required: true },
  isBot: { type: Boolean, default: false },
  entryCost: { type: Number, default: 0 },
  entrySlippagePct: { type: Number, default: 0 },
  entrySlippageAmount: { type: Number, default: 0 },
  costPreset: { type: String, default: 'INDIAN_EQUITY_MIS_V1' },
  openTime: { type: Date, default: Date.now },
});

export default mongoose.models.Position || mongoose.model('Position', PositionSchema);
