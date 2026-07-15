import mongoose from 'mongoose';

const taxBandSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true },
  lower: { type: Number, required: true },
  upper: { type: Number, required: true },
  base: { type: Number, required: true },
  rate: { type: Number, required: true },
  source: { type: String, default: 'HASiL Tax Rate page' },
});

taxBandSchema.index({ lower: 1 });

export default mongoose.model('TaxBand', taxBandSchema);
