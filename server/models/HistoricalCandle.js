import mongoose from 'mongoose';

const historicalCandleSchema = new mongoose.Schema(
  {
    symbol: {
      type: String,
      required: true,
      uppercase: true,
      index: true,
      trim: true,
    },
    timeframe: {
      type: String,
      required: true,
      enum: ['1m', '5m', '15m', '30m', '1h', '1d'],
      index: true,
    },
    time: {
      type: Number,
      required: true,
      index: true,
    },
    timeStr: {
      type: String,
    },
    open: {
      type: Number,
      required: true,
    },
    high: {
      type: Number,
      required: true,
    },
    low: {
      type: Number,
      required: true,
    },
    close: {
      type: Number,
      required: true,
    },
    volume: {
      type: Number,
      default: 0,
    },
    source: {
      type: String,
      enum: ['YAHOO', 'CSV_UPLOAD', 'LIVE_INGESTION', 'ZERODHA_KITE', 'UPSTOX', 'TRUEDATA', 'CUSTOM_IMPORT'],
      default: 'YAHOO',
    },
  },
  {
    timestamps: true,
  }
);

// Compound Unique Index to prevent duplicate candlestick records
historicalCandleSchema.index({ symbol: 1, timeframe: 1, time: 1 }, { unique: true });

const HistoricalCandle = mongoose.models.HistoricalCandle || mongoose.model('HistoricalCandle', historicalCandleSchema);

export default HistoricalCandle;
