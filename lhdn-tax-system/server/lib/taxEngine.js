// =============================================================================
// LHDN PCB / MTD Calculation Engine — YA 2026
// -----------------------------------------------------------------------------
// Pure functions only — no database, no framework, no side effects.
// Implements the official HASiL "Amendment to Specification for Monthly Tax
// Deduction (MTD) Calculations Using Computerized Calculation for 2026"
// (updated 1 January 2026):
//   https://www.hasil.gov.my/media/arvlrzh5/spesifikasi-kaedah-pengiraan-berkomputer-pcb-2026.pdf
//
// Formula (resident):   MTD = [(P − M)R + B − (Z + X)] / (n + 1)
//   P = [Σ(Y−K*) + (Y1−K1*) + (Y2−K2*)·n + (Yt−Kt*)**]
//       − [D + S + DU + SU + QC + (ΣLP + LP1)]
// The band table below is Table 1 expressed as base-at-lower-bound; the B
// column's embedded rebate (−400 / −800 for P ≤ 35,000) is applied separately
// as the individual (+ spouse, category 2) rebate — mathematically identical.
//
// Rounding (spec E.1–E.2): calculations truncate to 2 decimals (omit further
// figures), and the MTD amount is rounded UP to the next 5 sen
// (287.02 → 287.05; 152.06 → 152.10).
// RM10 rule (spec E.3–E.5): MTD for the month < RM10 → no deduction; MTD for
// additional remuneration < RM10 → no deduction; but net MTD after zakat that
// falls below RM10 is still deducted.
//
// IMPORTANT — this is a payroll ESTIMATOR. Final statutory figures must always
// be confirmed against HASiL e-PCB Plus / e-CP39 before submission.
// =============================================================================

// Resident individual progressive tax table (Table 1 of the 2026 spec —
// unchanged since YA 2023). base = cumulative tax at `lower`; rate above it.
export const DEFAULT_TAX_BANDS = [
  { code: 'A', lower: 0,       upper: 5000,      base: 0,      rate: 0.00 },
  { code: 'B', lower: 5000,    upper: 20000,     base: 0,      rate: 0.01 },
  { code: 'C', lower: 20000,   upper: 35000,     base: 150,    rate: 0.03 },
  { code: 'D', lower: 35000,   upper: 50000,     base: 600,    rate: 0.06 },
  { code: 'E', lower: 50000,   upper: 70000,     base: 1500,   rate: 0.11 },
  { code: 'F', lower: 70000,   upper: 100000,    base: 3700,   rate: 0.19 },
  { code: 'G', lower: 100000,  upper: 400000,    base: 9400,   rate: 0.25 },
  { code: 'H', lower: 400000,  upper: 600000,    base: 84400,  rate: 0.26 },
  { code: 'I', lower: 600000,  upper: 2000000,   base: 136400, rate: 0.28 },
  { code: 'J', lower: 2000000, upper: 999999999, base: 528400, rate: 0.30 },
];

export const DEFAULT_SETTINGS = {
  yearOfAssessment: 2026,
  epfEmployeeRate: 0.11,          // default employee EPF rate
  epfReliefCap: 4000,             // EPF / approved scheme relief cap (K* qualifying amount)
  selfRelief: 9000,               // D — individual
  spouseRelief: 4000,             // S — husband/wife (category 2)
  disabledIndividualRelief: 7000, // DU — 2026 spec (was 6,000 pre-YA2025)
  disabledSpouseRelief: 6000,     // SU — 2026 spec (was 5,000 pre-YA2025)
  childReliefPerChild: 2000,      // Q — per child <18 / 18+ pre-tertiary
  childTertiaryRelief: 8000,      // "as if 4 children" — 18+ diploma+ MY / degree+ abroad
  childDisabledRelief: 8000,      // "as if 4 children" — 2026 spec (was 6,000)
  childDisabledStudyRelief: 16000,// "as if 8 children" — 2026 spec (was 14,000)
  nonResidentRate: 0.30,          // flat MTD rate on remuneration for non-residents
  specialSchemeRate: 0.15,        // REP / Knowledge Worker / C-Suite rate on P
  taxRebateThreshold: 35000,      // P <= this → rebate (embedded in Table 1's B column)
  taxRebateAmount: 400,           // individual rebate; doubled for category 2
  minPcb: 10,                     // spec E.3: MTD below RM10 → no deduction
};

