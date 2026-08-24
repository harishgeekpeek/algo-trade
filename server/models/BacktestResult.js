import mongoose from 'mongoose';

const BacktestResultSchema = new mongoose.Schema({
  backtestId: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  symbol: { type: String, required: true },
  exchange: { type: String, default: 'NSE' },
  timeframe: { type: String, required: true },
  startDate: { type: String, required: true },
  endDate: { type: String, required: true },
  strategy: { type: String, required: true },
  strategyParameters: { type: Object, default: {} },
  initialCapital: { type: Number, required: true },
  backtestConfiguration: { type: Object, required: true },
  executionAssumptions: { type: Object, required: true },
  transactionCostConfiguration: { type: Object, required: true },
  dataQuality: { type: Object, required: true },
  summaryMetrics: { type: Object, required: true },
  trades: { type: Array, default: [] },
  dailyPerformance: { type: Array, default: [] },
  equityCurve: { type: Array, default: [] },
  drawdownSeries: { type: Array, default: [] },
  signalsAuditLog: { type: Array, default: [] },
  signals: { type: Array, default: [] },
  benchmark: { type: Object, default: {} },
  executionTimeMs: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.models.BacktestResult || mongoose.model('BacktestResult', BacktestResultSchema);

