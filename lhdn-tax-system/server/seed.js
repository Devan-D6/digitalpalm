import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import Employee from './models/Employee.js';
import PayrollRecord from './models/PayrollRecord.js';
import TaxBand from './models/TaxBand.js';
import Settings from './models/Settings.js';
import StatutoryRate from './models/StatutoryRate.js';
import EAForm from './models/EAForm.js';
import CP8DStatement from './models/CP8DStatement.js';
import PcbCalculation from './models/PcbCalculation.js';
import ImportBatch from './models/ImportBatch.js';
import { DEFAULT_TAX_BANDS, DEFAULT_SETTINGS, generateSchedule, round2 } from './lib/taxEngine.js';
import { epfContribution, socsoContribution, eisContribution, skbbkContribution, skbbkInForce, DEFAULT_RATES } from './lib/statutory.js';
import { loadConfig } from './lib/configLoader.js';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

// Sample employees mirror the workbook's Employees sheet.
const sampleEmployees = [
  {
    employeeId: 'E001', name: 'Sample Employee A', icPassport: '900101-10-1234',
    taxNo: 'IG1234567890', residentStatus: 'Resident', maritalStatus: 'Single',
    spouseWorking: true, children: 0, disabledIndividual: false, disabledSpouse: false,
    epfRate: 0.11, fixedAllowance: 300, otherMonthlyDeduction: 0, basicSalary: 4000,
    active: true, remarks: 'Edit/remove sample',
  },
  {
    employeeId: 'E002', name: 'Sample Employee B', icPassport: '850505-08-4321',
    taxNo: 'IG0987654321', residentStatus: 'Resident', maritalStatus: 'Married',
    spouseWorking: false, children: 2, disabledIndividual: false, disabledSpouse: false,
    epfRate: 0.11, fixedAllowance: 500, otherMonthlyDeduction: 100, basicSalary: 6500,
    active: true, remarks: 'Edit/remove sample',
  },
  {
    employeeId: 'E003', name: 'Sample Expat C', icPassport: 'P12345678',
    taxNo: 'OG1122334455', residentStatus: 'Non-Resident', maritalStatus: 'Single',
    spouseWorking: true, children: 0, disabledIndividual: false, disabledSpouse: false,
    epfRate: 0, fixedAllowance: 0, otherMonthlyDeduction: 0, basicSalary: 10000,
    active: true, remarks: 'Non-resident sample',
  },
];

