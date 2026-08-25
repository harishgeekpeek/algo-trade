import mongoose from 'mongoose';

const PaperSessionSchema = new mongoose.Schema({
  sessionId: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  accountId: { type: String, default: 'ACT-492104', index: true },
  tradingMode: { type: String, default: 'PAPER' },
  status: { type: String, default: 'CREATED' },
  symbols: { type: Array, required: true },
  timeframe: { type: String, required: true },
  strategy: { type: String, required: true },
  strategyVersion: { type: String, default: 'SC-1.0' },
  backtestId: { type: String, default: null },
  optimizationRunId: { type: String, default: null },
  initialCapital: { type: Number, required: true },
  currentCapital: { type: Number, required: true },
  realizedPnL: { type: Number, default: 0 },
  trades: { type: Array, default: [] },
  openPositions: { type: Array, default: [] },
  pendingOrders: { type: Array, default: [] },
  signalsAuditLog: { type: Array, default: [] },
  riskEngineState: { type: Object, default: {} },
  processedCandles: { type: Array, default: [] },
  lastProcessedTimestamps: { type: Array, default: [] },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.models.PaperSession || mongoose.model('PaperSession', PaperSessionSchema);
