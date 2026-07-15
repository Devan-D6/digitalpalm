import { useEffect, useState } from 'react';
import { api } from '../api.js';

const FIELDS = [
  ['yearOfAssessment', 'Year of assessment', 'int'],
  ['epfEmployeeRate', 'Default EPF employee rate', 'rate'],
  ['epfReliefCap', 'EPF relief cap (RM)', 'money'],
  ['selfRelief', 'Self relief (RM)', 'money'],
  ['spouseRelief', 'Spouse relief (RM)', 'money'],
  ['childReliefPerChild', 'Child relief per child (RM)', 'money'],
  ['disabledIndividualRelief', 'Disabled individual relief (RM)', 'money'],
  ['disabledSpouseRelief', 'Disabled spouse relief (RM)', 'money'],
  ['nonResidentRate', 'Non-resident flat rate', 'rate'],
  ['taxRebateThreshold', 'Tax rebate threshold (RM)', 'money'],
  ['taxRebateAmount', 'Tax rebate amount (RM)', 'money'],
];

const DEFAULTS = {
  yearOfAssessment: 2026, epfEmployeeRate: 0.11, epfReliefCap: 4000,
  selfRelief: 9000, spouseRelief: 4000, childReliefPerChild: 2000,
  disabledIndividualRelief: 6000, disabledSpouseRelief: 5000,
  nonResidentRate: 0.30, taxRebateThreshold: 35000, taxRebateAmount: 400,
};

export default function Settings({ settings, onSaved }) {
  const [f, setF] = useState(settings || DEFAULTS);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => { if (settings) setF((p) => ({ ...p, ...settings })); }, [settings]);

  const set = (k) => (e) => {
    setMsg('');
    setF((p) => ({ ...p, [k]: e.target.value === '' ? '' : Number(e.target.value) }));
  };

  const save = async () => {
    setErr(''); setMsg(''); setBusy(true);
    try {
      const payload = {};
      FIELDS.forEach(([k]) => { payload[k] = Number(f[k]) || 0; });
      await api.updateSettings(payload);
      setMsg('Settings saved. New calculations will use these values.');
      onSaved && onSaved();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  const reset = () => { setF({ ...DEFAULTS }); setMsg('Reset to defaults (not yet saved).'); };

  return (
    <div className="grid">
      <div className="card">
        <div className="card-h">
          <h2>Calculation settings</h2>
          <span className="sub">Reliefs, statutory rates and year of assessment</span>
        </div>
        <div className="card-pad">
          <div className="form-grid">
            {FIELDS.map(([k, label, kind]) => (
              <label className="field" key={k}>
                <span>{label}</span>
                <input
                  type="number"
                  step={kind === 'rate' ? '0.01' : kind === 'int' ? '1' : '1'}
                  value={f[k] ?? ''}
                  onChange={set(k)}
                />
              </label>
            ))}
          </div>
          {err && <p className="error">{err}</p>}
          {msg && <p style={{ color: 'var(--teal)', fontSize: 13 }}>{msg}</p>}
          <div className="row">
            <button className="btn ghost" onClick={reset} disabled={busy}>Reset to defaults</button>
            <div className="spacer" />
            <button className="btn primary" onClick={save} disabled={busy}>
              {busy ? 'Saving…' : 'Save settings'}
            </button>
          </div>
          <p className="muted" style={{ fontSize: 12, marginTop: 16 }}>
            Rates are decimals (e.g. <strong>0.11</strong> = 11%). Changing these does not recalculate
            already-generated payroll rows — regenerate schedules on the Payroll page to apply new values.
          </p>
        </div>
      </div>
    </div>
  );
}
