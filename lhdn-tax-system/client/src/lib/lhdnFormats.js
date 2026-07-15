// =============================================================================
// LHDN statutory file formats — CP8D (C.P.8D), EA (C.P.8A) and PCB submission
// -----------------------------------------------------------------------------
// Pure functions only (no DB, no framework) so the identical logic can be
// mirrored byte-for-byte into the React client and the standalone HTML preview.
//
// Sources (verified):
//  • C.P.8D INFORMATION LAYOUT — Pin. 2022 / Pin. 2023 (HASiL). Pipe "|" delimited
//    txt; employee file name  P<Eno>_<year>.txt ; employer file  M<Eno>_<year>.txt.
//    Pin. 2023 adds two COMPULSORY fields after "Tax borne by employer":
//      – Date of Retirement / End of Contract (dd-mm-yyyy)
//      – Employee Status (1..6)
//  • Spesifikasi Kaedah Pengiraan Berkomputer PCB 2026 (per-employee MTD detail).
//  • e-CP39 / e-PCB bulk CSV (employee no, name, IC/passport, current MTD, etc.).
//
// IMPORTANT — always reconcile EA ⇄ CP8D ⇄ Form E before submission, and confirm
// against the current HASiL layout for the year of remuneration. Amounts that the
// spec says "exclude sen" are TRUNCATED to whole ringgit (not rounded); amounts
// that "have value in sen" keep 2 decimals.
// =============================================================================

const num = (v) => (Number.isFinite(+v) ? +v : 0);

// Whole ringgit, sen dropped (spec: "excludes the value in sen" → truncate).
export const ringgitOnly = (v) => Math.trunc(num(v));
// Keep 2 decimals (spec: "has value in sen").
export const withSen = (v) => (Math.round(num(v) * 100) / 100).toFixed(2);
// Blank when zero/absent (the spec leaves optional money fields empty, see
// txt example 2 where VOLA/ESOS/CP38 are blank between consecutive pipes).
const ringgitOrBlank = (v) => (num(v) > 0 ? String(ringgitOnly(v)) : '');
const senOrBlank = (v) => (num(v) > 0 ? withSen(v) : '');

