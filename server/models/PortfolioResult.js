import mongoose from 'mongoose';

const PortfolioResultSchema = new mongoose.Schema({
  portfolioId: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  initialCapital: { type: Number, required: true },
  portfolioNetPnl: { type: Number, required: true },
  portfolioReturnPct: { type: Number, required: true },
  symbolResults: { type: Array, default: [] },
  correlationMatrix: { type: Array, default: [] },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.models.PortfolioResult || mongoose.model('PortfolioResult', PortfolioResultSchema);

