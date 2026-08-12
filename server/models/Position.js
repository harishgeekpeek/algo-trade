import mongoose from 'mongoose';

const PositionSchema = new mongoose.Schema({
  positionId: { type: String, required: true, unique: true },
  accountId: { type: String, required: true },
  asset: { type: String, required: true },
  type: { type: String, enum: ['BUY', 'SELL'], required: true },
  entryPrice: { type: Number, required: true },
  amount: { type: Number, required: true },
  sl: { type: Number, required: true },
  tp: { type: Number, required: true },
  isBot: { type: Boolean, default: false },
  openTime: { type: Date, default: Date.now }
});

export default mongoose.model('Position', PositionSchema);
