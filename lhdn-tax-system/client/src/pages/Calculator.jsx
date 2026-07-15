import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { rm } from '../format.js';
import {
  CHILD_CATEGORIES, TP1_GROUPS, ADDITIONAL_ITEMS, EMPLOYEE_CATEGORIES, MARITAL_OPTIONS,
  tp1Total, childReliefTotal, blankEpcb,
} from '../lib/epcbForm.js';
import { downloadPcbResultPdf } from '../lib/pcbPdf.js';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const num = (v) => (Number.isFinite(+v) ? +v : 0);

function Section({ title, sub, open, onToggle, children }) {
  return (
    <div className="card">
      <div className="card-h sec-h" onClick={onToggle}>
        <div><h2>{title}</h2>{sub && <span className="sub">{sub}</span>}</div>
        <span className="chevron">{open ? '▾' : '▸'}</span>
      </div>
      {open && <div className="card-pad">{children}</div>}
    </div>
  );
}

const Row = ({ label, value, strong, accent }) => (
  <div className={`result-row ${strong ? 'strong' : ''}`}>
    <span>{label}</span><span className="tnum" style={accent ? { color: accent } : undefined}>{value}</span>
  </div>
);

export default function Calculator({ settings, year }) {
  const [f, setF] = useState(blankEpcb());
  const [open, setOpen] = useState({ who: true, kids: false, accum: false, cur: true, add: false, ded: false, reb: false });
  const [res, setRes] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState([]);
  const [savedId, setSavedId] = useState('');
  const [saveLabel, setSaveLabel] = useState('');
  const [saveMsg, setSaveMsg] = useState('');

  useEffect(() => { api.listCalculations(`?year=${year}`).then(setSaved).catch(() => {}); }, [year]);

  const toggle = (k) => setOpen((p) => ({ ...p, [k]: !p[k] }));
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const numf = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value === '' ? '' : Number(e.target.value) }));
  const boolf = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value === 'Yes' }));
  const setChild = (cat, rate) => (e) => setF((p) => ({
    ...p, childrenDetail: { ...p.childrenDetail, [cat]: { ...(p.childrenDetail[cat] || {}), [rate]: e.target.value === '' ? '' : Number(e.target.value) } },
  }));
  const setDed = (id) => (e) => setF((p) => ({ ...p, deductions: { ...p.deductions, [id]: e.target.value === '' ? '' : Number(e.target.value) } }));

  // Only non-residents lose reliefs; REP / Knowledge Worker / C-Suite are taxed
  // at 15% of P but keep full reliefs per the 2026 spec, so leave those editable.
  const flat = f.employeeCategory === 'Non-Resident';
  const liveTp1 = useMemo(() => tp1Total(f.deductions), [f.deductions]);
  const liveChild = useMemo(() => childReliefTotal(f.childrenDetail), [f.childrenDetail]);
  const totalAdditional = useMemo(() => ADDITIONAL_ITEMS.reduce((a, it) => a + num(f[it.id]), 0), [f]);

  const calc = async () => {
    setErr(''); setBusy(true);
    try { setRes(await api.calculateFull(f)); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const reset = () => { setF(blankEpcb()); setRes(null); setErr(''); setSavedId(''); setSaveMsg(''); };

  const saveScenario = async () => {
    setErr(''); setSaveMsg('');
    try {
      const label = saveLabel || `${f.name || 'Scenario'} — ${MONTHS[(f.monthNo || 1) - 1]}`;
      const doc = await api.saveCalculation({ label, employeeId: '', yearOfAssessment: year, input: f });
      setSaved((s) => [doc, ...s]); setSaveLabel(''); setSaveMsg(`Saved “${label}”.`);
    } catch (e) { setErr(e.message); }
  };
  const loadScenario = async (id) => {
    setSavedId(id); if (!id) return;
    setErr(''); setSaveMsg('');
    try {
      const doc = await api.getCalculation(id);
      const merged = { ...blankEpcb(), ...doc.input };
      setF(merged);
      setRes(await api.calculateFull(merged));
    } catch (e) { setErr(e.message); }
  };
  const deleteScenario = async () => {
    if (!savedId) return;
    try { await api.deleteCalculation(savedId); setSaved((s) => s.filter((x) => x._id !== savedId)); setSavedId(''); }
    catch (e) { setErr(e.message); }
  };

  return (
    <div className="grid two-col-wide">
      <div className="grid">
        {saved.length > 0 && (
          <div className="card"><div className="card-pad row" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="muted" style={{ fontSize: 13 }}>Saved scenarios:</span>
            <select value={savedId} onChange={(e) => loadScenario(e.target.value)} style={{ flex: 1, minWidth: 200 }}>
              <option value="">Load a saved scenario…</option>
              {saved.map((s) => <option key={s._id} value={s._id}>{s.label || '(untitled)'} — RM {rm((s.result && s.result.estimatedPcbCurrentMonth) || 0)}</option>)}
            </select>
            <button className="btn ghost" onClick={deleteScenario} disabled={!savedId}>Delete</button>
          </div></div>
        )}
        <Section title="Employee particulars" sub="Category, marital status & disability" open={open.who} onToggle={() => toggle('who')}>
          <div className="form-grid">
            <label className="field"><span>Name</span><input value={f.name} onChange={set('name')} /></label>
            <label className="field"><span>Identification No.</span><input value={f.identificationNo} onChange={set('identificationNo')} /></label>
            <label className="field"><span>Month</span><select value={f.monthNo} onChange={numf('monthNo')}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m} ({i + 1})</option>)}</select></label>
            <label className="field"><span>Year of assessment</span><input value={year || settings?.yearOfAssessment || ''} disabled /></label>
            <label className="field"><span>Employee category</span><select value={f.employeeCategory} onChange={set('employeeCategory')}>{EMPLOYEE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
            <label className="field"><span>Marital status</span><select value={f.maritalStatus} onChange={set('maritalStatus')} disabled={flat}>{MARITAL_OPTIONS.map((m) => <option key={m} value={m}>{m}</option>)}</select></label>
            <label className="field"><span>Disabled individual?</span><select value={f.disabledIndividual ? 'Yes' : 'No'} onChange={boolf('disabledIndividual')} disabled={flat}><option>No</option><option>Yes</option></select></label>
            <label className="field"><span>Disabled spouse?</span><select value={f.disabledSpouse ? 'Yes' : 'No'} onChange={boolf('disabledSpouse')} disabled={flat}><option>No</option><option>Yes</option></select></label>
          </div>
        </Section>

        <Section title="Number of children" sub={`Child relief: RM ${rm(liveChild)}`} open={open.kids} onToggle={() => toggle('kids')}>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Category</th><th className="num">100%</th><th className="num">50%</th><th className="num">Relief / child</th></tr></thead>
              <tbody>
                {CHILD_CATEGORIES.map((c) => (
                  <tr key={c.id}>
                    <td>{c.label}</td>
                    <td className="num cell-in"><input type="number" min="0" value={(f.childrenDetail[c.id] || {}).r100 ?? ''} onChange={setChild(c.id, 'r100')} /></td>
                    <td className="num cell-in"><input type="number" min="0" value={(f.childrenDetail[c.id] || {}).r50 ?? ''} onChange={setChild(c.id, 'r50')} /></td>
                    <td className="num muted">{rm(c.relief)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section title="Accumulated (previous months, incl. previous employer)" sub="Y / K / MTD / Zakat paid year-to-date" open={open.accum} onToggle={() => toggle('accum')}>
          <div className="form-grid">
            <label className="field"><span>Accumulated remuneration (incl. BIK/VOLA)</span><input type="number" value={f.accumulatedRemuneration} onChange={numf('accumulatedRemuneration')} /></label>
            <label className="field"><span>Accumulated EPF [≤ RM4,000/yr]</span><input type="number" value={f.accumulatedEpf} onChange={numf('accumulatedEpf')} /></label>
            <label className="field"><span>Accumulated MTD paid</span><input type="number" value={f.accumulatedMtdPaid} onChange={numf('accumulatedMtdPaid')} /></label>
            <label className="field"><span>Accumulated zakat / fitrah paid</span><input type="number" value={f.accumulatedZakat} onChange={numf('accumulatedZakat')} /></label>
            <label className="field"><span>Other accumulated deductions (TP3)</span><input type="number" value={f.accumulatedDeductions} onChange={numf('accumulatedDeductions')} /></label>
          </div>
        </Section>

        <Section title="Current month's remuneration" sub="Y1, EPF, BIK & VOLA" open={open.cur} onToggle={() => toggle('cur')}>
          <div className="form-grid">
            <label className="field"><span>Current month's remuneration</span><input type="number" value={f.currentRemuneration} onChange={numf('currentRemuneration')} /></label>
            <label className="field"><span>EPF rate (used if EPF blank)</span><input type="number" step="0.01" value={f.epfRate} onChange={numf('epfRate')} /></label>
            <label className="field"><span>EPF this month [≤ RM4,000/yr]</span><input type="number" placeholder="auto from rate" value={f.currentEpf} onChange={numf('currentEpf')} /></label>
            <label className="field"><span>Benefit-In-Kind (BIK)</span><input type="number" value={f.currentBik} onChange={numf('currentBik')} /></label>
            <label className="field"><span>Value of Living Accommodation (VOLA)</span><input type="number" value={f.currentVola} onChange={numf('currentVola')} /></label>
          </div>
        </Section>

        <Section title="Additional remuneration (current month)" sub={`Total: RM ${rm(totalAdditional)}`} open={open.add} onToggle={() => toggle('add')}>
          <div className="form-grid">
            {ADDITIONAL_ITEMS.map((it) => (
              <label className="field" key={it.id}><span>{it.label}</span><input type="number" value={f[it.id] ?? ''} onChange={numf(it.id)} /></label>
            ))}
            <label className="field"><span>EPF on additional [≤ RM4,000/yr]</span><input type="number" value={f.addEpf} onChange={numf('addEpf')} /></label>
          </div>
        </Section>

        <Section title="Current month's deduction (TP1)" sub={`Total deductions: RM ${rm(liveTp1)}`} open={open.ded} onToggle={() => toggle('ded')}>
          {TP1_GROUPS.map((g) => (
            <div key={g.id} className="ded-group">
              <div className="ded-h"><span>{g.label}</span><span className="muted">cap RM {rm(g.cap)}</span></div>
              {g.single ? (
                <label className="field"><span className="sr">{g.label}</span><input type="number" value={f.deductions[g.id] ?? ''} onChange={setDed(g.id)} /></label>
              ) : (
                <div className="form-grid">
                  {g.items.map((it) => (
                    <label className="field" key={it.id}><span>{it.label}{it.cap ? ` [≤ ${rm(it.cap)}]` : ''}</span><input type="number" value={f.deductions[it.id] ?? ''} onChange={setDed(it.id)} /></label>
                  ))}
                </div>
              )}
            </div>
          ))}
        </Section>

        <Section title="Rebate (current month)" sub="Zakat & departure levy" open={open.reb} onToggle={() => toggle('reb')}>
          <div className="form-grid">
            <label className="field"><span>Zakat or fitrah</span><input type="number" value={f.zakatCurrentMonth} onChange={numf('zakatCurrentMonth')} /></label>
            <label className="field"><span>Departure levy (umrah / religious travel)</span><input type="number" value={f.departureLevy} onChange={numf('departureLevy')} /></label>
          </div>
        </Section>

        {err && <p className="error">{err}</p>}
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn ghost" onClick={reset} disabled={busy}>Reset</button>
          <input
            placeholder="Label (optional)"
            value={saveLabel}
            onChange={(e) => setSaveLabel(e.target.value)}
            style={{ maxWidth: 200, padding: '9px 11px', border: '1px solid var(--line)', borderRadius: 9, fontSize: 13 }}
          />
          <button className="btn" onClick={saveScenario} disabled={busy}>Save scenario</button>
          <div className="spacer" />
          <button className="btn primary" onClick={calc} disabled={busy}>{busy ? 'Calculating…' : 'Calculate PCB'}</button>
        </div>
        {saveMsg && <p style={{ color: 'var(--teal)', fontSize: 13, margin: '6px 0 0' }}>{saveMsg}</p>}
      </div>

      <div className="card result-sticky">
        <div className="card-h">
          <h2>Estimated result</h2>
          {res && (
            <button className="btn ghost sm" onClick={() => downloadPcbResultPdf(f, res, { year })} title="Download this estimate as a PDF">
              ⬇ Download PDF
            </button>
          )}
        </div>
        <div className="card-pad">
          {!res ? <div className="muted">Fill in the scenario and calculate to see the full MTD breakdown.</div> : (
            <div className="result">
              <div className="result-head">
                <div><div className="muted" style={{ fontSize: 12 }}>Net PCB — {MONTHS[res.monthNo - 1]} · {res.employeeCategory}</div><div className="big-num">RM {rm(res.estimatedPcbCurrentMonth)}</div></div>
                <span className={`badge ${res.estimatedPcbCurrentMonth > 0 ? 'req' : 'no'}`}>{res.status}</span>
              </div>
              {res.employeeCategory !== 'Resident' && <p className="muted" style={{ margin: '0 0 6px' }}>Flat-rate category — reliefs &amp; deductions are not applied; MTD is a flat rate on remuneration.</p>}
              <div className="result-block">
                <Row label="Current gross (incl. BIK/VOLA)" value={`RM ${rm(res.currentGross)}`} />
                <Row label="Annual chargeable basis" value={`RM ${rm(res.annualNormalGross)}`} />
                <Row label="Employee EPF (month)" value={`RM ${rm(res.employeeEpf)}`} accent="var(--epf)" />
              </div>
              <div className="result-label">Reliefs &amp; deductions (annual)</div>
              <div className="result-block">
                <Row label="Self" value={`RM ${rm(res.selfRelief)}`} />
                <Row label="Spouse" value={`RM ${rm(res.spouseRelief)}`} />
                <Row label="Child" value={`RM ${rm(res.childRelief)}`} />
                <Row label="Disabled individual" value={`RM ${rm(res.disabledIndividualRelief)}`} />
                <Row label="Disabled spouse" value={`RM ${rm(res.disabledSpouseRelief)}`} />
                <Row label="EPF (relief used)" value={`RM ${rm(res.epfReliefUsed)}`} />
                <Row label="TP1 deductions" value={`RM ${rm(res.tp1Deductions)}`} />
                <Row label="Accumulated deductions" value={`RM ${rm(res.accumulatedDeductions)}`} />
                <Row label="Total deductions" value={`RM ${rm(res.totalDeductions)}`} strong />
              </div>
              <div className="result-block">
                <Row label="Chargeable income" value={`RM ${rm(res.estimatedAnnualTaxableIncome)}`} strong />
                <Row label="Tax band" value={res.taxBand} />
                <Row label="Annual tax before rebate" value={`RM ${rm(res.annualTaxBeforeRebate)}`} />
                <Row label="Rebate" value={`RM ${rm(res.taxRebate)}`} />
                <Row label="Annual tax after rebate" value={`RM ${rm(res.annualTaxAfterRebate)}`} strong />
                <Row label="Remaining months (n+1)" value={res.remainingMonths} />
              </div>
              {(res.totalAdditional > 0) && (
                <div className="result-block">
                  <Row label="Additional remuneration" value={`RM ${rm(res.totalAdditional)}`} />
                  <Row label="Net additional" value={`RM ${rm(res.netAdditional)}`} />
                  <Row label="MTD on additional" value={`RM ${rm(res.additionalMtd)}`} accent="var(--pcb)" />
                </div>
              )}
              <div className="result-block">
                <Row label="Normal MTD (month)" value={`RM ${rm(res.normalMtd)}`} />
                <Row label="MTD on additional" value={`RM ${rm(res.additionalMtd)}`} />
                <Row label="Zakat rebate" value={`RM ${rm(res.zakatCurrentMonth)}`} />
                <Row label="Departure levy rebate" value={`RM ${rm(res.departureLevy)}`} />
                <Row label="Net PCB payable (month)" value={`RM ${rm(res.estimatedPcbCurrentMonth)}`} strong accent="var(--pcb)" />
                <Row label="Net salary (month)" value={`RM ${rm(res.netSalary)}`} strong accent="var(--teal)" />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
