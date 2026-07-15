import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { rm, pct } from '../format.js';

const FALLBACK = [
  { code: 'A', lower: 0, upper: 5000, base: 0, rate: 0.0 },
  { code: 'B', lower: 5000, upper: 20000, base: 0, rate: 0.01 },
  { code: 'C', lower: 20000, upper: 35000, base: 150, rate: 0.03 },
  { code: 'D', lower: 35000, upper: 50000, base: 600, rate: 0.06 },
  { code: 'E', lower: 50000, upper: 70000, base: 1500, rate: 0.11 },
  { code: 'F', lower: 70000, upper: 100000, base: 3700, rate: 0.19 },
  { code: 'G', lower: 100000, upper: 400000, base: 9400, rate: 0.25 },
  { code: 'H', lower: 400000, upper: 600000, base: 84400, rate: 0.26 },
  { code: 'I', lower: 600000, upper: 2000000, base: 136400, rate: 0.28 },
  { code: 'J', lower: 2000000, upper: 999999999, base: 528400, rate: 0.30 },
];

const range = (b) =>
  b.upper >= 999999999 ? `${rm(b.lower)} and above` : `${rm(b.lower)} – ${rm(b.upper)}`;

export default function TaxRates({ settings }) {
  const [bands, setBands] = useState(FALLBACK);

  useEffect(() => {
    api.getTaxBands().then((b) => { if (Array.isArray(b) && b.length) setBands(b); }).catch(() => {});
  }, []);

  const s = settings || {};
  const reliefs = [
    ['Self / individual', s.selfRelief ?? 9000, 'Always granted'],
    ['Spouse', s.spouseRelief ?? 4000, 'Married & spouse not working'],
    ['Child (per child)', s.childReliefPerChild ?? 2000, 'Per eligible child'],
    ['Disabled individual', s.disabledIndividualRelief ?? 6000, 'Additional, if applicable'],
    ['Disabled spouse', s.disabledSpouseRelief ?? 5000, 'Additional, if applicable'],
    ['EPF + life insurance cap', s.epfReliefCap ?? 4000, 'Maximum EPF relief per year'],
  ];

  return (
    <div className="grid">
      <div className="card">
        <div className="card-h">
          <h2>Resident progressive tax bands</h2>
          <span className="sub">Chargeable income · tax = base + (income − lower) × rate</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Band</th><th>Chargeable income (RM)</th>
                <th className="num">Base tax (RM)</th><th className="num">Rate on excess</th>
              </tr>
            </thead>
            <tbody>
              {bands.map((b) => (
                <tr key={b.code}>
                  <td><span className="band-chip">{b.code}</span></td>
                  <td>{range(b)}</td>
                  <td className="num">{rm(b.base)}</td>
                  <td className="num">{pct(b.rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid two-col">
        <div className="card">
          <div className="card-h"><h2>Statutory reliefs</h2></div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Relief</th><th className="num">Amount (RM)</th><th>Condition</th></tr>
              </thead>
              <tbody>
                {reliefs.map(([label, amt, cond]) => (
                  <tr key={label}>
                    <td>{label}</td>
                    <td className="num">{rm(amt)}</td>
                    <td className="muted">{cond}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-h"><h2>Other parameters</h2></div>
          <div className="table-wrap">
            <table>
              <tbody>
                <tr><td>Year of assessment</td><td className="num">{s.yearOfAssessment ?? '—'}</td></tr>
                <tr><td>Default EPF employee rate</td><td className="num">{pct(s.epfEmployeeRate ?? 0.11)}</td></tr>
                <tr><td>Non-resident flat rate</td><td className="num">{pct(s.nonResidentRate ?? 0.30)}</td></tr>
                <tr><td>Tax rebate threshold</td><td className="num">{rm(s.taxRebateThreshold ?? 35000)}</td></tr>
                <tr><td>Tax rebate amount</td><td className="num">{rm(s.taxRebateAmount ?? 400)}</td></tr>
              </tbody>
            </table>
          </div>
          <div className="card-pad" style={{ paddingTop: 0 }}>
            <p className="muted" style={{ fontSize: 12 }}>
              Rebate applies to residents whose chargeable income is at or below the threshold
              (doubled when a spouse relief is claimed).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
