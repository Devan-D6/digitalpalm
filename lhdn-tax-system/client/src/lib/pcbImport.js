// ===========================================================================
// PCB bulk import / export — single source of truth for the column layout, the
// row -> calculateMtdFull() input mapping, the input -> row mapping (export /
// template), the appended result columns, and small CSV helpers.
//
// The same column order is used by the downloadable Excel/CSV template, the
// importer and the exporter, so a file exported from the app re-imports cleanly.
// ===========================================================================

export const EMPLOYEE_CATEGORIES = [
  'Resident', 'Non-Resident', 'Returning Expert Programme (REP)',
  'Knowledge Worker (IRDA)', 'Position C-Suites',
];
export const MARITAL_OPTIONS = [
  'Single / spouse does not claim child relief',
  'Married and spouse not working',
  'Married and working spouse',
  'Widow / divorced',
];
export const YESNO = ['No', 'Yes'];

// group ids used for colour-banding the template header
export const GROUPS = {
  id: 'Identity & particulars',
  child: 'Children (number claimed at full relief)',
  accum: 'Accumulated / previous (YTD before the current month)',
  current: 'Current month',
  add: 'Additional remuneration (current month)',
  rebate: 'Rebates (current month)',
  tp1: 'TP1 reliefs (current month, optional)',
};