// dd-mm-yyyy per the CP8D date example "15-12-2025".
export function ddmmyyyy(d) {
  if (!d) return '';
  const dt = (d instanceof Date) ? d : new Date(d);
  if (isNaN(dt)) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(dt.getUTCDate())}-${p(dt.getUTCMonth() + 1)}-${dt.getUTCFullYear()}`;
}

// MTD "category of employee" (1/2/3) from marital status + spouse working.
export function cp8dCategory(maritalStatus = '', spouseWorking) {
  const ms = String(maritalStatus).toLowerCase();
  if (ms.includes('married') && (ms.includes('not working') || spouseWorking === false || spouseWorking === 'No')) return 2;
  // Category 3: married & spouse working, divorced, widowed, or single with adopted child.
  if (ms.includes('married') || ms.includes('divorc') || ms.includes('widow')) return 3;
  return 1; // single
}

// Employee Status (Pin. 2023, field is compulsory). 1..6:
//  1 Employed & still in service at year end
//  2 Resigned / retired / contract ended in the year of remuneration
//  3 Deceased in the year
//  4 Left Malaysia permanently
//  5 Management of the organisation (director / board / controlling member / partner)
//  6 Non-management, not falling under the above
export const EMPLOYEE_STATUS = {
  1: 'In service at year end', 2: 'Resigned / retired / contract ended in year',
  3: 'Deceased in year', 4: 'Left Malaysia permanently',
  5: 'Management (director / board / partner)', 6: 'Non-management (other)',
};
export function employeeStatusCode(emp = {}) {
  if (emp.cp8dStatusCode && EMPLOYEE_STATUS[emp.cp8dStatusCode]) return Number(emp.cp8dStatusCode);
  if (emp.deceased) return 3;
  if (emp.leftMalaysia) return 4;
  if (emp.endDate || emp.resignDate || emp.active === false) return 2;
  if (emp.isManagement || emp.director) return 5;
  return 1;
}

// ---------------------------------------------------------------------------
// One CP8D employee record → object of spec fields (in spec order).
// ---------------------------------------------------------------------------
export function cp8dRecord(r = {}) {
  const statusCode = employeeStatusCode(r);
  // "Date of Retirement / End of Contract" is compulsory (Pin. 2023). For an
  // in-service employee LHDN accepts the year-end date; use the provided end
  // date when the person left during the year.
  const endDate = r.endDate || r.resignDate
    || (statusCode === 1 ? new Date(Date.UTC(Number(r.year) || new Date().getUTCFullYear(), 11, 31)) : null);
  return {
    name: String(r.name || '').slice(0, 60),
    tin: String(r.taxNo || '').replace(/\D/g, '').slice(0, 11),         // digits only, ≤11
    idPassport: String(r.icPassport || '').replace(/\s/g, '').slice(0, 12),
    category: cp8dCategory(r.maritalStatus, r.spouseWorking),
    taxBorneByEmployer: r.taxBorneByEmployer ? 1 : 2,                    // 1=Yes 2=No
    endOfServiceDate: ddmmyyyy(endDate),                                 // Pin.2023
    employeeStatus: statusCode,                                          // Pin.2023
    numChildren: Math.trunc(num(r.numChildren)),
    childRelief: ringgitOnly(r.childRelief),                            // no sen
    grossRemuneration: ringgitOnly(r.grossRemuneration),               // no sen
    bik: ringgitOrBlank(r.bik),                                         // no sen / blank
    vola: ringgitOrBlank(r.vola),                                       // no sen / blank
    esos: ringgitOrBlank(r.esos),                                      // no sen / blank
    taxExemptAllowances: ringgitOrBlank(r.taxExemptAllowances),        // no sen / blank
    tp1Relief: ringgitOrBlank(r.tp1Relief),                            // no sen / blank
    tp1Zakat: senOrBlank(r.tp1Zakat),                                  // sen
    epf: ringgitOrBlank(r.epf),                                        // no sen / blank
    zakatViaSalary: senOrBlank(r.zakatViaSalary),                     // sen
    mtd: withSen(r.mtd),                                               // sen
    cp38: senOrBlank(r.cp38),                                          // sen / blank
    medicalInsurance: ringgitOrBlank(r.medicalInsurance),             // no sen (≤6)
    socso: ringgitOrBlank(r.socso),                                    // no sen (≤6)
  };
}

// Fixed field order of the CP8D txt line (Pin. 2023).
export const CP8D_TXT_FIELDS = [
  'name', 'tin', 'idPassport', 'category', 'taxBorneByEmployer',
  'endOfServiceDate', 'employeeStatus', 'numChildren', 'childRelief',
  'grossRemuneration', 'bik', 'vola', 'esos', 'taxExemptAllowances',
  'tp1Relief', 'tp1Zakat', 'epf', 'zakatViaSalary', 'mtd', 'cp38',
  'medicalInsurance', 'socso',
];

// Human-readable headers (used by the CSV/preview variant only — the true LHDN
// txt file is headerless and pipe-delimited).
export const CP8D_HEADERS = [
  'Name', 'TIN', 'IC/Passport', 'Category', 'Tax borne by employer',
  'Date retire/end of contract', 'Employee status', 'No. of children',
  'Qualifying child relief', 'Gross remuneration', 'Benefits-in-kind (BIK)',
  'Value of living accommodation', 'ESOS benefit', 'Tax-exempt allowances',
  'TP1 relief', 'TP1 zakat', 'EPF', 'Zakat via salary', 'MTD', 'CP38',
  'Medical insurance', 'SOCSO',
];

const pipe = (rec) => CP8D_TXT_FIELDS.map((f) => (rec[f] === undefined || rec[f] === null ? '' : rec[f])).join('|');

// Employees file: one pipe-delimited line per employee, no header. Upload this
// via e-Data Praisi / e-CP8D. File name: P<Eno>_<year>.txt
export function cp8dEmployeesTxt(records = []) {
  return records.map((r) => pipe(cp8dRecord({ ...r }))).join('\r\n') + '\r\n';
}

// Employer file (only needed for USB/e-mail submission): E no | name | year.
export function cp8dEmployerTxt(employer = {}, year) {
  const eno = String(employer.eNumber || employer.eno || '').replace(/\D/g, '').slice(0, 10);
  const name = String(employer.name || '').slice(0, 80);
  return `${eno}|${name}|${year}\r\n`;
}

export function cp8dEmployeeFileName(employer = {}, year) {
  const eno = String(employer.eNumber || employer.eno || '0000000000').replace(/\D/g, '');
  return `P${eno}_${year}.txt`;
}
export function cp8dEmployerFileName(employer = {}, year) {
  const eno = String(employer.eNumber || employer.eno || '0000000000').replace(/\D/g, '');
  return `M${eno}_${year}.txt`;
}

// CSV variant with headers (for review / Excel — NOT the LHDN upload file).
export function cp8dCsv(records = []) {
  const esc = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = CP8D_HEADERS.join(',');
  const body = records.map((r) => { const rec = cp8dRecord({ ...r }); return CP8D_TXT_FIELDS.map((f) => esc(rec[f])).join(','); });
  return [head, ...body].join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------------------
// e-CP39 / e-PCB bulk CSV — monthly MTD upload (one row per employee per month).
// Header row + comma-delimited. Columns follow the e-CP39 manual entry fields.
// ---------------------------------------------------------------------------
export const ECP39_HEADERS = [
  'No', 'Employee Name', 'IC/Passport No', 'Income Tax No', 'Remuneration', 'MTD', 'MTD for Additional', 'Zakat', 'Total',
];
// Row semantics: `mtd` is the FINAL MTD payable for the month (already net of
// zakat and already including any additional-remuneration component), so it is
// also the Total remitted. `mtdAdditional` and `zakat` are informational
// columns; pass an explicit `total` only to override.
export function ecp39Csv(rows = [], { month, year } = {}) {
  const esc = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const meta = (month && year) ? `# e-CP39 MTD upload — ${String(month).padStart(2, '0')}/${year}\r\n` : '';
  const head = ECP39_HEADERS.join(',');
  const body = rows.map((r, i) => [
    i + 1, r.name, String(r.icPassport || '').replace(/\s/g, ''), r.taxNo || '',
    withSen(r.remuneration), withSen(r.mtd), withSen(r.mtdAdditional || 0),
    withSen(r.zakat || 0), withSen(r.total != null ? r.total : num(r.mtd)),
  ].map(esc).join(','));
  return meta + [head, ...body].join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------------------
