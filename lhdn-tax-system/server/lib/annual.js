import PayrollRecord from '../models/PayrollRecord.js';
import { epfContribution, socsoContribution, eisContribution, skbbkContribution, DEFAULT_RATES } from './statutory.js';

const num = (v) => (Number.isFinite(+v) ? +v : 0);
const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

// Aggregate a year's payroll into EA / CP8D annual figures for one employee.
// Gross, employee EPF and PCB come straight from the generated payroll rows;
// employer EPF, SOCSO, EIS and SKBBK are derived from each month's actual gross
// via the statutory schedule (same method as the client), using the supplied
// (active) rate set. SKBBK's effective date is enforced per month.
export async function aggregateAnnual(employeeId, year, emp, rates = DEFAULT_RATES) {
  const rows = await PayrollRecord.find({ employeeId, year: Number(year) }).lean();
  const epfCat = emp && emp.residentStatus === 'Non-Resident' ? 'foreign' : 'below60';
  const out = {
    months: rows.length, annualGross: 0, epfEmployee: 0, epfEmployer: 0,
    socsoEmployee: 0, socsoEmployer: 0, eisEmployee: 0, eisEmployer: 0,
    skbbk: 0, pcb: 0,
  };
  for (const r of rows) {
    const gross = num(r.grossPay);
    out.annualGross += gross;
    out.epfEmployee += num(r.employeeEpf);
    out.pcb += num(r.estimatedPcbCurrentMonth);
    if (emp && Number(emp.epfRate) > 0) out.epfEmployer += epfContribution(gross, epfCat, rates).employer;
    const socso = socsoContribution(gross, 1, rates);
    out.socsoEmployee += socso.employee;
    out.socsoEmployer += socso.employer;
    const eis = eisContribution(gross, rates);
    out.eisEmployee += eis.employee;
    out.eisEmployer += eis.employer;
    out.skbbk += skbbkContribution(gross, null, rates, { monthNo: r.monthNo, year: Number(year) }).employee;
  }
  Object.keys(out).forEach((k) => { if (k !== 'months') out[k] = r2(out[k]); });
  return out;
}
