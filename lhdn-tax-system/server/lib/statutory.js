// ===========================================================================
// Malaysian statutory contributions: EPF (KWSP), SOCSO (PERKESO), EIS/SIP and
// the new SOCSO "Lindung 24 Jam" (SKBBK) non-occupational accident scheme.
//
// Method (verified against PERKESO published figures):
//   SOCSO / EIS / SKBBK use a banded "Rate of Contribution" schedule. Each band's
//   contribution is computed on the band MIDPOINT (e.g. the RM2,900.01-3,000.00
//   band uses RM2,950), per component, rounded to the nearest 5 sen (ties to even).
//   Wage ceiling RM6,000 (effective 1 Oct 2024).
//   EPF uses the Third Schedule: for wages <= RM20,000 the wage is taken to the
//   top of its RM20 bracket; contribution = rate x base, rounded UP to the next
//   ringgit (no cents). Above RM20,000 the exact wage is used.
//
// The numeric RATES below (ceiling, EPF %, SOCSO/EIS/SKBBK %) can be overridden
// at runtime by passing a `rates` object (see DEFAULT_RATES / ratesFromConfig),
// which is how the Rate Updates admin screen feeds gazetted changes through the
// statutoryrates collection. The band edges and rounding are regulatory METHOD
// and remain fixed in code.
// ===========================================================================

const num = (v) => (Number.isFinite(+v) ? +v : 0);
const numOr = (v, d) => (Number.isFinite(+v) ? +v : d);

// Round to nearest 5 sen, ties-to-even (matches the PERKESO schedule).
export function round5(x) {
  const scaled = num(x) * 20;
  const floor = Math.floor(scaled);
  const diff = scaled - floor;
  let r;
  if (diff > 0.5 + 1e-9) r = floor + 1;
  else if (diff < 0.5 - 1e-9) r = floor;
  else r = (floor % 2 === 0) ? floor : floor + 1; // exact .5 -> even
  return r / 20;
}
const ceilRinggit = (x) => Math.ceil(num(x) - 1e-9);
// SKBBK (provisional, new scheme) appears to round 5-sen ties up rather than to even.
const round5up = (x) => Math.round(num(x) * 20) / 20;

// ---------------------------------------------------------------------------
// Default rate set — the gazetted figures validated against PERKESO / KWSP.
// Anything here can be overridden via the statutoryrates document.
// ---------------------------------------------------------------------------
export const DEFAULT_RATES = {
  wageCeiling: 6000,                        // SOCSO / EIS / SKBBK monthly ceiling
  epf: {
    bracketStep: 20,                        // Third Schedule RM20 brackets
    employerThreshold: 5000,                // <= threshold uses employerLow, else employerHigh
    categories: {
      below60:       { label: 'Below 60 — Malaysian / PR', employee: 0.11, employerLow: 0.13, employerHigh: 0.12 },
      age60_citizen: { label: '60 & above — Malaysian citizen', employee: 0, employerLow: 0.04, employerHigh: 0.04 },
      age60_pr:      { label: '60 & above — PR', employee: 0.055, employerLow: 0.065, employerHigh: 0.06 },
      foreign:       { label: 'Foreign worker (from Oct 2025)', employee: 0.02, employerLow: 0.02, employerHigh: 0.02 },
    },
  },
  socso: {
    cat1: { employmentInjury: 0.0125, invalidity: 0.005 }, // employer EI + invalidity (each side)
    cat2: { employmentInjury: 0.0125 },                    // employer EI only
  },
  eis: { employee: 0.002, employer: 0.002 },
  // SKBBK (SOCSO Lindung 24 Jam) begins with the JUNE 2026 salary — it must not
  // appear on Jan–May 2026 payslips. effectiveYear/effectiveMonth gate this;
  // set effectiveMonth to 0 to apply in all months of effectiveYear onward.
  skbbk: { activePhase: 1, employeeBorne: true, phases: { 1: 0.0075, 2: 0.01, 3: 0.0125 }, effectiveYear: 2026, effectiveMonth: 6 },
};

