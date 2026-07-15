import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { rm, pct } from '../format.js';

const BLANK = {
  employeeId: '', name: '', icPassport: '', taxNo: '',
  residentStatus: 'Resident', maritalStatus: 'Single', spouseWorking: false,
  children: 0, disabledIndividual: false, disabledSpouse: false,
  epfRate: 0.11, fixedAllowance: 0, otherMonthlyDeduction: 0, basicSalary: 0,
  active: true, remarks: '',
};

function EmployeeForm({ initial, onClose, onSaved }) {
  const [f, setF] = useState({ ...BLANK, ...initial });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setF((p) => ({ ...p, [k]: v }));
  };
  const num = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value === '' ? '' : Number(e.target.value) }));

  const save = async () => {
    setErr(''); setSaving(true);
    try {
      const payload = { ...f, children: Number(f.children) || 0, epfRate: Number(f.epfRate) || 0,
        fixedAllowance: Number(f.fixedAllowance) || 0, otherMonthlyDeduction: Number(f.otherMonthlyDeduction) || 0,
        basicSalary: Number(f.basicSalary) || 0 };
      if (initial?._id) await api.updateEmployee(initial._id, payload);
      else await api.createEmployee(payload);
      onSaved();
    } catch (e) { setErr(e.message); } finally { setSaving(false); }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-h">
          <h3>{initial?._id ? 'Edit employee' : 'New employee'}</h3>
          <button className="btn ghost" onClick={onClose}>✕</button>
        </div>
        <div className="card-pad">
          <div className="form-grid">
            <label className="field"><span>Employee ID</span>
              <input value={f.employeeId} onChange={set('employeeId')} disabled={!!initial?._id} /></label>
            <label className="field"><span>Name</span>
              <input value={f.name} onChange={set('name')} /></label>
            <label className="field"><span>IC / Passport</span>
              <input value={f.icPassport} onChange={set('icPassport')} /></label>
            <label className="field"><span>Tax No.</span>
              <input value={f.taxNo} onChange={set('taxNo')} /></label>
            <label className="field"><span>Resident status</span>
              <select value={f.residentStatus} onChange={set('residentStatus')}>
                <option>Resident</option><option>Non-Resident</option></select></label>
            <label className="field"><span>Marital status</span>
              <select value={f.maritalStatus} onChange={set('maritalStatus')}>
                <option>Single</option><option>Married</option></select></label>
            <label className="field"><span>Spouse working?</span>
              <select value={f.spouseWorking ? 'Yes' : 'No'} onChange={(e) => setF((p) => ({ ...p, spouseWorking: e.target.value === 'Yes' }))}>
                <option>No</option><option>Yes</option></select></label>
            <label className="field"><span>Children</span>
              <input type="number" min="0" value={f.children} onChange={num('children')} /></label>
            <label className="field"><span>Disabled individual?</span>
              <select value={f.disabledIndividual ? 'Yes' : 'No'} onChange={(e) => setF((p) => ({ ...p, disabledIndividual: e.target.value === 'Yes' }))}>
                <option>No</option><option>Yes</option></select></label>
            <label className="field"><span>Disabled spouse?</span>
              <select value={f.disabledSpouse ? 'Yes' : 'No'} onChange={(e) => setF((p) => ({ ...p, disabledSpouse: e.target.value === 'Yes' }))}>
                <option>No</option><option>Yes</option></select></label>
            <label className="field"><span>EPF rate (e.g. 0.11)</span>
              <input type="number" step="0.01" value={f.epfRate} onChange={num('epfRate')} /></label>
            <label className="field"><span>Basic salary (RM/month)</span>
              <input type="number" value={f.basicSalary} onChange={num('basicSalary')} /></label>
            <label className="field"><span>Fixed allowance (RM)</span>
              <input type="number" value={f.fixedAllowance} onChange={num('fixedAllowance')} /></label>
            <label className="field"><span>Other monthly deduction (RM)</span>
              <input type="number" value={f.otherMonthlyDeduction} onChange={num('otherMonthlyDeduction')} /></label>
          </div>
          <label className="field"><span>Remarks</span>
            <input value={f.remarks} onChange={set('remarks')} /></label>
          <label className="row" style={{ marginBottom: 16 }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={f.active} onChange={set('active')} />
            <span style={{ fontSize: 13 }}>Active</span>
          </label>
          {err && <p className="error">{err}</p>}
          <div className="row">
            <div className="spacer" />
            <button className="btn" onClick={onClose}>Cancel</button>
            <button className="btn primary" onClick={save} disabled={saving || !f.employeeId || !f.name}>
              {saving ? 'Saving…' : 'Save employee'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Employees() {
  const [list, setList] = useState([]);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [err, setErr] = useState('');

  const load = () => api.listEmployees().then(setList).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  const remove = async (emp) => {
    if (!confirm(`Delete ${emp.name} (${emp.employeeId})?`)) return;
    await api.deleteEmployee(emp._id);
    load();
  };

  return (
    <div className="grid">
      <div className="card">
        <div className="card-h">
          <h2>Employee master ({list.length})</h2>
          <button className="btn gold sm" onClick={() => { setEditing(null); setShowForm(true); }}>+ Add employee</button>
        </div>
        {err && <div className="card-pad error">{err}</div>}
        {list.length === 0 ? (
          <div className="empty">No employees yet. Add one to get started.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th><th>Name</th><th>Status</th><th>Marital</th>
                  <th className="num">Children</th><th className="num">EPF</th>
                  <th className="num">Basic (RM)</th><th className="num">Allow. (RM)</th>
                  <th>Active</th><th></th>
                </tr>
              </thead>
              <tbody>
                {list.map((e) => (
                  <tr key={e._id}>
                    <td><strong>{e.employeeId}</strong></td>
                    <td>{e.name}</td>
                    <td><span className={`badge ${e.residentStatus === 'Resident' ? 'res' : 'nonres'}`}>{e.residentStatus}</span></td>
                    <td>{e.maritalStatus}</td>
                    <td className="num">{e.children}</td>
                    <td className="num">{pct(e.epfRate)}</td>
                    <td className="num">{rm(e.basicSalary)}</td>
                    <td className="num">{rm(e.fixedAllowance)}</td>
                    <td>{e.active ? '✓' : '—'}</td>
                    <td className="num">
                      <button className="btn sm" onClick={() => { setEditing(e); setShowForm(true); }}>Edit</button>{' '}
                      <button className="btn ghost sm" onClick={() => remove(e)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <EmployeeForm
          initial={editing}
          onClose={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); load(); }}
        />
      )}
    </div>
  );
}
