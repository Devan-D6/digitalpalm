import mongoose from 'mongoose';

const { Schema } = mongoose;

// One row of the C.P.8D (per employee).
const cp8dRowSchema = new Schema(
  {
    no: Number,
    employee: { type: Schema.Types.ObjectId, ref: 'Employee' },
    employeeId: { type: String, trim: true },
    name: { type: String, trim: true },
    taxNo: { type: String, trim: true },
    icPassport: { type: String, trim: true },
    category: { type: String, trim: true },            // residence / marital category
    // Fields carried for the CP8D txt/CSV export (Pin. 2023 layout):
    maritalStatus: { type: String, trim: true },
    spouseWorking: { type: Boolean },
    numChildren: { type: Number, default: 0 },
    childRelief: { type: Number, default: 0 },          // qualifying child relief (no sen)
    taxBorneByEmployer: { type: Boolean, default: false },
    endDate: { type: Date },                            // date of retirement / end of contract
    cp8dStatusCode: { type: Number },                  // employee status 1..6 (override)
    isManagement: { type: Boolean },
    deceased: { type: Boolean },
    leftMalaysia: { type: Boolean },
    esos: { type: Number, default: 0 },
    taxExemptAllowances: { type: Number, default: 0 },
    tp1Relief: { type: Number, default: 0 },
    tp1Zakat: { type: Number, default: 0 },
    medicalInsurance: { type: Number, default: 0 },
    grossRemuneration: { type: Number, default: 0 },
    bik: { type: Number, default: 0 },
    vola: { type: Number, default: 0 },
    epfEmployee: { type: Number, default: 0 },
    socsoEmployee: { type: Number, default: 0 },
    eisEmployee: { type: Number, default: 0 },
    skbbk: { type: Number, default: 0 },
    mtd: { type: Number, default: 0 },                 // PCB / MTD
    cp38: { type: Number, default: 0 },
    zakat: { type: Number, default: 0 },
    totalRemuneration: { type: Number, default: 0 },
  },
  { _id: false }
);

// Borang C.P.8D — Statement of Remuneration of Employees, submitted with Form E.
// One document per year of assessment (status allows draft vs submitted).
const cp8dStatementSchema = new Schema(
  {
    yearOfAssessment: { type: Number, required: true, index: true },
    status: { type: String, enum: ['draft', 'submitted'], default: 'draft' },

    employer: {
      name: { type: String, trim: true, default: '' },
      eNumber: { type: String, trim: true, default: '' },
      mtdNumber: { type: String, trim: true, default: '' },
      address: { type: String, trim: true, default: '' },
    },

    employeeCount: { type: Number, default: 0 },
    rows: { type: [cp8dRowSchema], default: [] },

    totals: {
      grossRemuneration: { type: Number, default: 0 },
      bik: { type: Number, default: 0 },
      vola: { type: Number, default: 0 },
      epf: { type: Number, default: 0 },
      socso: { type: Number, default: 0 },
      eis: { type: Number, default: 0 },
      skbbk: { type: Number, default: 0 },
      mtd: { type: Number, default: 0 },
      zakat: { type: Number, default: 0 },
    },

    notes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

cp8dStatementSchema.index({ yearOfAssessment: 1, status: 1 });

export default mongoose.model('CP8DStatement', cp8dStatementSchema);
