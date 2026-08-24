import mongoose from 'mongoose';

const PaperValidationSnapshotSchema = new mongoose.Schema({
  snapshotId: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  strategyVersion: { type: String, default: 'SC-1.0' },
  tradingMode: { type: String, default: 'PAPER' },
  summaryMetrics: { type: Object, required: true },
  gatesEvaluation: { type: Object, required: true },
  rollingPerformance: { type: Object, required: true },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.models.PaperValidationSnapshot || mongoose.model('PaperValidationSnapshot', PaperValidationSnapshotSchema);

