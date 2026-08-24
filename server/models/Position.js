import mongoose from 'mongoose';

const PositionSchema = new mongoose.Schema({
  positionId: { type: String, required: true, unique: true },
  accountId: { type: String, default: 'ACT-492104' },
  asset: { type: String, required: true },
  type: { type: String, required: true }, // BUY or SELL
  entryPrice: { type: Number, required: true },
  amount: { type: Number, required: true },
  sl: { type: Number, required: true },
  tp: { type: Number, required: true },
  isBot: { type: Boolean, default: false },
  entryCost: { type: Number, default: 0 },
  costPreset: { type: String, default: 'INDIAN_EQUITY_MIS_V1' },
  openTime: { type: Date, default: Date.now },
});

export default mongoose.models.Position || mongoose.model('Position', PositionSchema);