async function run() {
  await connectDB();

  console.log('Clearing existing collections...');
  await Promise.all([
    Employee.deleteMany({}),
    PayrollRecord.deleteMany({}),
    TaxBand.deleteMany({}),
    Settings.deleteMany({}),
    StatutoryRate.deleteMany({}),
    EAForm.deleteMany({}),
    CP8DStatement.deleteMany({}),
    PcbCalculation.deleteMany({}),
    ImportBatch.deleteMany({}),
  ]);

  console.log('Seeding statutory rates (EPF / SOCSO / SKBBK / EIS)...');
  await StatutoryRate.create({ key: 'current' });

  console.log('Seeding tax bands...');
  await TaxBand.insertMany(DEFAULT_TAX_BANDS.map((b) => ({ ...b, source: 'HASiL Tax Rate page' })));

  console.log('Seeding settings...');
  await Settings.create({ key: 'global', ...DEFAULT_SETTINGS });

  console.log('Seeding employees...');
  const employees = await Employee.insertMany(sampleEmployees);

  console.log('Generating 12-month payroll schedules...');
  const { settings, bands } = await loadConfig();
  const year = settings.yearOfAssessment || new Date().getFullYear();

  const annuals = []; // collected per employee for EA Form / CP8D
  for (const emp of employees) {
    const monthly = {
      residentStatus: emp.residentStatus,
      maritalStatus: emp.maritalStatus,
      spouseWorking: emp.spouseWorking,
      children: emp.children,
      disabledIndividual: emp.disabledIndividual,
      disabledSpouse: emp.disabledSpouse,
      grossBasicSalary: emp.basicSalary,
      fixedAllowance: emp.fixedAllowance,
      epfRate: emp.epfRate,
      otherDeduction: emp.otherMonthlyDeduction,
      additionalRemuneration: 0,
      zakatCurrentMonth: 0,
    };
    const rows = generateSchedule(monthly, settings, bands);
    await PayrollRecord.insertMany(rows.map((row) => ({
      ...row,
      employee: emp._id,
      employeeId: emp.employeeId,
      employeeName: emp.name,
      year,
      month: row.month || MONTHS[row.monthNo - 1],
      residentStatus: emp.residentStatus,
      maritalStatus: emp.maritalStatus,
      spouseWorking: emp.spouseWorking,
      children: emp.children,
    })));

    // annual figures for EA / CP8D (gross & PCB from the schedule; statutory annualised)
    const monthlyGross = emp.basicSalary + emp.fixedAllowance;
    const epfCat = emp.residentStatus === 'Non-Resident' ? 'foreign' : 'below60';
    const epf = emp.epfRate > 0 ? epfContribution(monthlyGross, epfCat) : { employee: 0, employer: 0 };
    const socso = socsoContribution(monthlyGross, 1);
    const eis = eisContribution(monthlyGross);
    const skbbk = skbbkContribution(monthlyGross, 1);
    // SKBBK begins with the June 2026 salary — count only the in-force months.
    const skbbkMonths = Array.from({ length: 12 }, (_, i) => i + 1)
      .filter((mn) => skbbkInForce(DEFAULT_RATES, mn, year)).length;
    annuals.push({
      emp,
      annualGross: round2(monthlyGross * 12),
      epfEmployee: round2(rows.reduce((a, r) => a + (r.employeeEpf || 0), 0)),
      epfEmployer: round2(epf.employer * 12),
      socsoEmployee: round2(socso.employee * 12),
      socsoEmployer: round2(socso.employer * 12),
      eisEmployee: round2(eis.employee * 12),
      eisEmployer: round2(eis.employer * 12),
      skbbk: round2(skbbk.employee * skbbkMonths),
      pcb: round2(rows.reduce((a, r) => a + (r.estimatedPcbCurrentMonth || 0), 0)),
    });
  }

  console.log('Seeding EA Forms (C.P.8A)...');
  const employer = { name: 'Your Company Sdn. Bhd.', eNumber: 'E 1234567890', address: '' };
  await EAForm.insertMany(annuals.map((a) => ({
    employee: a.emp._id, employeeId: a.emp.employeeId, yearOfAssessment: year, status: 'draft', employer,
    particulars: {
      name: a.emp.name, icPassport: a.emp.icPassport, taxNo: a.emp.taxNo,
      residentStatus: a.emp.residentStatus, maritalStatus: a.emp.maritalStatus, numChildren: a.emp.children,
    },
    income: { salary: a.annualGross, grossExcludingArrears: a.annualGross, totalGross: a.annualGross },
    mtd: { mtdPaid: a.pcb },
    contributions: {
      epfEmployee: a.epfEmployee, epfEmployer: a.epfEmployer,
      socsoEmployee: a.socsoEmployee, socsoEmployer: a.socsoEmployer,
      eisEmployee: a.eisEmployee, eisEmployer: a.eisEmployer, skbbkEmployee: a.skbbk,
    },
  })));

  console.log('Seeding CP8D statement...');
  const cp8dRows = annuals.map((a, i) => ({
    no: i + 1, employee: a.emp._id, employeeId: a.emp.employeeId, name: a.emp.name,
    taxNo: a.emp.taxNo, icPassport: a.emp.icPassport,
    category: `${a.emp.residentStatus}${a.emp.maritalStatus === 'Married' ? ', Married' : ''}`,
    grossRemuneration: a.annualGross, epfEmployee: a.epfEmployee, socsoEmployee: a.socsoEmployee,
    eisEmployee: a.eisEmployee, skbbk: a.skbbk, mtd: a.pcb, zakat: 0, totalRemuneration: a.annualGross,
  }));
  const sum = (k) => round2(annuals.reduce((acc, a) => acc + a[k], 0));
  await CP8DStatement.create({
    yearOfAssessment: year, status: 'draft', employer, employeeCount: cp8dRows.length, rows: cp8dRows,
    totals: {
      grossRemuneration: sum('annualGross'), epf: sum('epfEmployee'), socso: sum('socsoEmployee'),
      eis: sum('eisEmployee'), skbbk: sum('skbbk'), mtd: sum('pcb'), zakat: 0,
    },
  });

  // ensure the on-demand collections exist (created empty) and indexes are in place
  console.log('Ensuring PCB-calculation & import-batch collections + indexes...');
  await Promise.all([
    PcbCalculation.createCollection().catch(() => {}),
    ImportBatch.createCollection().catch(() => {}),
  ]);
  await Promise.all([
    Employee.syncIndexes(), PayrollRecord.syncIndexes(), TaxBand.syncIndexes(), Settings.syncIndexes(),
    StatutoryRate.syncIndexes(), EAForm.syncIndexes(), CP8DStatement.syncIndexes(),
    PcbCalculation.syncIndexes(), ImportBatch.syncIndexes(),
  ]);

  console.log(`Done. Seeded ${employees.length} employees, EA forms and a CP8D for YA ${year}.`);
  await mongoose.disconnect();
}

run().catch((e) => { console.error(e); process.exit(1); });
