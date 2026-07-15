import mongoose from 'mongoose';

const { Schema } = mongoose;
const Mixed = Schema.Types.Mixed;

// One imported/calculated row inside a batch.
const importRowSchema = new Schema(
  {
    rowNo: Number,
    empId: { type: String, trim: true },
    name: { type: String, trim: true },
    input: { type: Mixed },   // calculateMtdFull input object built from the file row
    result: { type: Mixed },  // result snapshot (key fields, or full result)
    warnings: { type: [String], default: [] },
  },
  { _id: false }
);

const importBatchSchema = new Schema(
  {
    fileName: { type: String, trim: true, default: '' },
    source: { type: String, enum: ['xlsx', 'csv', 'manual'], default: 'xlsx' },
    yearOfAssessment: { type: Number, index: true },
    rowCount: { type: Number, default: 0 },
    status: { type: String, enum: ['parsed', 'calculated', 'saved', 'error'], default: 'calculated' },
    warnings: { type: [String], default: [] },
    totals: {
      gross: { type: Number, default: 0 },
      epf: { type: Number, default: 0 },
      pcb: { type: Number, default: 0 },
      net: { type: Number, default: 0 },
    },
    rows: { type: [importRowSchema], default: [] },
    createdBy: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

importBatchSchema.index({ createdAt: -1 });

export default mongoose.model('ImportBatch', importBatchSchema);