// Per-employee PCB calculation detail (PCB II / working sheet) — plain-object
// model the UI renders as a printable sheet and can serialise to text.
// ---------------------------------------------------------------------------
export function pcbCalcDetail(emp = {}, result = {}, opts = {}) {
  return {
    year: opts.year, month: opts.month,
    employee: { name: emp.name, icPassport: emp.icPassport, taxNo: emp.taxNo,
      category: cp8dCategory(emp.maritalStatus, emp.spouseWorking),
      residentStatus: emp.residentStatus, numChildren: emp.children },
    remuneration: {
      current: num(result.currentRemuneration), bik: num(result.bik), vola: num(result.vola),
      additional: num(result.totalAdditional), currentEpf: num(result.employeeEpf),
    },
    reliefs: {
      self: num(result.selfRelief), spouse: num(result.spouseRelief),
      child: num(result.childRelief), epf: num(result.epfReliefUsed), tp1: num(result.tp1Deductions),
    },
    chargeableIncome: num(result.estimatedAnnualTaxableIncome),
    chargeableWithAdditional: num(result.chargeableWithAdditional),
    taxBand: result.taxBand,
    normalMtd: num(result.normalMtd), additionalMtd: num(result.additionalMtd),
    zakat: num(result.zakatCurrentMonth),
    mtdPayable: num(result.estimatedPcbCurrentMonth),
    netSalary: num(result.netSalary),
  };
}