// target kinds: field (top-level input), child (childrenDetail.<cat>.r100),
// ded (deductions.<key>), meta (kept for labelling only).
export const IMPORT_COLUMNS = [
  { header: 'emp_id',                 group: 'id', type: 'text',  target: { k: 'meta', key: 'empId' },                  desc: 'Your employee reference / ID (optional).' },
  { header: 'name',                   group: 'id', type: 'text',  target: { k: 'field', key: 'name' },                  desc: 'Employee name (for labelling).' },
  { header: 'ic_passport',            group: 'id', type: 'text',  target: { k: 'field', key: 'identificationNo' },      desc: 'IC or passport number.' },
  { header: 'tax_no',                 group: 'id', type: 'text',  target: { k: 'meta', key: 'taxNo' },                  desc: 'Income tax number (optional).' },
  { header: 'month',                  group: 'id', type: 'int',   target: { k: 'field', key: 'monthNo' }, min: 1, max: 12, def: 1, desc: 'Current payroll month being calculated (1=Jan … 12=Dec).' },
  { header: 'category',               group: 'id', type: 'enum',  options: EMPLOYEE_CATEGORIES, def: 'Resident', target: { k: 'field', key: 'employeeCategory' }, desc: 'Employee category. Non-Resident=30% flat; REP / Knowledge Worker / C-Suite=15% flat.' },
  { header: 'marital_status',         group: 'id', type: 'enum',  options: MARITAL_OPTIONS, def: MARITAL_OPTIONS[0], target: { k: 'field', key: 'maritalStatus' }, desc: 'Maps to MTD category 1/2/3. "Married and spouse not working" gives spouse relief.' },
  { header: 'disabled_self',          group: 'id', type: 'yesno', def: 'No', target: { k: 'field', key: 'disabledIndividual' }, desc: 'Is the employee a disabled (OKU) individual?' },
  { header: 'disabled_spouse',        group: 'id', type: 'yesno', def: 'No', target: { k: 'field', key: 'disabledSpouse' }, desc: 'Disabled spouse (only counts when there is a qualifying spouse).' },

  { header: 'child_under18',          group: 'child', type: 'int', target: { k: 'child', key: 'under18' },      desc: 'Children under 18 (RM2,000 each).' },
  { header: 'child_school_local',     group: 'child', type: 'int', target: { k: 'child', key: 'study' },        desc: '18+ in pre-tertiary study in Malaysia (RM2,000 each).' },
  { header: 'child_tertiary',         group: 'child', type: 'int', target: { k: 'child', key: 'tertiary' },     desc: '18+ in tertiary (diploma+ MY / degree+ abroad) (RM8,000 each).' },
  { header: 'child_disabled',         group: 'child', type: 'int', target: { k: 'child', key: 'disabled' },     desc: 'Disabled child (RM8,000 each).' },
  { header: 'child_disabled_tertiary',group: 'child', type: 'int', target: { k: 'child', key: 'disabledStudy' },desc: 'Disabled child in tertiary education (RM16,000 each).' },

  { header: 'accumulated_remuneration',     group: 'accum', type: 'num', target: { k: 'field', key: 'accumulatedRemuneration' }, desc: 'Y — gross remuneration paid YTD before this month (incl. previous employer / BIK / VOLA).' },
  { header: 'accumulated_epf',              group: 'accum', type: 'num', target: { k: 'field', key: 'accumulatedEpf' },          desc: 'K — EPF/approved fund deducted YTD (relief is capped at RM4,000/yr).' },
  { header: 'accumulated_mtd_paid',         group: 'accum', type: 'num', target: { k: 'field', key: 'accumulatedMtdPaid' },      desc: 'MTD/PCB already paid YTD (incl. previous employer).' },
  { header: 'accumulated_zakat',            group: 'accum', type: 'num', target: { k: 'field', key: 'accumulatedZakat' },        desc: 'Zakat paid via salary deduction YTD.' },
  { header: 'accumulated_other_deductions', group: 'accum', type: 'num', target: { k: 'field', key: 'accumulatedDeductions' },   desc: 'Other approved deductions / reliefs already given YTD (TP3).' },

  { header: 'current_remuneration', group: 'current', type: 'num',  target: { k: 'field', key: 'currentRemuneration' }, desc: 'This month\'s normal cash remuneration (before EPF).' },
  { header: 'epf_rate',             group: 'current', type: 'rate', def: 0.11, target: { k: 'field', key: 'epfRate' },  desc: 'Employee EPF rate, e.g. 0.11. Used only when current_epf is blank.' },
  { header: 'current_epf',          group: 'current', type: 'num',  optional: true, target: { k: 'field', key: 'currentEpf' }, desc: 'Override: actual employee EPF this month. Leave blank to auto-calc from epf_rate.' },
  { header: 'current_bik',          group: 'current', type: 'num',  target: { k: 'field', key: 'currentBik' },  desc: 'Benefit-in-kind this month.' },
  { header: 'current_vola',         group: 'current', type: 'num',  target: { k: 'field', key: 'currentVola' }, desc: 'Value of living accommodation this month.' },

  { header: 'bonus',                 group: 'add', type: 'num', target: { k: 'field', key: 'addBonus' },        desc: 'Bonus (additional remuneration).' },
  { header: 'arrears',               group: 'add', type: 'num', target: { k: 'field', key: 'addArrears' },      desc: 'Arrears of pay.' },
  { header: 'commissions',           group: 'add', type: 'num', target: { k: 'field', key: 'addCommissions' },  desc: 'Commissions not paid monthly.' },
  { header: 'gratuity',              group: 'add', type: 'num', target: { k: 'field', key: 'addGratuity' },     desc: 'Gratuity.' },
  { header: 'compensation',          group: 'add', type: 'num', target: { k: 'field', key: 'addCompensation' }, desc: 'Compensation for loss of employment.' },
  { header: 'director_fee',          group: 'add', type: 'num', target: { k: 'field', key: 'addDirectorFee' },  desc: 'Director\'s fee not paid monthly.' },
  { header: 'tax_borne_by_employer', group: 'add', type: 'num', target: { k: 'field', key: 'addTaxBorne' },     desc: 'Income tax paid by employer.' },
  { header: 'other_additional',      group: 'add', type: 'num', target: { k: 'field', key: 'addOthers' },       desc: 'Other additional remuneration.' },
  { header: 'epf_on_additional',     group: 'add', type: 'num', target: { k: 'field', key: 'addEpf' },          desc: 'EPF on the additional remuneration (shares the RM4,000 cap).' },

  { header: 'zakat_current_month', group: 'rebate', type: 'num', target: { k: 'field', key: 'zakatCurrentMonth' }, desc: 'Zakat/fitrah this month (rebate against MTD).' },
  { header: 'departure_levy',      group: 'rebate', type: 'num', target: { k: 'field', key: 'departureLevy' },     desc: 'Departure levy for umrah/religious travel (rebate).' },

  { header: 'tp1_parents_medical',      group: 'tp1', type: 'num', cap: 8000,  target: { k: 'ded', key: 'parents_medical' }, desc: 'Medical / care for parents & grandparents (group cap 8,000).' },
  { header: 'tp1_disability_equipment', group: 'tp1', type: 'num', cap: 6000,  target: { k: 'ded', key: 'support_equip' },  desc: 'Basic supporting equipment for disabilities (cap 6,000).' },
  { header: 'tp1_study_self',           group: 'tp1', type: 'num', cap: 7000,  target: { k: 'ded', key: 'study_other' },    desc: 'Study fees — self (cap 7,000).' },
  { header: 'tp1_medical',              group: 'tp1', type: 'num', cap: 10000, target: { k: 'ded', key: 'med_serious' },     desc: 'Medical expenses self/spouse/child (cap 10,000).' },
  { header: 'tp1_tourism',              group: 'tp1', type: 'num', cap: 1000,  target: { k: 'ded', key: 'tourism' },         desc: 'Tourist attractions & cultural programmes admission (cap 1,000; new YA2026).' },
  { header: 'tp1_lifestyle',            group: 'tp1', type: 'num', cap: 2500,  target: { k: 'ded', key: 'lifestyle' },       desc: 'Lifestyle — books / PC / internet / courses (cap 2,500).' },
  { header: 'tp1_lifestyle_sports',     group: 'tp1', type: 'num', cap: 1000,  target: { k: 'ded', key: 'lifestyle_sports' },desc: 'Lifestyle — sports equipment / gym (cap 1,000).' },
  { header: 'tp1_breastfeeding',        group: 'tp1', type: 'num', cap: 1000,  target: { k: 'ded', key: 'breastfeeding' },   desc: 'Breastfeeding equipment, child ≤2 (cap 1,000).' },
  { header: 'tp1_childcare',            group: 'tp1', type: 'num', cap: 3000,  target: { k: 'ded', key: 'childcare' },       desc: 'Childcare / kindergarten, child ≤6 (cap 3,000).' },
  { header: 'tp1_sspn',                 group: 'tp1', type: 'num', cap: 8000,  target: { k: 'ded', key: 'sspn' },            desc: 'Net SSPN savings (cap 8,000).' },
  { header: 'tp1_alimony',              group: 'tp1', type: 'num', cap: 4000,  target: { k: 'ded', key: 'alimony' },         desc: 'Alimony to ex-wife (cap 4,000).' },
  { header: 'tp1_voluntary_epf',        group: 'tp1', type: 'num', cap: 4000,  target: { k: 'ded', key: 'vol_epf' },         desc: 'Voluntary EPF (within the 7,000 EPF+life group; sub-cap 4,000).' },
  { header: 'tp1_life_insurance',       group: 'tp1', type: 'num', cap: 3000,  target: { k: 'ded', key: 'life_ins' },        desc: 'Life insurance / takaful (sub-cap 3,000).' },
  { header: 'tp1_prs',                  group: 'tp1', type: 'num', cap: 3000,  target: { k: 'ded', key: 'prs' },             desc: 'PRS & deferred annuity (cap 3,000).' },
  { header: 'tp1_edu_med_insurance',    group: 'tp1', type: 'num', cap: 4000,  target: { k: 'ded', key: 'edu_med_ins' },     desc: 'Education & medical insurance (cap 4,000).' },
  { header: 'tp1_perkeso',              group: 'tp1', type: 'num', cap: 350,   target: { k: 'ded', key: 'perkeso' },         desc: 'PERKESO (SOCSO/EIS) contribution (cap 350).' },
  { header: 'tp1_ev_green',             group: 'tp1', type: 'num', cap: 2500,  target: { k: 'ded', key: 'ev_green' },        desc: 'EV charging / food-waste composter (cap 2,500).' },
  { header: 'tp1_home_loan_interest',   group: 'tp1', type: 'num', cap: 7000,  target: { k: 'ded', key: 'home_500' },        desc: 'Interest on first home loan (house ≤500k; cap 7,000).' },
];

