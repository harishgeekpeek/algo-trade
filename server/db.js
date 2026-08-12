import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/algo_trading_db';

export async function connectDB() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log(`✅ MongoDB Connected Successfully: ${MONGODB_URI}`);
  } catch (err) {
    console.error('❌ MongoDB Connection Error:', err.message);
  }
}

export default connectDB;
