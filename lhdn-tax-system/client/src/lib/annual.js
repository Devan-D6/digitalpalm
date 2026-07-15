// Aggregate a year's payroll records into annual EA / CP8D figures.
// Employee EPF + gross + PCB come from the generated payroll rows (computed by
// the tax engine); employer EPF, SOCSO, EIS and SKBBK are derived from each
// month's gross via the statutory schedule, using the supplied (active) rate set.
import { statutoryDeductions, DEFAULT_RATES } from './statutory.js';

const n = (v) => (Number.isFinite(+v) ? +v : 0);

export function aggregateAnnual(employeeId, rows, employee, rates = DEFAULT_RATES) {
  const mine = rows.filter((r) => r.employeeId === employeeId);
  const epfCategory = employee && employee.residentStatus === 'Non-Resident' ? 'foreign' : 'below60';
  const out = {
    months: mine.length, annualGross: 0, epfEmployee: 0, epfEmployer: 0,
    socsoEmployee: 0, socsoEmployer: 0, eisEmployee: 0, skbbk: 0, pcb: 0,
  };
  mine.forEach((r) => {
    out.annualGross += n(r.grossPay);
    out.epfEmployee += n(r.employeeEpf);
    out.pcb += n(r.estimatedPcbCurrentMonth);
    const s = statutoryDeductions(n(r.grossPay), { socsoCategory: 1, epfCategory, monthNo: r.monthNo, year: r.year }, rates);
    out.socsoEmployee += s.socso.employee;
    out.socsoEmployer += s.socso.employer;
    out.eisEmployee += s.eis.employee;
    out.skbbk += s.skbbk.employee;
    out.epfEmployer += s.epf.employer;
  });
  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  Object.keys(out).forEach((k) => { if (k !== 'months') out[k] = r2(out[k]); });
  return out;
}