export const RESULT_COLUMNS = [
  { header: 'result_mtd_category',           key: 'mtdCategory' },
  { header: 'result_current_gross',          key: 'currentGross' },
  { header: 'result_employee_epf',           key: 'employeeEpf' },
  { header: 'result_total_deductions',       key: 'totalDeductions' },
  { header: 'result_chargeable_income',      key: 'estimatedAnnualTaxableIncome' },
  { header: 'result_tax_band',               key: 'taxBand' },
  { header: 'result_annual_tax_after_rebate',key: 'annualTaxAfterRebate' },
  { header: 'result_normal_mtd',             key: 'normalMtd' },
  { header: 'result_additional_mtd',         key: 'additionalMtd' },
  { header: 'result_pcb_this_month',         key: 'estimatedPcbCurrentMonth' },
  { header: 'result_net_salary',             key: 'netSalary' },
  { header: 'result_status',                 key: 'status' },
];

// --------------------------------------------------------------------------
const normKey = (s) => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]/g, '');
const numv = (v) => { const n = parseFloat(String(v).replace(/[, ]/g, '')); return Number.isFinite(n) ? n : 0; };
const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';

function coerceEnum(v, options, def) {
  if (isBlank(v)) return def;
  const n = normKey(v);
  const hit = options.find((o) => normKey(o) === n || normKey(o).startsWith(n) || n.startsWith(normKey(o)));
  if (hit) return hit;
  // loose keyword match for category / marital
  if (n.includes('nonresident') || n === 'nr') return 'Non-Resident';
  if (n.includes('notworking')) return 'Married and spouse not working';
  if (n.includes('working')) return 'Married and working spouse';
  if (n.includes('widow') || n.includes('divorc')) return 'Widow / divorced';
  if (n.includes('single')) return options[0];
  return v; // pass through; engine is tolerant
}
function coerceYesNo(v) {
  if (isBlank(v)) return false;
  const n = normKey(v);
  return n === 'yes' || n === 'y' || n === 'true' || n === '1' || n === 'x';
}

