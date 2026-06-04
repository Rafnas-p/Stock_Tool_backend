import mongoose from 'mongoose';

/**
 * Cache AI-style analysis payloads to reduce API calls and CPU.
 * TTL index auto-deletes documents after expiresAt.
 */
const analysisCacheSchema = new mongoose.Schema(
  {
    symbol: { type: String, required: true, uppercase: true, trim: true, index: true },
    range: { type: String, required: true, uppercase: true, trim: true, index: true },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

analysisCacheSchema.index({ symbol: 1, range: 1 }, { unique: true });
analysisCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('AnalysisCache', analysisCacheSchema);