// True if SKBBK applies for the given payroll month/year (June 2026 onward).
// When year is not supplied, the scheme is assumed to be in force (back-compat).
export function skbbkInForce(rates = DEFAULT_RATES, monthNo, year) {
  const ey = rates.skbbk && rates.skbbk.effectiveYear;
  const em = rates.skbbk && rates.skbbk.effectiveMonth;
  if (ey == null) return true;                 // no effective date configured
  if (year == null) return true;               // caller didn't scope by year
  if (Number(year) < ey) return false;
  if (Number(year) > ey) return true;
  if (monthNo == null || em == null) return true;
  return Number(monthNo) >= em;                // same year: month must reach start
}

// Back-compat constant exports (equal to the defaults).
export const WAGE_CEILING = DEFAULT_RATES.wageCeiling;
export const SKBBK_PHASE_RATES = DEFAULT_RATES.skbbk.phases;
export const EPF_CATEGORIES = DEFAULT_RATES.epf.categories;

// Map a statutoryrates document (Mongoose doc or plain API JSON) to a rates object,
// filling any missing field from DEFAULT_RATES so partial documents are safe.
export function ratesFromConfig(doc) {
  if (!doc) return DEFAULT_RATES;
  const d = (typeof doc.toObject === 'function') ? doc.toObject() : doc;
  const D = DEFAULT_RATES;
  let phases = D.skbbk.phases;
  const pr = d.skbbk && d.skbbk.phases;
  if (pr) phases = (pr instanceof Map) ? Object.fromEntries(pr) : pr;
  const cat = (d.epf && d.epf.categories) || {};
  const pick = (c, def) => (c ? {
    label: c.label || def.label,
    employee: numOr(c.employee, def.employee),
    employerLow: numOr(c.employerLow, def.employerLow),
    employerHigh: numOr(c.employerHigh, def.employerHigh),
  } : def);
  return {
    wageCeiling: numOr(d.wageCeiling, D.wageCeiling),
    epf: {
      bracketStep: numOr(d.epf && d.epf.bracketStep, D.epf.bracketStep),
      employerThreshold: numOr(d.epf && d.epf.employerThreshold, D.epf.employerThreshold),
      categories: {
        below60: pick(cat.below60, D.epf.categories.below60),
        age60_citizen: pick(cat.age60_citizen, D.epf.categories.age60_citizen),
        age60_pr: pick(cat.age60_pr, D.epf.categories.age60_pr),
        foreign: pick(cat.foreign, D.epf.categories.foreign),
      },
    },
    socso: {
      cat1: {
        employmentInjury: numOr(d.socso && d.socso.cat1 && d.socso.cat1.employmentInjury, D.socso.cat1.employmentInjury),
        invalidity: numOr(d.socso && d.socso.cat1 && d.socso.cat1.invalidity, D.socso.cat1.invalidity),
      },
      cat2: { employmentInjury: numOr(d.socso && d.socso.cat2 && d.socso.cat2.employmentInjury, D.socso.cat2.employmentInjury) },
    },
    eis: { employee: numOr(d.eis && d.eis.employee, D.eis.employee), employer: numOr(d.eis && d.eis.employer, D.eis.employer) },
    skbbk: (() => {
      // The persisted model stores a single effectiveFrom Date; derive the
      // year/month the engine gates on from it, else fall back to config/defaults.
      const ef = d.skbbk && d.skbbk.effectiveFrom ? new Date(d.skbbk.effectiveFrom) : null;
      const ey = ef && !isNaN(ef) ? ef.getUTCFullYear() : numOr(d.skbbk && d.skbbk.effectiveYear, D.skbbk.effectiveYear);
      const em = ef && !isNaN(ef) ? ef.getUTCMonth() + 1 : numOr(d.skbbk && d.skbbk.effectiveMonth, D.skbbk.effectiveMonth);
      return {
        activePhase: numOr(d.skbbk && d.skbbk.activePhase, D.skbbk.activePhase),
        employeeBorne: (d.skbbk && d.skbbk.employeeBorne) !== false,
        phases,
        effectiveYear: ey,
        effectiveMonth: em,
      };
    })(),
  };
}

