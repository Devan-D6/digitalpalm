import mongoose from 'mongoose';

const employeeSchema = new mongoose.Schema(
  {
    employeeId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    icPassport: { type: String, trim: true },
    taxNo: { type: String, trim: true },
    residentStatus: { type: String, enum: ['Resident', 'Non-Resident'], default: 'Resident' },
    maritalStatus: { type: String, enum: ['Single', 'Married'], default: 'Single' },
    spouseWorking: { type: Boolean, default: false },
    children: { type: Number, default: 0, min: 0 },
    disabledIndividual: { type: Boolean, default: false },
    disabledSpouse: { type: Boolean, default: false },
    epfRate: { type: Number, default: 0.11, min: 0, max: 1 },
    fixedAllowance: { type: Number, default: 0, min: 0 },
    otherMonthlyDeduction: { type: Number, default: 0, min: 0 },
    basicSalary: { type: Number, default: 0, min: 0 }, // default monthly basic for payroll
    active: { type: Boolean, default: true },
    remarks: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

export default mongoose.model('Employee', employeeSchema);
