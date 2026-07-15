import { useEffect, useMemo, useState } from 'react';
import { statutoryTables, ratesFromConfig, DEFAULT_RATES } from '../lib/statutory.js';
import { api } from '../api.js';
import { rm, rm0, pct1 } from '../format.js';

function StatTable({ title, sub, head, rows }) {
  return (
    <div className="card">
      <div className="card-h"><h2>{title}</h2></div>
      <div className="card-pad" style={{ paddingBottom: 0 }}>
        {sub && <p className="muted" style={{ marginTop: 0, fontSize: 12 }}>{sub}</p>}
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr>{head.map((h, i) => <th key={i} className={i === 0 ? '' : 'num'}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>{r.map((c, j) => <td key={j} className={j === 0 ? '' : 'num'}>{c}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function Statutory() {
  const [rates, setRates] = useState(DEFAULT_RATES);
  useEffect(() => { api.getActiveStatutoryRate().then((d) => setRates(ratesFromConfig(d))).catch(() => {}); }, []);
  const t = useMemo(() => statutoryTables(rates), [rates]);
  const EPF_CATEGORIES = t.epfCategories;
  return (
    <div className="grid">
      <div className="note">
        Statutory contribution schedules. Monthly wage ceiling for SOCSO, EIS and SKBBK is <strong>RM6,000</strong> (effective 1 Oct 2024).
        SOCSO / EIS / SKBBK are banded — each band's contribution is taken on the band mid-point and rounded to the nearest 5 sen.
        EPF follows the Third Schedule (wage taken to the top of its RM20 band; contribution rounded up to the next ringgit).
        <strong> SOCSO “Lindung 24 Jam” (SKBBK)</strong> is the new non-occupational 24-hour accident scheme — employee-borne, effective 1 Jun 2026; rates phased and provisional.
        Confirm against the official KWSP / PERKESO schedules.
      </div>

      <StatTable
        title="EPF / KWSP — rate by category"
        sub="Third Schedule, EPF Act 1991. Employee share is read from the schedule for wages ≤ RM20,000; the exact percentage applies above RM20,000."
        head={['Category', 'Employee', 'Employer ≤ RM5,000', 'Employer > RM5,000']}
        rows={Object.values(EPF_CATEGORIES).map((c) => [c.label, pct1(c.employee), pct1(c.employerLow), pct1(c.employerHigh)])}
      />

      <StatTable
        title="EPF / KWSP — sample monthly contribution (RM)"
        sub="Indicative amounts at RM500 steps. Foreign-worker rate (2% / 2%) effective October 2025."
        head={['Monthly wage', 'Employee 11%', 'Employer 13% / 12%', '60+ citizen (er 4%)', 'Foreign (each 2%)']}
        rows={t.epf.map((r) => [rm0(r.wage), rm(r.belowEmployee), rm(r.belowEmployer), rm(r.age60Employer), rm(r.foreignEach)])}
      />

      <StatTable
        title="SOCSO / PERKESO — contribution by wage band & category"
        sub="Category 1 (< 60): Employment Injury + Invalidity — employer 1.75%, employee 0.5%. Category 2 (≥ 60 / certain first-timers): Employment Injury only — employer 1.25%, no employee share. Wage ceiling RM6,000."
        head={['Monthly wage', 'Cat 1 employer', 'Cat 1 employee', 'Cat 1 total', 'Cat 2 employer']}
        rows={t.socso.map((r) => [r.range, rm(r.cat1Employer), rm(r.cat1Employee), rm(r.cat1Total), rm(r.cat2Employer)])}
      />

      <StatTable
        title="SOCSO Lindung 24 Jam (SKBBK) — employee contribution by band"
        sub="Skim Kemalangan Bukan Bencana Kerja — 24-hour non-occupational accident scheme, effective 1 Jun 2026. Fully employee-borne; wage ceiling RM6,000. Employee rate phased. PROVISIONAL — confirm against the official PERKESO schedule."
        head={['Monthly wage', 'Phase 1 (0.75%)', 'Phase 2 (1.00%)', 'Phase 3 (1.25%)']}
        rows={t.skbbk.map((r) => [r.range, rm(r.phase1), rm(r.phase2), rm(r.phase3)])}
      />

      <StatTable
        title="EIS / SIP — contribution by wage band"
        sub="Employment Insurance System (Sistem Insurans Pekerjaan): 0.2% employer + 0.2% employee, ages 18–60. Wage ceiling RM6,000."
        head={['Monthly wage', 'Employer 0.2%', 'Employee 0.2%', 'Total 0.4%']}
        rows={t.eis.map((r) => [r.range, rm(r.employer), rm(r.employee), rm(r.total)])}
      />

      <div className="card"><div className="card-pad"><p className="muted" style={{ margin: 0 }}>Sources: KWSP Third Schedule (EPF Act 1991); PERKESO Rate of Contribution (Act 4 &amp; Act 800). Confirm final figures against the official KWSP / PERKESO schedules before submission.</p></div></div>
    </div>
  );
}