const num = (v) => (Number.isFinite(+v) ? +v : 0);
export const round2 = (v) => Math.round((num(v) + Number.EPSILON) * 100) / 100;

// Spec E.1 — "Calculations is limited to two decimal points only and omit the
// subsequent figures": truncation toward zero, in integer sen to avoid float noise.
export const trunc2 = (v) => {
  const x = num(v);
  const sen = x >= 0 ? Math.floor(x * 100 + 1e-6) : -Math.floor(-x * 100 + 1e-6);
  return sen / 100;
};

// Spec E.2 — the MTD amount is rounded UP to the next 5 sen after the 2-decimal
// truncation: 1–4 sen → 5 sen; 6–9 sen → 10 sen. (287.02 → 287.05; 152.06 → 152.10)
export const roundTo5Sen = (v) => {
  const x = Math.max(0, num(v));
  const sen = Math.floor(x * 100 + 1e-6);   // truncate to sen (E.1)
  return (Math.ceil(sen / 5) * 5) / 100;    // ceiling to 5 sen (E.2)
};

// ---------------------------------------------------------------------------
// Progressive annual tax for a resident, given chargeable income P.
// Equivalent to Table 1's (P − M)R + base-at-M (rebate applied separately).
// ---------------------------------------------------------------------------
export function progressiveAnnualTax(taxableIncome, bands = DEFAULT_TAX_BANDS) {
  const T = Math.max(0, num(taxableIncome));
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i];
    const isTop = i === bands.length - 1;
    if (T >= b.lower && (T < b.upper || isTop)) {
      return { tax: b.base + (T - b.lower) * b.rate, band: b.code };
    }
  }
  return { tax: 0, band: 'A' };
}

export function lookupBand(income, bands = DEFAULT_TAX_BANDS) {
  return progressiveAnnualTax(income, bands).band;
}

// ---------------------------------------------------------------------------
// Annual statutory reliefs for an employee (simple schedule calculation).
// ---------------------------------------------------------------------------
export function computeReliefs(emp, settings = DEFAULT_SETTINGS) {
  const married = (emp.maritalStatus || '').toLowerCase() === 'married';
  const spouseWorking = emp.spouseWorking === true || emp.spouseWorking === 'Yes';

  const annualEpf = num(emp.grossPay) * num(emp.epfRate) * 12;

  return {
    self: settings.selfRelief,
    spouse: married && !spouseWorking ? settings.spouseRelief : 0,
    disabledIndividual: emp.disabledIndividual === true || emp.disabledIndividual === 'Yes'
      ? settings.disabledIndividualRelief : 0,
    disabledSpouse: emp.disabledSpouse === true || emp.disabledSpouse === 'Yes'
      ? settings.disabledSpouseRelief : 0,
    child: settings.childReliefPerChild * num(emp.children),
    epf: Math.min(annualEpf, settings.epfReliefCap),
  };
}

