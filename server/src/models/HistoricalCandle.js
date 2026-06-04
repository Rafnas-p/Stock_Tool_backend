import mongoose from 'mongoose';

/** Cached OHLCV rows keyed by Yahoo-style symbol (e.g. RELIANCE.NS) */
const candleSchema = new mongoose.Schema(
  {
    symbol: { type: String, required: true, index: true },
    interval: { type: String, required: true },
    rangeKey: { type: String, required: true },
    t: { type: Number, required: true },
    o: Number,
    h: Number,
    l: Number,
    c: Number,
    v: Number,
  },
  { timestamps: true }
);

candleSchema.index({ symbol: 1, interval: 1, rangeKey: 1, t: 1 }, { unique: true });

export default mongoose.model('HistoricalCandle', candleSchema);
