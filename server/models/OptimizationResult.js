import mongoose from 'mongoose';

const OptimizationResultSchema = new mongoose.Schema({
  optimizationId: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  symbol: { type: String, required: true },
  timeframe: { type: String, required: true },
  strategyId: { type: String, required: true },
  rankingMode: { type: String, required: true },
  totalCombinationsTested: { type: Number, required: true },
  bestParameters: { type: Object, required: true },
  stabilityAnalysis: { type: Object, required: true },
  trainingResult: { type: Object, required: true },
  validationResult: { type: Object, default: null },
  outOfSampleResult: { type: Object, default: null },
  walkForwardResult: { type: Object, default: null },
  monteCarloResult: { type: Object, default: null },
  executionTimeMs: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.models.OptimizationResult || mongoose.model('OptimizationResult', OptimizationResultSchema);

