import mongoose from 'mongoose';

const ExperimentSchema = new mongoose.Schema({
  experimentId: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  symbol: { type: String, required: true },
  timeframe: { type: String, required: true },
  strategyVersion: { type: String, default: 'SC-1.0' },
  config: { type: Object, required: true },
  results: { type: Array, default: [] },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.models.Experiment || mongoose.model('Experiment', ExperimentSchema);