// ---------------------------------------------------------------------------
// Calculate PCB for a SINGLE month (simplified schedule model: level salary,
// annualised reliefs). Used by the Payroll page's 12-month schedule.
// ---------------------------------------------------------------------------
export function calculatePcb(input, settings = DEFAULT_SETTINGS, bands = DEFAULT_TAX_BANDS) {
  const s = { ...DEFAULT_SETTINGS, ...settings };
  const resident = (input.residentStatus || 'Resident').toLowerCase() !== 'non-resident';

  const monthNo = Math.min(12, Math.max(1, Math.round(num(input.monthNo) || 1)));
  const remainingMonths = 13 - monthNo;          // Jan(1)->12 ... Dec(12)->1

  const grossBasic = num(input.grossBasicSalary);
  const fixedAllowance = num(input.fixedAllowance);
  const additional = num(input.additionalRemuneration);
  const regularMonthly = grossBasic + fixedAllowance;
  const grossPay = regularMonthly + additional;

  const epfRate = num(input.epfRate);
  // Additional remuneration is a ONE-OFF payment: it enters the annual estimate
  // once, while only the regular salary recurs for 12 months.
  const annualGross = regularMonthly * 12 + additional;

  // Actual monthly EPF employee contribution = rate x monthly wages, UNCAPPED.
  // (The RM4,000 cap is the income-tax relief limit, NOT a deduction cap.)
  const employeeEpf = round2(grossPay * epfRate);
  const epfReliefUsed = Math.min(
    round2(regularMonthly * epfRate) * 12 + round2(additional * epfRate),
    s.epfReliefCap
  );

  const reliefs = computeReliefs({ ...input, grossPay: regularMonthly, epfRate }, s);
  reliefs.epf = epfReliefUsed;
  const totalReliefs = reliefs.self + reliefs.spouse + reliefs.disabledIndividual
    + reliefs.disabledSpouse + reliefs.child + reliefs.epf;

  const taxableIncome = Math.max(0, annualGross - totalReliefs);

  let annualTaxBeforeRebate, taxBand;
  if (resident) {
    const r = progressiveAnnualTax(taxableIncome, bands);
    annualTaxBeforeRebate = r.tax;
    taxBand = r.band;
  } else {
    // Non-residents: flat rate on gross remuneration, no reliefs / rebate.
    annualTaxBeforeRebate = annualGross * s.nonResidentRate;
    taxBand = lookupBand(taxableIncome, bands); // shown for reference only
  }

  // Rebate (Table 1's B column): P <= threshold gets the individual rebate,
  // doubled when the spouse relief applies (category 2). Residents only.
  let taxRebate = 0;
  if (resident && taxableIncome <= s.taxRebateThreshold) {
    taxRebate = s.taxRebateAmount + (reliefs.spouse > 0 ? s.taxRebateAmount : 0);
  }

  const annualTaxAfterRebate = Math.max(0, annualTaxBeforeRebate - taxRebate);

  // Spread remaining annual tax across remaining months (truncated to 2dp per
  // spec E.1), apply the RM10 rule (E.3), offset zakat, round UP to 5 sen (E.2).
  const previousPcbPaid = num(input.previousPcbPaidYtd);
  const previousZakatPaid = num(input.previousZakatPaidYtd);
  const zakat = num(input.zakatCurrentMonth);
  let mtdMonth = Math.max(0, trunc2((annualTaxAfterRebate - previousPcbPaid - previousZakatPaid) / remainingMonths));
  if (mtdMonth < s.minPcb) mtdMonth = 0;
  const estimatedPcbCurrentMonth = roundTo5Sen(Math.max(0, mtdMonth - zakat));

  const otherDeduction = num(input.otherDeduction);
  const netSalary = round2(grossPay - employeeEpf - otherDeduction - zakat - estimatedPcbCurrentMonth);

  return {
    monthNo,
    grossBasicSalary: grossBasic,
    fixedAllowance,
    additionalRemuneration: additional,
    grossPay,
    epfRate,
    employeeEpf,
    otherDeduction,
    zakatCurrentMonth: zakat,
    previousPcbPaidYtd: previousPcbPaid,
    previousZakatPaidYtd: previousZakatPaid,
    selfRelief: reliefs.self,
    spouseRelief: reliefs.spouse,
    disabledIndividualRelief: reliefs.disabledIndividual,
    disabledSpouseRelief: reliefs.disabledSpouse,
    childRelief: reliefs.child,
    epfReliefUsed,
    estimatedAnnualTaxableIncome: taxableIncome,
    taxBand,
    annualTaxBeforeRebate,
    taxRebate,
    annualTaxAfterRebate,
    remainingMonths,
    estimatedPcbCurrentMonth,
    netSalary,
    status: estimatedPcbCurrentMonth > 0 ? 'PCB Required' : 'No PCB',
  };
}

// ---------------------------------------------------------------------------
// Generate a 12-month schedule that ACCUMULATES previous PCB paid (proper MTD
// behaviour — monthly PCB stays roughly level).
// ---------------------------------------------------------------------------
export function generateSchedule(monthly, settings = DEFAULT_SETTINGS, bands = DEFAULT_TAX_BANDS, overrides = {}) {
  const rows = [];
  let previousPcbPaidYtd = 0;
  let previousZakatPaidYtd = 0;
  const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  for (let m = 1; m <= 12; m++) {
    const ov = overrides[m] || {};
    const row = calculatePcb(
      {
        ...monthly,
        monthNo: m,
        additionalRemuneration: ov.additionalRemuneration ?? monthly.additionalRemuneration ?? 0,
        zakatCurrentMonth: ov.zakatCurrentMonth ?? monthly.zakatCurrentMonth ?? 0,
        previousPcbPaidYtd,
        previousZakatPaidYtd,
      },
      settings,
      bands
    );
    row.month = monthNames[m - 1];
    rows.push(row);
    previousPcbPaidYtd += row.estimatedPcbCurrentMonth;
    previousZakatPaidYtd += row.zakatCurrentMonth;
  }
  return rows;
}