// Build a normalized lookup for one parsed row (keys = original headers).
function rowLookup(row) {
  const map = {};
  Object.keys(row || {}).forEach((k) => { map[normKey(k)] = row[k]; });
  return map;
}

// Convert one parsed row object -> { input, meta, warnings }.
export function rowToInput(row) {
  const L = rowLookup(row);
  const input = { childrenDetail: {}, deductions: {} };
  const meta = {};
  const warnings = [];
  for (const col of IMPORT_COLUMNS) {
    const raw = L[normKey(col.header)] ?? L[normKey(col.target.key)];
    let val;
    if (col.type === 'enum') val = coerceEnum(raw, col.options, col.def);
    else if (col.type === 'yesno') val = coerceYesNo(raw);
    else if (col.type === 'text') val = isBlank(raw) ? '' : String(raw).trim();
    else if (col.type === 'rate') val = isBlank(raw) ? (col.def ?? 0) : numv(raw);
    else { // int / num
      if (col.optional && isBlank(raw)) { val = ''; }
      else { val = isBlank(raw) ? (col.def ?? 0) : numv(raw); if (col.type === 'int') val = Math.round(val); }
    }
    if (col.cap != null && typeof val === 'number' && val > col.cap) warnings.push(`${col.header} ${val} exceeds the ${col.cap} cap (will be capped on calculation).`);
    if (col.min != null && typeof val === 'number' && val < col.min) val = col.min;
    if (col.max != null && typeof val === 'number' && val > col.max) val = col.max;

    if (col.target.k === 'field') input[col.target.key] = val;
    else if (col.target.k === 'meta') meta[col.target.key] = val;
    else if (col.target.k === 'child') { if (val) input.childrenDetail[col.target.key] = { r100: val, r50: 0 }; }
    else if (col.target.k === 'ded') { if (!isBlank(raw) && val !== '') input.deductions[col.target.key] = val; }
  }
  input.name = input.name || meta.empId || '';
  return { input, meta, warnings };
}

// Convert a calculateMtdFull input (+ optional meta) back into a flat row object.
export function inputToRow(input = {}, meta = {}) {
  const row = {};
  for (const col of IMPORT_COLUMNS) {
    const t = col.target;
    let v = '';
    if (t.k === 'field') v = input[t.key];
    else if (t.k === 'meta') v = meta[t.key];
    else if (t.k === 'child') v = (input.childrenDetail && input.childrenDetail[t.key]) ? input.childrenDetail[t.key].r100 : '';
    else if (t.k === 'ded') v = (input.deductions && input.deductions[t.key] != null) ? input.deductions[t.key] : '';
    if (col.type === 'yesno') v = (v === true || v === 'Yes') ? 'Yes' : 'No';
    if (v === undefined || v === null) v = '';
    row[col.header] = v;
  }
  return row;
}

export function resultRow(result = {}) {
  const row = {};
  for (const col of RESULT_COLUMNS) {
    let v = result[col.key];
    if (typeof v === 'number') v = Math.round((v + Number.EPSILON) * 100) / 100;
    row[col.header] = v == null ? '' : v;
  }
  return row;
}

