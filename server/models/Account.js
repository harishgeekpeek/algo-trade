import mongoose from 'mongoose';

const AccountSchema = new mongoose.Schema({
  userId: { type: String, default: 'ACT-492104', index: true },
  username: { type: String, default: 'Trader Harish' },
  accountId: { type: String, default: 'ACT-492104', unique: true, index: true },
  accountType: { type: String, default: 'PAPER' },
  tokenBalance: { type: Number, default: 100000 },
  initialTokens: { type: Number, default: 100000 },
  availableCapital: { type: Number, default: 100000 },
  reservedCapital: { type: Number, default: 0 },
  realizedPnL: { type: Number, default: 0 },
  winCount: { type: Number, default: 0 },
  lossCount: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.models.Account || mongoose.model('Account', AccountSchema);