// ---------------------------------------------------------------------------
// Wage bands shared by SOCSO / EIS / SKBBK.
// ---------------------------------------------------------------------------
export function contributionBands(ceiling = DEFAULT_RATES.wageCeiling) {
  const edges = [0, 30, 50, 70, 100, 140, 200, 300, 400, 500, 600, 700, 800, 900, 1000];
  for (let w = 1100; w <= ceiling; w += 100) edges.push(w);
  const bands = [];
  for (let i = 0; i < edges.length - 1; i++) {
    const lower = edges[i], upper = edges[i + 1];
    bands.push({ lower, upper, mid: (lower + upper) / 2, top: i === edges.length - 2 });
  }
  return bands;
}

// Reference (band midpoint) for a wage, capped at the ceiling.
function bandMid(wage, ceiling = DEFAULT_RATES.wageCeiling) {
  const w = Math.min(num(wage), ceiling);
  const bands = contributionBands(ceiling);
  for (const b of bands) if (w > b.lower && w <= b.upper) return b.mid;
  return bands[bands.length - 1].mid; // >= ceiling -> top band
}

// ---------------------------------------------------------------------------
// SOCSO (PERKESO). Category 1: < 60 (Employment Injury 1.25% + Invalidity 0.5%
// employer; Invalidity 0.5% employee). Category 2: >= 60 / certain first-timers
// (Employment Injury only, 1.25% employer; no employee share).
// ---------------------------------------------------------------------------
export function socsoContribution(wage, category = 1, rates = DEFAULT_RATES) {
  if (num(wage) <= 0) {
    return { employee: 0, employer: 0, total: 0, employmentInjury: 0, invalidityEmployer: 0, category: Number(category) === 2 ? 2 : 1 };
  }
  const ref = bandMid(wage, rates.wageCeiling);
  const s = rates.socso;
  if (Number(category) === 2) {
    const employer = round5(s.cat2.employmentInjury * ref);
    return { employee: 0, employer, total: employer, category: 2 };
  }
  const employerEI = round5(s.cat1.employmentInjury * ref);   // Employment Injury (employer)
  const invalidity = round5(s.cat1.invalidity * ref);         // Invalidity (each side)
  const employer = round5(employerEI + invalidity);
  return {
    employee: invalidity, employer, total: round5(employer + invalidity),
    employmentInjury: employerEI, invalidityEmployer: invalidity, category: 1,
  };
}

// EIS / SIP: 0.2% employer + 0.2% employee (age 18-60).
export function eisContribution(wage, rates = DEFAULT_RATES) {
  if (num(wage) <= 0) return { employee: 0, employer: 0, total: 0 };
  const ref = bandMid(wage, rates.wageCeiling);
  const employee = round5(rates.eis.employee * ref);
  const employer = round5(rates.eis.employer * ref);
  return { employee, employer, total: round5(employee + employer) };
}

// SOCSO Lindung 24 Jam (SKBBK) - employee-borne, phased. Effective 1 Jun 2026.
// SKBBK is employee-borne and phased, and only applies from the June 2026 salary.
// Pass { monthNo, year } to enforce the effective date; a month before the start
// (e.g. Jan–May 2026) returns zero and is flagged not-in-force.
export function skbbkContribution(wage, phase, rates = DEFAULT_RATES, when = {}) {
  const ph = (phase == null) ? rates.skbbk.activePhase : phase;
  const rate = (rates.skbbk.phases[ph] != null) ? rates.skbbk.phases[ph] : rates.skbbk.phases[1];
  const inForce = skbbkInForce(rates, when.monthNo, when.year);
  const employee = (!inForce || rates.skbbk.employeeBorne === false || num(wage) <= 0)
    ? 0 : round5up(rate * bandMid(wage, rates.wageCeiling));
  return { employee, employer: 0, total: employee, phase: Number(ph), rate, inForce };
}

// ---------------------------------------------------------------------------
// EPF (KWSP) Third Schedule.
// ---------------------------------------------------------------------------
// Third Schedule brackets: RM20 steps up to RM5,000, RM100 steps from
// RM5,000.01 to RM20,000, exact wage above RM20,000.
function epfWageBase(wage, step = 20) {
  const w = num(wage);
  if (w > 20000) return w;
  if (w > 5000) return Math.ceil(w / 100) * 100; // RM100 bracket above 5,000
  return Math.ceil(w / step) * step;             // top of RM(step) bracket
}

