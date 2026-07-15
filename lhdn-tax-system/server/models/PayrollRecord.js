import mongoose from 'mongoose';

const payrollSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
    employeeId: { type: String, required: true, index: true },
    employeeName: String,
    year: { type: Number, required: true, index: true },
    monthNo: { type: Number, required: true, min: 1, max: 12 },
    month: String,

    // snapshot of employee status at time of calculation
    residentStatus: String,
    maritalStatus: String,
    spouseWorking: Boolean,
    children: Number,

    // inputs
    grossBasicSalary: Number,
    fixedAllowance: Number,
    additionalRemuneration: Number,
    grossPay: Number,
    epfRate: Number,
    employeeEpf: Number,
    otherDeduction: Number,
    zakatCurrentMonth: Number,
    previousPcbPaidYtd: Number,
    previousZakatPaidYtd: Number,

    // reliefs
    selfRelief: Number,
    spouseRelief: Number,
    disabledIndividualRelief: Number,
    disabledSpouseRelief: Number,
    childRelief: Number,
    epfReliefUsed: Number,

    // results
    estimatedAnnualTaxableIncome: Number,
    taxBand: String,
    annualTaxBeforeRebate: Number,
    taxRebate: Number,
    annualTaxAfterRebate: Number,
    remainingMonths: Number,
    estimatedPcbCurrentMonth: Number,
    netSalary: Number,
    status: String,
  },
  { timestamps: true }
);

// one record per employee / year / month
payrollSchema.index({ employeeId: 1, year: 1, monthNo: 1 }, { unique: true });

export default mongoose.model('PayrollRecord', payrollSchema);
