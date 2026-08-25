import mongoose from "mongoose";

const AuthSessionSchema = new mongoose.Schema({
  token: { type: String, required: true, unique: true, index: true },
  refreshToken: { type: String, default: null, index: true },
  userId: { type: String, required: true, index: true },
  accountId: { type: String, required: true, index: true },
  email: { type: String, required: true },
  name: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  createdAt: { type: Date, default: Date.now },
  lastAccessedAt: { type: Date, default: Date.now },
});

// TTL index to automatically purge expired sessions from MongoDB
AuthSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.AuthSession || mongoose.model("AuthSession", AuthSessionSchema);
