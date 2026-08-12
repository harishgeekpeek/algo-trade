import mongoose from 'mongoose';

const LedgerSchema = new mongoose.Schema({
  txId: { type: String, required: true },
  accountId: { type: String, required: true },
  type: { type: String, required: true },
  description: { type: String, required: true },
  amount: { type: Number, required: true },
  balanceAfter: { type: Number, required: true },
  timestamp: { type: Date, default: Date.now }
});

export default mongoose.model('Ledger', LedgerSchema);