// ===========================================================================
// COMPREHENSIVE e-PCB CALCULATION (full LHDN computerised MTD formula, 2026)
// ===========================================================================

// Child relief by category (per child, at the 100% qualification rate).
// 2026 spec: child <18 or 18+ studying = 2,000; 18+ tertiary = "4 children"
// (8,000); disabled child = "4 children" (8,000); disabled child in tertiary
// education = "8 children" (16,000).
export const CHILD_CATEGORIES = [
  { id: 'under18',       label: 'Under 18 years old',                              relief: (s) => s.childReliefPerChild },
  { id: 'study',         label: '18+ still studying (pre-tertiary, in Malaysia)',  relief: (s) => s.childReliefPerChild },
  { id: 'tertiary',      label: '18+ in tertiary (diploma+ MY / degree+ abroad)',  relief: (s) => s.childTertiaryRelief },
  { id: 'disabled',      label: 'Disabled child',                                  relief: (s) => s.childDisabledRelief },
  { id: 'disabledStudy', label: 'Disabled child in tertiary education',            relief: (s) => s.childDisabledStudyRelief },
];

export function computeChildRelief(detail, simpleCount, settings = DEFAULT_SETTINGS) {
  const s = { ...DEFAULT_SETTINGS, ...settings };
  if (!detail) return s.childReliefPerChild * num(simpleCount);
  let total = 0;
  for (const cat of CHILD_CATEGORIES) {
    const d = detail[cat.id] || {};
    const amt = cat.relief(s);
    total += num(d.r100) * amt + num(d.r50) * (amt / 2);
  }
  return total;
}

// TP1 "current month's deduction" groups — Form TP1 (1/2026).
// Budget 2026 changes: learning-disability intervention raised to 10,000;
// NEW tourist-attraction / cultural-programme admission relief (1,000);
// childcare made a permanent 3,000 and expanded to daycare / after-school
// transit centres for children ≤12; vaccination expanded to all NPRA-approved
// vaccines; EV item expanded to food-waste grinders and home CCTV; life
// insurance expanded to cover children.
export const TP1_GROUPS = [
  { id: 'parents', label: '1. Medical / dental / care for parents / grandparents', cap: 8000, items: [
    { id: 'parents_medical', label: 'Medical treatment, special needs & carer' },
    { id: 'parents_dental',  label: 'Dental treatment' },
    { id: 'parents_checkup', label: 'Full medical checkup incl. all NPRA-approved vaccines', cap: 1000 },
  ] },
  { id: 'support_equip', label: '2. Basic supporting equipment (disabilities)', cap: 6000, single: true },
  { id: 'study', label: '3. Study fees (self)', cap: 7000, items: [
    { id: 'study_other',  label: 'Levels other than Master/PhD (specified fields)' },
    { id: 'study_master', label: "Master's or Doctorate (any field)" },
    { id: 'study_skills', label: 'Upskilling / self-improvement courses', cap: 2000 },
  ] },
  { id: 'medical', label: '4. Medical expenses (self / spouse / child)', cap: 10000, items: [
    { id: 'med_serious',   label: 'Serious illness' },
    { id: 'med_fertility', label: 'Fertility treatment' },
    { id: 'med_vaccine',   label: 'Vaccination (all NPRA-approved vaccines)', cap: 1000 },
    { id: 'med_dental',    label: 'Dental checkup & treatment', cap: 1000 },
    { id: 'med_checkup',   label: 'Full checkup / COVID-19 / mental health', cap: 1000 },
    { id: 'med_learning',  label: 'Learning-disability diagnosis & intervention (≤18)', cap: 10000 },
  ] },
  { id: 'tourism',          label: '5. Tourist attractions & cultural programmes (admission fees)', cap: 1000, single: true },
  { id: 'lifestyle',        label: '6. Lifestyle (books / PC / internet / courses)', cap: 2500, single: true },
  { id: 'lifestyle_sports', label: '7. Lifestyle — sports equipment / facilities / gym', cap: 1000, single: true },
  { id: 'breastfeeding',    label: '8. Breastfeeding equipment (child ≤2)', cap: 1000, single: true },
  { id: 'childcare',        label: '9. Childcare / kindergarten (≤6) / daycare & transit (≤12)', cap: 3000, single: true },
  { id: 'sspn',             label: '10. Net savings in SSPN', cap: 8000, single: true },
  { id: 'alimony',          label: '11. Alimony payments to ex-wife', cap: 4000, single: true },
  { id: 'epf_life', label: '12. Voluntary EPF / life insurance (self, spouse & children)', cap: 7000, items: [
    { id: 'vol_epf',  label: 'Voluntary EPF (incl. mandatory)', cap: 4000 },
    { id: 'life_ins', label: 'Life insurance / takaful', cap: 3000 },
  ] },
  { id: 'prs',         label: '13. PRS & deferred annuity', cap: 3000, single: true },
  { id: 'edu_med_ins', label: '14. Education & medical insurance', cap: 4000, single: true },
  { id: 'perkeso',     label: '15. PERKESO (SOCSO / EIS)', cap: 350, single: true },
  { id: 'ev_green',    label: '16. EV charging / composter / waste grinder / home CCTV', cap: 2500, single: true },
  { id: 'home_loan', label: '17. Interest on first home loan', cap: 7000, items: [
    { id: 'home_500', label: 'House price ≤ RM500,000', cap: 7000 },
    { id: 'home_750', label: 'House price RM500k–750k', cap: 5000 },
  ] },
];

