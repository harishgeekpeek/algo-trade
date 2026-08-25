import mongoose from 'mongoose';

const LedgerSchema = new mongoose.Schema({
  txId: { type: String, required: true, unique: true, index: true },
  userId: { type: String, default: 'ACT-492104', index: true },
  accountId: { type: String, default: 'ACT-492104', index: true },
  type: { type: String, required: true },
  description: { type: String, required: true },
  amount: { type: Number, required: true },
  balanceAfter: { type: Number, required: true },
  timestamp: { type: Date, default: Date.now },
});

export default mongoose.models.Ledger || mongoose.model('Ledger', LedgerSchema);
