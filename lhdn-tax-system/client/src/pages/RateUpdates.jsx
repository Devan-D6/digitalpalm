import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { ratesFromConfig, DEFAULT_RATES } from '../lib/statutory.js';

// ---- helpers --------------------------------------------------------------
const num = (v) => (v === '' || v == null ? 0 : Number(v));
const toPct = (f) => Math.round((Number(f) || 0) * 1e6) / 1e4;   // fraction -> % (4dp)
const toFrac = (p) => Math.round((Number(p) || 0) * 1e4) / 1e6;  // % -> fraction (6dp)
const dstr = (d) => (d ? String(d).slice(0, 10) : '');

const TAX_FALLBACK = [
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

const SETTINGS_FIELDS = [
  ['yearOfAssessment', 'Year of assessment', 'int'],
  ['selfRelief', 'Self relief (RM)', 'money'],
  ['spouseRelief', 'Spouse relief (RM)', 'money'],
  ['childReliefPerChild', 'Child relief / child (RM)', 'money'],
  ['childTertiaryRelief', 'Child 18+ tertiary (RM)', 'money'],
  ['childDisabledRelief', 'Disabled child (RM)', 'money'],
  ['childDisabledStudyRelief', 'Disabled child studying (RM)', 'money'],
  ['disabledIndividualRelief', 'Disabled individual (RM)', 'money'],
  ['disabledSpouseRelief', 'Disabled spouse (RM)', 'money'],
  ['epfReliefCap', 'EPF + life cap (RM)', 'money'],
  ['epfEmployeeRate', 'Default EPF employee rate', 'rate'],
  ['nonResidentRate', 'Non-resident flat rate', 'rate'],
  ['taxRebateThreshold', 'Tax rebate threshold (RM)', 'money'],
  ['taxRebateAmount', 'Tax rebate amount (RM)', 'money'],
];

const EPF_CATS = [
  ['below60', 'Below 60 — Malaysian / PR'],
  ['age60_citizen', '60 & above — citizen'],
  ['age60_pr', '60 & above — PR'],
  ['foreign', 'Foreign worker'],
];

// version doc -> editable statutory object (rates shown as %)
function docToSr(d) {
  const r = ratesFromConfig(d || {});
  const cats = {};
  EPF_CATS.forEach(([k, label]) => {
    const c = r.epf.categories[k];
    cats[k] = { label, employee: toPct(c.employee), employerLow: toPct(c.employerLow), employerHigh: toPct(c.employerHigh) };
  });
  return {
    _id: d && d._id, active: !!(d && d.active),
    effectiveFrom: dstr(d && d.effectiveFrom) || '2024-10-01',
    source: (d && d.source) || '', notes: (d && d.notes) || '',
    wageCeiling: r.wageCeiling,
    epf: { bracketStep: r.epf.bracketStep, employerThreshold: r.epf.employerThreshold, categories: cats },
    socso: {
      cat1: { employmentInjury: toPct(r.socso.cat1.employmentInjury), invalidity: toPct(r.socso.cat1.invalidity) },
      cat2: { employmentInjury: toPct(r.socso.cat2.employmentInjury) },
    },
    eis: { employee: toPct(r.eis.employee), employer: toPct(r.eis.employer) },
    skbbk: {
      phase1: toPct(r.skbbk.phases[1]), phase2: toPct(r.skbbk.phases[2]), phase3: toPct(r.skbbk.phases[3]),
      activePhase: r.skbbk.activePhase, employeeBorne: r.skbbk.employeeBorne,
      provisional: !(d && d.skbbk && d.skbbk.provisional === false),
      effectiveFrom: dstr(d && d.skbbk && d.skbbk.effectiveFrom) || '2026-06-01',
    },
  };
}

// editable statutory object -> document shape for the API (rates back to fractions)
function srToDoc(sr) {
  const cats = {};
  EPF_CATS.forEach(([k, label]) => {
    const c = sr.epf.categories[k];
    cats[k] = { label, employee: toFrac(c.employee), employerLow: toFrac(c.employerLow), employerHigh: toFrac(c.employerHigh) };
  });
  return {
    effectiveFrom: sr.effectiveFrom || undefined,
    source: sr.source, notes: sr.notes,
    wageCeiling: num(sr.wageCeiling),
    epf: { bracketStep: num(sr.epf.bracketStep), employerThreshold: num(sr.epf.employerThreshold), categories: cats },
    socso: {
      cat1: { employmentInjury: toFrac(sr.socso.cat1.employmentInjury), invalidity: toFrac(sr.socso.cat1.invalidity) },
      cat2: { employmentInjury: toFrac(sr.socso.cat2.employmentInjury) },
    },
    eis: { employee: toFrac(sr.eis.employee), employer: toFrac(sr.eis.employer) },
    skbbk: {
      phases: { 1: toFrac(sr.skbbk.phase1), 2: toFrac(sr.skbbk.phase2), 3: toFrac(sr.skbbk.phase3) },
      activePhase: num(sr.skbbk.activePhase), employeeBorne: !!sr.skbbk.employeeBorne,
      provisional: !!sr.skbbk.provisional, effectiveFrom: sr.skbbk.effectiveFrom || undefined,
    },
  };
}

export default function RateUpdates() {
  const [bands, setBands] = useState(TAX_FALLBACK);
  const [settings, setSettings] = useState(null);
  const [versions, setVersions] = useState([]);
  const [sr, setSr] = useState(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const flash = (m) => { setMsg(m); setErr(''); };
  const fail = (e) => { setErr(e.message || String(e)); setMsg(''); };

  const loadVersions = async (preferId) => {
    const list = await api.listStatutoryRates().catch(() => []);
    setVersions(list);
    const pick = (preferId && list.find((v) => v._id === preferId)) || list.find((v) => v.active) || list[0];
    setSr(docToSr(pick || {}));
  };

  useEffect(() => {
    api.getTaxBands().then((b) => { if (Array.isArray(b) && b.length) setBands(b); }).catch(() => {});
    api.getSettings().then(setSettings).catch(() => {});
    loadVersions().catch(() => {});
  }, []);

  // ---- tax bands ----------------------------------------------------------
  const setBand = (i, k, v) => setBands((bs) => bs.map((b, j) => (j === i ? { ...b, [k]: k === 'code' ? v : (v === '' ? '' : Number(v)) } : b)));
  const addBand = () => setBands((bs) => [...bs, { code: '', lower: 0, upper: 0, base: 0, rate: 0 }]);
  const delBand = (i) => setBands((bs) => bs.filter((_, j) => j !== i));
  const saveBands = async () => {
    setBusy('bands'); setErr(''); setMsg('');
    try {
      const payload = bands.map((b) => ({ code: b.code, lower: num(b.lower), upper: num(b.upper), base: num(b.base), rate: Number(b.rate) || 0 }));
      const saved = await api.updateTaxBands(payload);
      if (Array.isArray(saved) && saved.length) setBands(saved);
      flash('Tax bands saved — new calculations use them.');
    } catch (e) { fail(e); } finally { setBusy(''); }
  };

  // ---- reliefs ------------------------------------------------------------
  const setSetting = (k) => (e) => setSettings((s) => ({ ...(s || {}), [k]: e.target.value === '' ? '' : Number(e.target.value) }));
  const saveSettings = async () => {
    setBusy('settings'); setErr(''); setMsg('');
    try {
      const payload = {};
      SETTINGS_FIELDS.forEach(([k]) => { payload[k] = Number((settings || {})[k]) || 0; });
      const saved = await api.updateSettings(payload);
      setSettings(saved); flash('Reliefs & rebate saved.');
    } catch (e) { fail(e); } finally { setBusy(''); }
  };

  // ---- statutory ----------------------------------------------------------
  const patch = (fn) => setSr((s) => { const c = JSON.parse(JSON.stringify(s)); fn(c); return c; });
  const saveStat = async () => {
    if (!sr || !sr._id) return;
    setBusy('stat'); setErr(''); setMsg('');
    try { await api.updateStatutoryRate(sr._id, srToDoc(sr)); await loadVersions(sr._id); flash('Statutory rates saved to this version.'); }
    catch (e) { fail(e); } finally { setBusy(''); }
  };
  const saveStatNew = async () => {
    if (!sr) return;
    setBusy('statnew'); setErr(''); setMsg('');
    try { const doc = await api.createStatutoryRate({ ...srToDoc(sr), makeActive: true }); await loadVersions(doc._id); flash(`New version effective ${dstr(doc.effectiveFrom)} created and activated.`); }
    catch (e) { fail(e); } finally { setBusy(''); }
  };
  const activate = async () => {
    if (!sr || !sr._id) return;
    setBusy('activate'); setErr(''); setMsg('');
    try { await api.activateStatutoryRate(sr._id); await loadVersions(sr._id); flash('This version is now active.'); }
    catch (e) { fail(e); } finally { setBusy(''); }
  };
  const removeVersion = async () => {
    if (!sr || !sr._id) return;
    setBusy('del'); setErr(''); setMsg('');
    try { await api.deleteStatutoryRate(sr._id); await loadVersions(); flash('Version deleted.'); }
    catch (e) { fail(e); } finally { setBusy(''); }
  };

  const I = (val, on, step = 'any', w = 92) => <input type="number" step={step} value={val} onChange={on} style={{ width: w }} />;

  return (
    <div className="grid">
      <div className="note">
        Update the figures the calculations use when the government revises a rate. Tax bands and reliefs apply immediately;
        statutory rates (EPF / SOCSO / EIS / SKBBK) are kept as effective-dated versions, and the calculator uses the active one.
        Defaults match the gazetted figures currently in force.
      </div>
      {(msg || err) && (
        <div className="card"><div className="card-pad" style={{ paddingTop: 12, paddingBottom: 12 }}>
          {msg && <span style={{ color: 'var(--teal)', fontSize: 13 }}>{msg}</span>}
          {err && <span className="error">{err}</span>}
        </div></div>
      )}

      {/* ---------------- TAX BANDS ---------------- */}
      <div className="card">
        <div className="card-h">
          <h2>Tax bands (resident)</h2>
          <span className="sub">tax = base + (chargeable income − lower) × rate</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Band</th><th className="num">Lower (RM)</th><th className="num">Upper (RM)</th><th className="num">Base tax (RM)</th><th className="num">Rate %</th><th></th></tr>
            </thead>
            <tbody>
              {bands.map((b, i) => (
                <tr key={i}>
                  <td><input value={b.code} onChange={(e) => setBand(i, 'code', e.target.value)} style={{ width: 46, textAlign: 'center' }} /></td>
                  <td className="num">{I(b.lower, (e) => setBand(i, 'lower', e.target.value), 'any', 110)}</td>
                  <td className="num">{I(b.upper, (e) => setBand(i, 'upper', e.target.value), 'any', 110)}</td>
                  <td className="num">{I(b.base, (e) => setBand(i, 'base', e.target.value), 'any', 100)}</td>
                  <td className="num"><input type="number" step="0.001" value={toPct(b.rate)} onChange={(e) => setBand(i, 'rate', toFrac(e.target.value))} style={{ width: 78 }} /></td>
                  <td className="num"><button className="btn ghost" onClick={() => delBand(i)} title="Remove" style={{ padding: '2px 9px' }}>✕</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card-pad" style={{ display: 'flex', gap: 10 }}>
          <button className="btn ghost" onClick={addBand}>+ Add band</button>
          <div className="spacer" />
          <button className="btn primary" onClick={saveBands} disabled={busy === 'bands'}>{busy === 'bands' ? 'Saving…' : 'Save tax bands'}</button>
        </div>
      </div>

      {/* ---------------- RELIEFS & REBATE ---------------- */}
      <div className="card">
        <div className="card-h"><h2>Reliefs, rebate & defaults</h2><span className="sub">Annual reliefs and the 8% rebate parameters</span></div>
        <div className="card-pad">
          <div className="form-grid">
            {SETTINGS_FIELDS.map(([k, label, kind]) => (
              <label className="field" key={k}>
                <span>{label}</span>
                <input type="number" step={kind === 'rate' ? '0.0001' : (kind === 'int' ? '1' : 'any')}
                  value={(settings || {})[k] ?? ''} onChange={setSetting(k)} />
              </label>
            ))}
          </div>
          <div style={{ display: 'flex' }}>
            <div className="spacer" />
            <button className="btn primary" onClick={saveSettings} disabled={busy === 'settings'}>{busy === 'settings' ? 'Saving…' : 'Save reliefs & rebate'}</button>
          </div>
        </div>
      </div>

      {/* ---------------- STATUTORY RATES ---------------- */}
      {sr && (
        <div className="card">
          <div className="card-h">
            <h2>Statutory rates — EPF / SOCSO / EIS / SKBBK</h2>
            <span className="sub">Effective-dated; the active version drives all contribution figures</span>
          </div>
          <div className="card-pad" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <label className="field" style={{ minWidth: 230, marginBottom: 0 }}>
              <span>Version</span>
              <select value={sr._id || ''} onChange={(e) => setSr(docToSr(versions.find((v) => v._id === e.target.value) || {}))}>
                {versions.map((v) => <option key={v._id} value={v._id}>{dstr(v.effectiveFrom)}{v.active ? '  • active' : ''}</option>)}
                {!versions.length && <option value="">(defaults)</option>}
              </select>
            </label>
            <label className="field" style={{ minWidth: 150, marginBottom: 0 }}><span>Effective from</span>
              <input type="date" value={sr.effectiveFrom} onChange={(e) => patch((c) => { c.effectiveFrom = e.target.value; })} /></label>
            <label className="field" style={{ minWidth: 110, marginBottom: 0 }}><span>Wage ceiling (RM)</span>
              {I(sr.wageCeiling, (e) => patch((c) => { c.wageCeiling = e.target.value; }), 'any', 110)}</label>
            <div className="spacer" />
            {sr.active ? <span className="badge no" style={{ alignSelf: 'center' }}>active</span> : <span className="badge req" style={{ alignSelf: 'center' }}>inactive</span>}
          </div>

          {/* EPF */}
          <div className="card-pad" style={{ paddingTop: 0 }}>
            <div className="result-label">EPF (KWSP) — Third Schedule</div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Category</th><th className="num">Employee %</th><th className="num">Employer ≤ threshold %</th><th className="num">Employer &gt; threshold %</th></tr></thead>
                <tbody>
                  {EPF_CATS.map(([k, label]) => (
                    <tr key={k}>
                      <td>{label}</td>
                      <td className="num">{I(sr.epf.categories[k].employee, (e) => patch((c) => { c.epf.categories[k].employee = e.target.value; }), '0.001', 80)}</td>
                      <td className="num">{I(sr.epf.categories[k].employerLow, (e) => patch((c) => { c.epf.categories[k].employerLow = e.target.value; }), '0.001', 80)}</td>
                      <td className="num">{I(sr.epf.categories[k].employerHigh, (e) => patch((c) => { c.epf.categories[k].employerHigh = e.target.value; }), '0.001', 80)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 10 }}>
              <label className="field" style={{ minWidth: 130, marginBottom: 0 }}><span>Bracket step (RM)</span>{I(sr.epf.bracketStep, (e) => patch((c) => { c.epf.bracketStep = e.target.value; }), '1', 90)}</label>
              <label className="field" style={{ minWidth: 170, marginBottom: 0 }}><span>Employer rate threshold (RM)</span>{I(sr.epf.employerThreshold, (e) => patch((c) => { c.epf.employerThreshold = e.target.value; }), '1', 110)}</label>
            </div>
          </div>

          {/* SOCSO + EIS */}
          <div className="card-pad" style={{ paddingTop: 0 }}>
            <div className="two-col" style={{ gap: 24 }}>
              <div>
                <div className="result-label">SOCSO (PERKESO) %</div>
                <div className="form-grid">
                  <label className="field"><span>Cat 1 — Employment Injury (employer)</span>{I(sr.socso.cat1.employmentInjury, (e) => patch((c) => { c.socso.cat1.employmentInjury = e.target.value; }), '0.0001')}</label>
                  <label className="field"><span>Cat 1 — Invalidity (each side)</span>{I(sr.socso.cat1.invalidity, (e) => patch((c) => { c.socso.cat1.invalidity = e.target.value; }), '0.0001')}</label>
                  <label className="field"><span>Cat 2 — Employment Injury (employer)</span>{I(sr.socso.cat2.employmentInjury, (e) => patch((c) => { c.socso.cat2.employmentInjury = e.target.value; }), '0.0001')}</label>
                </div>
              </div>
              <div>
                <div className="result-label">EIS / SIP %</div>
                <div className="form-grid">
                  <label className="field"><span>Employee</span>{I(sr.eis.employee, (e) => patch((c) => { c.eis.employee = e.target.value; }), '0.0001')}</label>
                  <label className="field"><span>Employer</span>{I(sr.eis.employer, (e) => patch((c) => { c.eis.employer = e.target.value; }), '0.0001')}</label>
                </div>
              </div>
            </div>
          </div>

          {/* SKBBK */}
          <div className="card-pad" style={{ paddingTop: 0 }}>
            <div className="result-label">SKBBK — Lindung 24 Jam {sr.skbbk.provisional && <span className="badge req" style={{ marginLeft: 8 }}>provisional</span>}</div>
            <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>SKBBK is deducted only from the <strong>Effective from</strong> month onward (June 2026 by default), so it does not appear on earlier months' payslips or in those months' totals.</div>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <label className="field" style={{ minWidth: 90, marginBottom: 0 }}><span>Phase 1 %</span>{I(sr.skbbk.phase1, (e) => patch((c) => { c.skbbk.phase1 = e.target.value; }), '0.0001', 80)}</label>
              <label className="field" style={{ minWidth: 90, marginBottom: 0 }}><span>Phase 2 %</span>{I(sr.skbbk.phase2, (e) => patch((c) => { c.skbbk.phase2 = e.target.value; }), '0.0001', 80)}</label>
              <label className="field" style={{ minWidth: 90, marginBottom: 0 }}><span>Phase 3 %</span>{I(sr.skbbk.phase3, (e) => patch((c) => { c.skbbk.phase3 = e.target.value; }), '0.0001', 80)}</label>
              <label className="field" style={{ minWidth: 110, marginBottom: 0 }}><span>Active phase</span>
                <select value={sr.skbbk.activePhase} onChange={(e) => patch((c) => { c.skbbk.activePhase = Number(e.target.value); })}>
                  <option value={1}>Phase 1</option><option value={2}>Phase 2</option><option value={3}>Phase 3</option>
                </select></label>
              <label className="field" style={{ minWidth: 140, marginBottom: 0 }}><span>Effective from</span>
                <input type="date" value={sr.skbbk.effectiveFrom} onChange={(e) => patch((c) => { c.skbbk.effectiveFrom = e.target.value; })} /></label>
              <label className="field" style={{ minWidth: 120, marginBottom: 0 }}><span>Employee-borne</span>
                <select value={sr.skbbk.employeeBorne ? 'Yes' : 'No'} onChange={(e) => patch((c) => { c.skbbk.employeeBorne = e.target.value === 'Yes'; })}>
                  <option>Yes</option><option>No</option>
                </select></label>
              <label className="field" style={{ minWidth: 120, marginBottom: 0 }}><span>Provisional</span>
                <select value={sr.skbbk.provisional ? 'Yes' : 'No'} onChange={(e) => patch((c) => { c.skbbk.provisional = e.target.value === 'Yes'; })}>
                  <option>Yes</option><option>No</option>
                </select></label>
            </div>
          </div>

          <div className="card-pad" style={{ paddingTop: 0 }}>
            <div className="two-col" style={{ gap: 16 }}>
              <label className="field"><span>Source</span><input value={sr.source} onChange={(e) => patch((c) => { c.source = e.target.value; })} /></label>
              <label className="field"><span>Notes</span><input value={sr.notes} onChange={(e) => patch((c) => { c.notes = e.target.value; })} /></label>
            </div>
          </div>

          <div className="card-pad" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {!sr.active && <button className="btn ghost" onClick={activate} disabled={!sr._id || busy === 'activate'}>Activate this version</button>}
            <button className="btn ghost" onClick={removeVersion} disabled={!sr._id || versions.length < 2 || busy === 'del'}>Delete version</button>
            <div className="spacer" />
            <button className="btn ghost" onClick={saveStatNew} disabled={busy === 'statnew'}>{busy === 'statnew' ? 'Saving…' : 'Save as new version'}</button>
            <button className="btn primary" onClick={saveStat} disabled={!sr._id || busy === 'stat'}>{busy === 'stat' ? 'Saving…' : 'Save changes'}</button>
          </div>
        </div>
      )}

      <p className="muted" style={{ fontSize: 11 }}>
        Rates are entered as percentages (e.g. EPF employee 11, SOCSO invalidity 0.5, SKBBK 0.75). The banding and rounding
        method (band-midpoint, 5-sen / ringgit rounding, EPF Third Schedule) is fixed in code — only the rates and ceilings are
        editable here. Verify any change against the gazette / HASiL, KWSP and PERKESO before relying on it. SKBBK remains provisional.
      </p>
    </div>
  );
}
