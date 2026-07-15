// e-PCB form definitions (mirror the engine's TP1_GROUPS / CHILD_CATEGORIES so the
// UI can render fields and show a live capped total; the server calc is authoritative).

export const CHILD_CATEGORIES = [
  { id: 'under18',       label: 'Under 18 years old',                               relief: 2000 },
  { id: 'study',         label: '18+ still studying (pre-tertiary, in Malaysia)',   relief: 2000 },
  { id: 'tertiary',      label: '18+ in tertiary (diploma+ MY / degree+ abroad)',   relief: 8000 },
  { id: 'disabled',      label: 'Disabled child',                                   relief: 8000 },
  { id: 'disabledStudy', label: 'Disabled child in tertiary education',             relief: 16000 },
];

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

export const ADDITIONAL_ITEMS = [
  { id: 'addBonus', label: 'Bonus' },
  { id: 'addArrears', label: 'Arrears' },
  { id: 'addCommissions', label: 'Commissions (not paid monthly)' },
  { id: 'addGratuity', label: 'Gratuity' },
  { id: 'addCompensation', label: 'Compensation' },
  { id: 'addDirectorFee', label: "Director's fee (not paid monthly)" },
  { id: 'addTaxBorne', label: 'Income tax paid by employer' },
  { id: 'addOthers', label: 'Others' },
];

const n = (v) => (Number.isFinite(+v) ? +v : 0);

export function tp1Total(values = {}) {
  let total = 0;
  for (const g of TP1_GROUPS) {
    if (g.single) { total += Math.min(n(values[g.id]), g.cap); continue; }
    let sum = 0;
    for (const it of g.items) sum += it.cap != null ? Math.min(n(values[it.id]), it.cap) : n(values[it.id]);
    total += Math.min(sum, g.cap);
  }
  return total;
}

export function childReliefTotal(detail = {}) {
  let t = 0;
  for (const c of CHILD_CATEGORIES) {
    const d = detail[c.id] || {};
    t += n(d.r100) * c.relief + n(d.r50) * (c.relief / 2);
  }
  return t;
}

export function blankEpcb() {
  return {
    name: '', identificationNo: '', monthNo: 1, employeeCategory: 'Resident',
    maritalStatus: 'Single / spouse does not claim child relief',
    disabledIndividual: false, disabledSpouse: false,
    childrenDetail: {}, accumulatedRemuneration: 0, accumulatedEpf: 0, accumulatedMtdPaid: 0, accumulatedZakat: 0, accumulatedDeductions: 0,
    currentRemuneration: 5000, epfRate: 0.11, currentEpf: '', currentBik: 0, currentVola: 0,
    addEpf: 0, deductions: {}, zakatCurrentMonth: 0, departureLevy: 0,
  };
}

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
