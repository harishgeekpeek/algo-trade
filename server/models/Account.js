import mongoose from 'mongoose';

const AccountSchema = new mongoose.Schema({
  username: { type: String, default: 'Trader Harish' },
  accountId: { type: String, default: 'ACT-492104' },
  tokenBalance: { type: Number, default: 100000 },
  initialTokens: { type: Number, default: 100000 },
  realizedPnL: { type: Number, default: 0 },
  winCount: { type: Number, default: 0 },
  lossCount: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.models.Account || mongoose.model('Account', AccountSchema);

