import mongoose from 'mongoose';

const { Schema } = mongoose;

// EPF rate set for one contributor category.
const epfCategorySchema = new Schema(
  {
    label: String,
    employee: Number,      // employee rate (e.g. 0.11)
    employerLow: Number,   // employer rate for wages <= 5,000
    employerHigh: Number,  // employer rate for wages > 5,000
  },
  { _id: false }
);

// Statutory contribution configuration (EPF / SOCSO / SKBBK / EIS), versioned by
// effectiveFrom. The Statutory Tables page and the contribution engine read the
// active document; falls back to built-in defaults if none exists.
const statutoryRateSchema = new Schema(
  {
    key: { type: String, default: 'current', trim: true }, // 'current' = active config
    effectiveFrom: { type: Date, default: () => new Date('2024-10-01') },
    active: { type: Boolean, default: true },
    wageCeiling: { type: Number, default: 6000 }, // SOCSO / EIS / SKBBK monthly ceiling

    epf: {
      reliefCap: { type: Number, default: 4000 },
      bracketStep: { type: Number, default: 20 },   // Third Schedule RM20 brackets
      roundUpToRinggit: { type: Boolean, default: true },
      employerThreshold: { type: Number, default: 5000 }, // <= uses employerLow, else employerHigh
      categories: {
        below60: { type: epfCategorySchema, default: () => ({ label: 'Below 60 — Malaysian / PR', employee: 0.11, employerLow: 0.13, employerHigh: 0.12 }) },
        age60_citizen: { type: epfCategorySchema, default: () => ({ label: '60 & above — Malaysian citizen', employee: 0, employerLow: 0.04, employerHigh: 0.04 }) },
        age60_pr: { type: epfCategorySchema, default: () => ({ label: '60 & above — PR', employee: 0.055, employerLow: 0.065, employerHigh: 0.06 }) },
        foreign: { type: epfCategorySchema, default: () => ({ label: 'Foreign worker (from Oct 2025)', employee: 0.02, employerLow: 0.02, employerHigh: 0.02 }) },
      },
    },

    socso: {
      method: { type: String, default: 'band-midpoint' },
      rounding: { type: String, default: 'nearest-5sen-even' },
      cat1: {
        employmentInjury: { type: Number, default: 0.0125 }, // employer
        invalidity: { type: Number, default: 0.005 },         // employer & employee each
      },
      cat2: {
        employmentInjury: { type: Number, default: 0.0125 }, // employer only
      },
    },

    eis: {
      employee: { type: Number, default: 0.002 },
      employer: { type: Number, default: 0.002 },
      minAge: { type: Number, default: 18 },
      maxAge: { type: Number, default: 60 },
    },

    skbbk: {
      label: { type: String, default: 'SOCSO Lindung 24 Jam (SKBBK)' },
      employeeBorne: { type: Boolean, default: true },
      effectiveFrom: { type: Date, default: () => new Date('2026-06-01') },
      activePhase: { type: Number, default: 1, min: 1, max: 3 },
      phases: {
        type: Map,
        of: Number,
        default: () => ({ 1: 0.0075, 2: 0.01, 3: 0.0125 }),
      },
      rounding: { type: String, default: 'nearest-5sen-up' },
      provisional: { type: Boolean, default: true },
    },

    source: { type: String, default: 'KWSP Third Schedule; PERKESO Act 4 & Act 800' },
    notes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

statutoryRateSchema.index({ key: 1, effectiveFrom: -1 });

statutoryRateSchema.statics.getCurrent = async function () {
  let doc = await this.findOne({ key: 'current', active: true }).sort({ effectiveFrom: -1 });
  if (!doc) doc = await this.create({ key: 'current' });
  return doc;
};

export default mongoose.model('StatutoryRate', statutoryRateSchema);