// Plain-text PCB detail (for a per-employee .txt file).
export function pcbCalcText(detail = {}) {
  const f = (v) => withSen(v);
  const L = [];
  const MONTHS = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  L.push('LHDN PCB / MTD CALCULATION — per employee');
  L.push(`Year of assessment : ${detail.year || ''}   Month : ${MONTHS[detail.month] || detail.month || ''}`);
  L.push('');
  L.push(`Employee    : ${detail.employee?.name || ''}`);
  L.push(`IC/Passport : ${detail.employee?.icPassport || ''}    Tax No : ${detail.employee?.taxNo || ''}`);
  L.push(`Category    : ${detail.employee?.category || ''}   Status : ${detail.employee?.residentStatus || ''}   Children : ${detail.employee?.numChildren ?? ''}`);
  L.push('');
  L.push('Remuneration');
  L.push(`  Current remuneration ........ RM ${f(detail.remuneration?.current)}`);
  if (num(detail.remuneration?.bik))  L.push(`  Benefits-in-kind (BIK) ...... RM ${f(detail.remuneration.bik)}`);
  if (num(detail.remuneration?.vola)) L.push(`  Living accommodation (VOLA) . RM ${f(detail.remuneration.vola)}`);
  if (num(detail.remuneration?.additional)) L.push(`  Additional remuneration ..... RM ${f(detail.remuneration.additional)}`);
  L.push(`  Employee EPF ................ RM ${f(detail.remuneration?.currentEpf)}`);
  L.push('');
  L.push('Reliefs (annualised)');
  L.push(`  Self ........................ RM ${f(detail.reliefs?.self)}`);
  if (num(detail.reliefs?.spouse)) L.push(`  Spouse ...................... RM ${f(detail.reliefs.spouse)}`);
  if (num(detail.reliefs?.child))  L.push(`  Child ....................... RM ${f(detail.reliefs.child)}`);
  L.push(`  EPF relief used ............. RM ${f(detail.reliefs?.epf)}`);
  if (num(detail.reliefs?.tp1))    L.push(`  TP1 deductions .............. RM ${f(detail.reliefs.tp1)}`);
  L.push('');
  L.push(`Chargeable income P ........... RM ${f(detail.chargeableIncome)}   (band ${detail.taxBand || '-'})`);
  if (num(detail.additionalMtd)) L.push(`Chargeable incl. additional ... RM ${f(detail.chargeableWithAdditional)}`);
  L.push('');
  L.push(`MTD — normal .................. RM ${f(detail.normalMtd)}`);
  if (num(detail.additionalMtd)) L.push(`MTD — additional .............. RM ${f(detail.additionalMtd)}`);
  if (num(detail.zakat)) L.push(`Less zakat .................... RM ${f(detail.zakat)}`);
  L.push(`MTD PAYABLE ................... RM ${f(detail.mtdPayable)}`);
  L.push(`Net salary .................... RM ${f(detail.netSalary)}`);
  L.push('');
  L.push('Estimator only — confirm against HASiL e-PCB / e-CP39 before submission.');
  return L.join('\r\n') + '\r\n';
}

export function pcbFileName(emp = {}, year, month) {
  const id = String(emp.employeeId || emp.icPassport || 'EMP').replace(/[^\w-]/g, '');
  const mm = month ? String(month).padStart(2, '0') : '';
  return `PCB_${id}_${year}${mm ? '-' + mm : ''}.txt`;
}