export function epfContribution(wage, category = 'below60', rates = DEFAULT_RATES) {
  const cats = rates.epf.categories;
  const c = cats[category] || cats.below60;
  const w = num(wage);
  // Foreign workers use a flat exact-percentage method (no bracket).
  const base = category === 'foreign' ? w : epfWageBase(w, rates.epf.bracketStep);
  const employerRate = w <= rates.epf.employerThreshold ? c.employerLow : c.employerHigh;
  const employee = ceilRinggit(c.employee * base);
  const employer = ceilRinggit(employerRate * base);
  return { employee, employer, total: employee + employer, employerRate, employeeRate: c.employee };
}

// ---------------------------------------------------------------------------
// Combined monthly statutory deductions for an employee.
// opts: { socsoCategory, epfCategory, skbbkPhase, includeSkbbk, eisEligible }
// ---------------------------------------------------------------------------
export function statutoryDeductions(wage, opts = {}, rates = DEFAULT_RATES) {
  const {
    socsoCategory = 1, epfCategory = 'below60', skbbkPhase,
    includeSkbbk = true, eisEligible = true, monthNo, year,
  } = opts;
  const epf = epfContribution(wage, epfCategory, rates);
  const socso = socsoContribution(wage, socsoCategory, rates);
  const eis = eisEligible && socsoCategory !== 2 ? eisContribution(wage, rates) : { employee: 0, employer: 0, total: 0 };
  const skbbk = includeSkbbk ? skbbkContribution(wage, skbbkPhase, rates, { monthNo, year }) : { employee: 0, employer: 0, total: 0, inForce: false };
  const employeeTotal = round5(epf.employee + socso.employee + eis.employee + skbbk.employee);
  const employerTotal = round5(epf.employer + socso.employer + eis.employer + skbbk.employer);
  return { epf, socso, eis, skbbk, employeeTotal, employerTotal };
}

// ---------------------------------------------------------------------------
// Reference tables for display (range + category).
// ---------------------------------------------------------------------------
function rangeLabel(b) {
  const lo = b.lower === 0 ? 0.01 : b.lower + 0.01;
  const fmt = (v) => v.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (b.top) return `RM${fmt(lo)} and above`;
  return `RM${fmt(lo)} – RM${fmt(b.upper)}`;
}

export function socsoTable(rates = DEFAULT_RATES) {
  return contributionBands(rates.wageCeiling).map((b) => {
    const c1 = socsoContribution(b.upper, 1, rates), c2 = socsoContribution(b.upper, 2, rates);
    return { range: rangeLabel(b), cat1Employer: c1.employer, cat1Employee: c1.employee, cat1Total: c1.total, cat2Employer: c2.employer };
  });
}
export function eisTable(rates = DEFAULT_RATES) {
  return contributionBands(rates.wageCeiling).map((b) => {
    const e = eisContribution(b.upper, rates);
    return { range: rangeLabel(b), employer: e.employer, employee: e.employee, total: e.total };
  });
}
export function skbbkTable(rates = DEFAULT_RATES) {
  return contributionBands(rates.wageCeiling).map((b) => ({
    range: rangeLabel(b),
    phase1: skbbkContribution(b.upper, 1, rates).employee,
    phase2: skbbkContribution(b.upper, 2, rates).employee,
    phase3: skbbkContribution(b.upper, 3, rates).employee,
  }));
}
// EPF: a representative contribution table (RM steps to maxWage) for the main categories.
export function epfTable(step = 500, maxWage = 10000, rates = DEFAULT_RATES) {
  const rows = [];
  for (let w = step; w <= maxWage; w += step) {
    const below = epfContribution(w, 'below60', rates);
    const cit = epfContribution(w, 'age60_citizen', rates);
    const foreign = epfContribution(w, 'foreign', rates);
    rows.push({
      wage: w,
      belowEmployee: below.employee, belowEmployer: below.employer,
      age60Employer: cit.employer, foreignEach: foreign.employee,
    });
  }
  return rows;
}

export function statutoryTables(rates = DEFAULT_RATES) {
  return { epf: epfTable(500, 10000, rates), epfCategories: rates.epf.categories, socso: socsoTable(rates), skbbk: skbbkTable(rates), eis: eisTable(rates) };
}