export function computeTp1Total(values = {}) {
  let total = 0;
  for (const g of TP1_GROUPS) {
    if (g.single) {
      total += Math.min(num(values[g.id]), g.cap);
    } else {
      let groupSum = 0;
      for (const it of g.items) {
        const v = it.cap != null ? Math.min(num(values[it.id]), it.cap) : num(values[it.id]);
        groupSum += v;
      }
      total += Math.min(groupSum, g.cap);
    }
  }
  return round2(total);
}

// Full e-PCB style MTD calculation per the 2026 computerised specification.
export function calculateMtdFull(input = {}, settings = DEFAULT_SETTINGS, bands = DEFAULT_TAX_BANDS) {
  const s = { ...DEFAULT_SETTINGS, ...settings };

  // ---- employee category (formula selection, spec section D) ----
  // Resident            -> progressive Table 1 + rebate
  // Non-Resident        -> flat 30% of remuneration (no reliefs)
  // REP / Knowledge Wkr -> 15% of P (full reliefs), rebate T if P <= 35,000
  // C-Suite             -> 15% of P (full reliefs), NO rebate (Table 4)
  const catRaw = (input.employeeCategory || input.residentStatus || 'Resident').toLowerCase();
  let mode = 'resident', categoryLabel = 'Resident', rebateEligible = true;
  if (catRaw.includes('non-resident') || catRaw === 'nonresident') {
    mode = 'nonresident'; categoryLabel = 'Non-Resident'; rebateEligible = false;
  } else if (catRaw.includes('rep') || catRaw.includes('returning')) {
    mode = 'special15'; categoryLabel = 'Returning Expert Programme (REP)'; rebateEligible = true;
  } else if (catRaw.includes('knowledge') || catRaw.includes('irda')) {
    mode = 'special15'; categoryLabel = 'Knowledge Worker (IRDA)'; rebateEligible = true;
  } else if (catRaw.includes('suite') || catRaw.includes('c-suite')) {
    mode = 'special15'; categoryLabel = 'Position C-Suites'; rebateEligible = false;
  }

  const monthNo = Math.min(12, Math.max(1, Math.round(num(input.monthNo) || 1)));
  const n = 12 - monthNo;        // balance of months after the current month
  const np1 = n + 1;             // balance including current month

  // ---- current month remuneration (Y1 includes BIK / VOLA, spec E.11–12) ----
  const currentRemun = num(input.currentRemuneration);
  const bik = num(input.currentBik);
  const vola = num(input.currentVola);
  const Y1 = currentRemun + bik + vola;
  const epfRate = num(input.epfRate);
  const K1 = (input.currentEpf !== undefined && input.currentEpf !== null && input.currentEpf !== '')
    ? num(input.currentEpf) : round2(currentRemun * epfRate);

  // ---- accumulated prior-month figures ----
  const accumRemun = num(input.accumulatedRemuneration);   // ΣY
  const accumEpf = num(input.accumulatedEpf);              // K
  const X = num(input.accumulatedMtdPaid);                 // accumulated MTD paid
  const Z = num(input.accumulatedZakat);                   // accumulated zakat paid
  const accumDeduct = num(input.accumulatedDeductions);    // ΣLP

  // ---- additional remuneration (current month) ----
  const ADD_ITEMS = ['addBonus','addArrears','addCommissions','addGratuity','addCompensation','addDirectorFee','addTaxBorne','addOthers'];
  const totalAdditional = ADD_ITEMS.reduce((a, k) => a + num(input[k]), 0);   // Yt
  const Kt = num(input.addEpf);                                               // EPF on Yt
  const hasAdditional = totalAdditional > 0 || Kt > 0;

  // ---- EPF relief (K* chain, exact per spec) ----
  // Step 1 (normal remuneration; Kt excluded):
  //   K2  = min( trunc2((cap − K − K1) / n), K1 );  relief = K + K1 + K2·n
  // Step 2 (with additional remuneration; Kt included):
  //   K2' = min( trunc2((cap − K − K1 − Kt) / n), K1 );  relief = K + K1 + Kt + K2'·n
  // Both capped at the qualifying amount per year.
  const cap = s.epfReliefCap;
  const K2n = n > 0 ? Math.min(trunc2(Math.max(0, cap - accumEpf - K1) / n), K1) : 0;
  const epfReliefNormal = Math.min(accumEpf + K1 + K2n * n, cap);
  const K2a = n > 0 ? Math.min(trunc2(Math.max(0, cap - accumEpf - K1 - Kt) / n), K1) : 0;
  const epfReliefWithAdd = Math.min(accumEpf + K1 + Kt + K2a * n, cap);

  // ---- marital category (spec categories 1 / 2 / 3) ----
  const ms = (input.maritalStatus || '').toLowerCase();
  let mtdCategory, hasSpouse, childAllowed;
  if (ms.includes('not working')) { mtdCategory = 2; hasSpouse = true; childAllowed = true; }
  else if (ms.includes('working')) { mtdCategory = 3; hasSpouse = true; childAllowed = true; }
  else if (ms.includes('widow') || ms.includes('divorc')) { mtdCategory = 3; hasSpouse = false; childAllowed = true; }
  else if (ms === 'married') {
    // Legacy master-record shape: maritalStatus 'Married' + separate spouseWorking
    // flag. A working spouse is category 3 (no spouse relief), else category 2.
    const sw = input.spouseWorking === true || input.spouseWorking === 'Yes';
    mtdCategory = sw ? 3 : 2; hasSpouse = true; childAllowed = true;
  }
  else { mtdCategory = 1; hasSpouse = false; childAllowed = false; } // single

  // ---- reliefs & deductions [D + S + DU + SU + QC + (ΣLP + LP1)] ----
  const D = s.selfRelief;
  const S = mtdCategory === 2 ? s.spouseRelief : 0;
  const DU = (input.disabledIndividual === true || input.disabledIndividual === 'Yes') ? s.disabledIndividualRelief : 0;
  const SU = (hasSpouse && (input.disabledSpouse === true || input.disabledSpouse === 'Yes')) ? s.disabledSpouseRelief : 0;
  const QC = childAllowed ? computeChildRelief(input.childrenDetail, input.children, s) : 0;
  const LP1 = computeTp1Total(input.deductions || {});
  const otherReliefs = D + S + DU + SU + QC + accumDeduct + LP1;
  const totalDeductions = otherReliefs + epfReliefNormal;

  // ---- chargeable income P ----
  const annualNormalGross = accumRemun + Y1 * np1;   // ΣY + Y1 + Y2·n (Y2 = Y1)
  const P_normal = Math.max(0, annualNormalGross - epfReliefNormal - otherReliefs);
  const P_withAdd = Math.max(0, annualNormalGross + totalAdditional - epfReliefWithAdd - otherReliefs);
  const netAdditional = Math.max(0, totalAdditional - Math.max(0, epfReliefWithAdd - epfReliefNormal - (K2a - K2n) * n));

  // ---- annual tax on P (Table 1 for residents; 15% flat for REP/KW/C-Suite) ----
  const rebateFor = (P) => (rebateEligible && P <= s.taxRebateThreshold
    ? s.taxRebateAmount * (mtdCategory === 2 ? 2 : 1) : 0);
  const taxOn = (P) => {
    if (mode === 'special15') {
      const gross = P * s.specialSchemeRate;
      const reb = rebateFor(P);
      return { gross, rebate: reb, net: Math.max(0, gross - reb), band: '15%' };
    }
    const r = progressiveAnnualTax(P, bands);
    const reb = rebateFor(P);
    return { gross: r.tax, rebate: reb, net: Math.max(0, r.tax - reb), band: r.band };
  };

  const zakatCurrent = num(input.zakatCurrentMonth);
  const departureLevy = num(input.departureLevy);

  let normalMtd, additionalMtd, taxBand, annualTaxNormal, rebate, annualTaxNet;
  if (mode === 'nonresident') {
    // 30% of remuneration; no reliefs, no rebate, no accumulation spreading.
    taxBand = '—';
    annualTaxNormal = (annualNormalGross + totalAdditional) * s.nonResidentRate;
    annualTaxNet = annualTaxNormal;
    rebate = 0;
    normalMtd = trunc2(Y1 * s.nonResidentRate);
    additionalMtd = trunc2(totalAdditional * s.nonResidentRate);
  } else {
    // Step 1[C]: MTD on net normal remuneration (truncated to 2dp per E.1).
    const tn = taxOn(P_normal);
    taxBand = tn.band; annualTaxNormal = tn.gross; rebate = tn.rebate; annualTaxNet = tn.net;
    const stepC = Math.max(0, trunc2((tn.net - (Z + X)) / np1));
    normalMtd = stepC;
    additionalMtd = 0;
    if (hasAdditional) {
      // Step 1[E]: total MTD for a year = X + StepC·(n+1)
      const step1E = X + stepC * np1;
      // Step 3: total tax for a year on P including additional remuneration.
      const ta = taxOn(P_withAdd);
      // Step 4: MTD for additional = Step 3 − (Step 1[E] + zakat paid).
      additionalMtd = Math.max(0, trunc2(ta.net - (step1E + Z)));
    }
  }

  // RM10 rule (spec E.3–E.5) applies PER COMPONENT, before zakat:
  //   a. MTD for current month < 10  → 0
  //   c. MTD for additional  < 10   → 0
  // Zakat/levy then offsets — a negative normal component carries into the
  // additional component (spec E.5 examples) — and the net after zakat is
  // deducted even if below RM10 (rule 4).
  const normalMtd0 = normalMtd < s.minPcb ? 0 : normalMtd;
  const additionalMtd0 = additionalMtd < s.minPcb ? 0 : additionalMtd;
  const payable = Math.max(0, (normalMtd0 - zakatCurrent - departureLevy) + additionalMtd0);
  const netMtd = roundTo5Sen(payable);   // E.1 truncation + E.2 round-up to 5 sen

  // ---- net salary (cash) ----
  const employeeEpf = K1;  // actual EPF deducted from this month's pay
  const netSalary = round2(currentRemun + totalAdditional - employeeEpf - Kt - zakatCurrent - netMtd);

  return {
    monthNo, residentStatus: categoryLabel, employeeCategory: categoryLabel, mtdCategory,
    remainingMonths: np1,
    // remuneration
    currentRemuneration: currentRemun, bik, vola, currentGross: Y1,
    employeeEpf, currentEpf: K1,
    // additional
    totalAdditional, additionalEpf: Kt, netAdditional,
    // reliefs / deductions
    selfRelief: D, spouseRelief: S, disabledIndividualRelief: DU, disabledSpouseRelief: SU,
    childRelief: QC, epfReliefUsed: epfReliefNormal, tp1Deductions: LP1,
    accumulatedDeductions: accumDeduct, totalDeductions,
    // chargeable income / tax
    annualNormalGross, estimatedAnnualTaxableIncome: P_normal, chargeableWithAdditional: P_withAdd,
    taxBand, annualTaxBeforeRebate: annualTaxNormal, taxRebate: rebate,
    annualTaxAfterRebate: annualTaxNet,
    // MTD (components truncated to 2dp; final payable rounded up to 5 sen)
    normalMtd: normalMtd0, additionalMtd: additionalMtd0,
    zakatCurrentMonth: zakatCurrent, departureLevy,
    estimatedPcbCurrentMonth: netMtd, netSalary,
    status: netMtd > 0 ? 'PCB Required' : 'No PCB',
  };
}
