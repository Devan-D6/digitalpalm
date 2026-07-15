import mongoose from 'mongoose';

const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'global', unique: true },
    yearOfAssessment: { type: Number, default: 2026 },
    epfEmployeeRate: { type: Number, default: 0.11 },
    epfReliefCap: { type: Number, default: 4000 },
    selfRelief: { type: Number, default: 9000 },
    spouseRelief: { type: Number, default: 4000 },
    disabledIndividualRelief: { type: Number, default: 7000 },
    disabledSpouseRelief: { type: Number, default: 6000 },
    childReliefPerChild: { type: Number, default: 2000 },
    childTertiaryRelief: { type: Number, default: 8000 },
    childDisabledRelief: { type: Number, default: 8000 },
    childDisabledStudyRelief: { type: Number, default: 16000 },
    nonResidentRate: { type: Number, default: 0.30 },
    specialSchemeRate: { type: Number, default: 0.15 },
    taxRebateThreshold: { type: Number, default: 35000 },
    taxRebateAmount: { type: Number, default: 400 },
    minPcb: { type: Number, default: 10 },
  },
  { timestamps: true }
);

// Always work with a single settings document.
settingsSchema.statics.getGlobal = async function () {
  let doc = await this.findOne({ key: 'global' });
  if (!doc) doc = await this.create({ key: 'global' });
  return doc;
};

export default mongoose.model('Settings', settingsSchema);
