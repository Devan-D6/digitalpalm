import mongoose from 'mongoose';

const { Schema } = mongoose;

// Borang C.P.8A [EA] — Statement of Remuneration from Employment (private sector).
// One document per employee per year of assessment.
const eaFormSchema = new Schema(
  {
    employee: { type: Schema.Types.ObjectId, ref: 'Employee' },
    employeeId: { type: String, trim: true, index: true },
    yearOfAssessment: { type: Number, required: true, index: true },
    status: { type: String, enum: ['draft', 'issued'], default: 'draft' },

    employer: {
      name: { type: String, trim: true, default: '' },
      eNumber: { type: String, trim: true, default: '' },   // Employer's No. (E)
      address: { type: String, trim: true, default: '' },
    },

    // B — particulars of employee (snapshot)
    particulars: {
      name: { type: String, trim: true, default: '' },
      icPassport: { type: String, trim: true, default: '' },
      taxNo: { type: String, trim: true, default: '' },
      epfNo: { type: String, trim: true, default: '' },
      socsoNo: { type: String, trim: true, default: '' },
      designation: { type: String, trim: true, default: '' },
      residentStatus: { type: String, trim: true, default: 'Resident' },
      maritalStatus: { type: String, trim: true, default: '' },
      numChildren: { type: Number, default: 0 },
    },

    // B — gross employment income (annual)
    income: {
      salary: { type: Number, default: 0 },              // salary, wages, leave pay
      feesCommissionBonus: { type: Number, default: 0 }, // fees, commission, bonus
      arrears: { type: Number, default: 0 },             // arrears & others
      grossExcludingArrears: { type: Number, default: 0 },
      bik: { type: Number, default: 0 },                 // benefits-in-kind
      vola: { type: Number, default: 0 },                // value of living accommodation
      esos: { type: Number, default: 0 },                // share option/award benefit
      gratuity: { type: Number, default: 0 },
      compensation: { type: Number, default: 0 },        // loss of employment
      taxExempt: { type: Number, default: 0 },            // F — tax-exempt allowances/perquisites
      totalGross: { type: Number, default: 0 },
    },

    // C — pension & others
    pensionOthers: {
      pension: { type: Number, default: 0 },
      annuity: { type: Number, default: 0 },
    },

    // D — MTD & rebates (annual)
    mtd: {
      mtdPaid: { type: Number, default: 0 },   // PCB / MTD remitted
      cp38: { type: Number, default: 0 },       // CP38 instalment deductions
      zakatPaid: { type: Number, default: 0 },  // zakat via salary deduction
    },

    // E — deductions / reliefs claimed via TP1 and statutory contributions (annual)
    contributions: {
      epfEmployee: { type: Number, default: 0 },
      epfEmployer: { type: Number, default: 0 },
      socsoEmployee: { type: Number, default: 0 },
      socsoEmployer: { type: Number, default: 0 },
      eisEmployee: { type: Number, default: 0 },
      eisEmployer: { type: Number, default: 0 },
      skbbkEmployee: { type: Number, default: 0 },
      lifeInsurance: { type: Number, default: 0 },
      tp1Total: { type: Number, default: 0 },
    },

    notes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

// one EA form per employee / year
eaFormSchema.index({ employeeId: 1, yearOfAssessment: 1 }, { unique: true });

export default mongoose.model('EAForm', eaFormSchema);
