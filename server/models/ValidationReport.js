import mongoose from 'mongoose';

const ValidationReportSchema = new mongoose.Schema({
  reportId: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  frozenStrategy: { type: Object, required: true },
  dataIntegrity: { type: Object, required: true },
  lookAheadBias: { type: Object, required: true },
  reproducibility: { type: Object, required: true },
  finalValidationStatus: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.models.ValidationReport || mongoose.model('ValidationReport', ValidationReportSchema);