export const TEMPLATE_HEADERS = IMPORT_COLUMNS.map((c) => c.header);
export const FULL_HEADERS = [...TEMPLATE_HEADERS, ...RESULT_COLUMNS.map((c) => c.header)];

// Two illustrative rows used in the template + sample CSV.
export const SAMPLE_ROWS = [
  {
    emp_id: 'E001', name: 'Aisyah binti Rahman', ic_passport: '900101-10-1234', tax_no: 'SG1234567890',
    month: 6, category: 'Resident', marital_status: 'Married and spouse not working',
    disabled_self: 'No', disabled_spouse: 'No', child_under18: 2,
    accumulated_remuneration: 30000, accumulated_epf: 3300, accumulated_mtd_paid: 450, accumulated_zakat: 0, accumulated_other_deductions: 0,
    current_remuneration: 6000, epf_rate: 0.11, current_bik: 0, current_vola: 0,
    bonus: 0, zakat_current_month: 0, departure_levy: 0, tp1_lifestyle: 2500, tp1_life_insurance: 3000,
  },
  {
    emp_id: 'E002', name: 'Daniel Tan', ic_passport: '850505-08-4321', tax_no: 'SG0987654321',
    month: 6, category: 'Resident', marital_status: 'Single / spouse does not claim child relief',
    disabled_self: 'No', disabled_spouse: 'No',
    accumulated_remuneration: 0, accumulated_epf: 0, accumulated_mtd_paid: 0, accumulated_zakat: 0, accumulated_other_deductions: 0,
    current_remuneration: 8000, epf_rate: 0.11, current_bik: 0, current_vola: 0,
    bonus: 8000, epf_on_additional: 880, zakat_current_month: 0, departure_levy: 0,
  },
];

// -------- tiny CSV helpers (no dependency; used by the preview & as fallback) --------
export function toCSV(headers, rows) {
  const esc = (v) => {
    const s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.map(esc).join(',')];
  for (const r of rows) lines.push(headers.map((h) => esc(r[h])).join(','));
  return lines.join('\r\n');
}

export function parseCSV(text) {
  const rows = [];
  let i = 0, field = '', record = [], inQ = false;
  const s = String(text).replace(/^\uFEFF/, '');
  const pushF = () => { record.push(field); field = ''; };
  const pushR = () => { rows.push(record); record = []; };
  while (i < s.length) {
    const c = s[i];
    if (inQ) {
      if (c === '"') { if (s[i + 1] === '"') { field += '"'; i += 2; continue; } inQ = false; i++; continue; }
      field += c; i++; continue;
    }
    if (c === '"') { inQ = true; i++; continue; }
    if (c === ',') { pushF(); i++; continue; }
    if (c === '\r') { i++; continue; }
    if (c === '\n') { pushF(); pushR(); i++; continue; }
    field += c; i++;
  }
  if (field !== '' || record.length) { pushF(); pushR(); }
  if (!rows.length) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1)
    .filter((r) => r.some((v) => String(v).trim() !== ''))
    .map((r) => { const o = {}; headers.forEach((h, j) => { o[h] = r[j] ?? ''; }); return o; });
}

// Map an employee master record (Employees page / DB) into a template row, so a
// roster can be exported, edited and re-imported. month defaults to the current
// calendar month.
export function employeeToImportRow(emp = {}, month) {
  const married = String(emp.maritalStatus || '').toLowerCase() === 'married';
  const marital = married
    ? (emp.spouseWorking ? 'Married and working spouse' : 'Married and spouse not working')
    : 'Single / spouse does not claim child relief';
  const input = {
    name: emp.name || '',
    identificationNo: emp.icPassport || '',
    monthNo: month || (new Date().getMonth() + 1),
    employeeCategory: emp.residentStatus === 'Non-Resident' ? 'Non-Resident' : 'Resident',
    maritalStatus: marital,
    disabledIndividual: !!emp.disabledIndividual,
    disabledSpouse: !!emp.disabledSpouse,
    childrenDetail: Number(emp.children) > 0 ? { under18: { r100: Number(emp.children), r50: 0 } } : {},
    currentRemuneration: (Number(emp.basicSalary) || 0) + (Number(emp.fixedAllowance) || 0),
    epfRate: emp.epfRate != null ? Number(emp.epfRate) : 0.11,
    deductions: {},
  };
  return inputToRow(input, { empId: emp.employeeId || '', taxNo: emp.taxNo || '' });
}
