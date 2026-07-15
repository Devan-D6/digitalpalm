import mongoose from 'mongoose';

const { Schema } = mongoose;
const Mixed = Schema.Types.Mixed;

// Full e-PCB Plus / TP1 input captured from the PCB Calculator.
const epcbInputSchema = new Schema(
  {
    name: { type: String, trim: true, default: '' },
    identificationNo: { type: String, trim: true, default: '' },
    monthNo: { type: Number, min: 1, max: 12, default: 1 },
    employeeCategory: {
      type: String,
      enum: ['Resident', 'Non-Resident', 'Returning Expert Programme (REP)', 'Knowledge Worker (IRDA)', 'Position C-Suites'],
      default: 'Resident',
    },
    maritalStatus: {
      type: String,
      enum: [
        'Single / spouse does not claim child relief',
        'Married and spouse not working',
        'Married and working spouse',
        'Widow / divorced',
      ],
      default: 'Single / spouse does not claim child relief',
    },
    disabledIndividual: { type: Boolean, default: false },
    disabledSpouse: { type: Boolean, default: false },

    // childrenDetail: { <categoryId>: { r100: Number, r50: Number } }
    childrenDetail: { type: Mixed, default: {} },

    // accumulated (previous-month / previous-employer) figures
    accumulatedRemuneration: { type: Number, default: 0 },
    accumulatedEpf: { type: Number, default: 0 },
    accumulatedMtdPaid: { type: Number, default: 0 },
    accumulatedZakat: { type: Number, default: 0 },
    accumulatedDeductions: { type: Number, default: 0 },

    // current month
    currentRemuneration: { type: Number, default: 0 },
    epfRate: { type: Number, default: 0.11, min: 0, max: 1 },
    currentEpf: { type: Mixed, default: '' }, // Number override, or '' = auto from rate
    currentBik: { type: Number, default: 0 },
    currentVola: { type: Number, default: 0 },

    // additional remuneration (current month)
    addBonus: { type: Number, default: 0 },
    addArrears: { type: Number, default: 0 },
    addCommissions: { type: Number, default: 0 },
    addGratuity: { type: Number, default: 0 },
    addCompensation: { type: Number, default: 0 },
    addDirectorFee: { type: Number, default: 0 },
    addTaxBorne: { type: Number, default: 0 },
    addOthers: { type: Number, default: 0 },
    addEpf: { type: Number, default: 0 },

    // deductions (TP1): { <leafId>: Number }
    deductions: { type: Mixed, default: {} },

    // rebates (current month)
    zakatCurrentMonth: { type: Number, default: 0 },
    departureLevy: { type: Number, default: 0 },
  },
  { _id: false }
);

// Snapshot of the calculated result.
const pcbResultSchema = new Schema(
  {
    mtdCategory: Number,
    currentGross: Number,
    employeeEpf: Number,
    totalAdditional: Number,
    totalDeductions: Number,
    estimatedAnnualTaxableIncome: Number,
    taxBand: String,
    annualTaxAfterRebate: Number,
    normalMtd: Number,
    additionalMtd: Number,
    estimatedPcbCurrentMonth: Number,
    netSalary: Number,
    status: String,
  },
  { _id: false }
);

const pcbCalculationSchema = new Schema(
  {
    label: { type: String, trim: true, default: '' },
    employee: { type: Schema.Types.ObjectId, ref: 'Employee' },
    employeeId: { type: String, trim: true, index: true },
    yearOfAssessment: { type: Number, required: true, index: true },
    input: { type: epcbInputSchema, required: true },
    result: { type: pcbResultSchema },
    notes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

pcbCalculationSchema.index({ employeeId: 1, yearOfAssessment: 1, 'input.monthNo': 1 });

export default mongoose.model('PcbCalculation', pcbCalculationSchema);
