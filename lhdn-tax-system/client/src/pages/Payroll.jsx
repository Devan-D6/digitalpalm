import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { rm } from '../format.js';

export default function Payroll({ year }) {
  const [rows, setRows] = useState([]);
  const [emp, setEmp] = useState('all');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const load = () =>
    api.listPayroll(`?year=${year}`).then(setRows).catch((e) => setErr(e.message));

  useEffect(() => { setErr(''); load(); }, [year]);

  const employees = useMemo(() => {
    const seen = new Map();
    rows.forEach((r) => { if (!seen.has(r.employeeId)) seen.set(r.employeeId, r.employeeName); });
    return [...seen.entries()].map(([id, name]) => ({ id, name }));
  }, [rows]);

  const shown = emp === 'all' ? rows : rows.filter((r) => r.employeeId === emp);

  const generateAll = async () => {
    setErr(''); setMsg(''); setBusy(true);
    try {
      const res = await api.generateAll(year);
      setMsg(`Generated 12-month schedules for ${res.employeesProcessed} active employee(s).`);
      await load();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  const clearAll = async () => {
    if (!confirm(`Clear all payroll records for ${year}?`)) return;
    setBusy(true);
    try { await api.clearPayroll(`?year=${year}`); setMsg(''); await load(); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="grid">
      <div className="card">
        <div className="card-h">
          <h2>Monthly PCB schedule — {year}</h2>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn ghost sm" onClick={clearAll} disabled={busy || rows.length === 0}>Clear year</button>
            <button className="btn gold sm" onClick={generateAll} disabled={busy}>
              {busy ? 'Working…' : '↻ Generate all schedules'}
            </button>
          </div>
        </div>

        {msg && <div className="card-pad" style={{ color: 'var(--teal)', fontSize: 13, paddingBottom: 0 }}>{msg}</div>}
        {err && <div className="card-pad error">{err}</div>}

        {rows.length === 0 ? (
          <div className="empty">
            No payroll records for {year}. Click <strong>Generate all schedules</strong> to build the
            12-month MTD schedule for every active employee.
          </div>
        ) : (
          <>
            <div className="card-pad" style={{ paddingBottom: 0 }}>
              <label className="field" style={{ maxWidth: 280 }}>
                <span>Filter by employee</span>
                <select value={emp} onChange={(e) => setEmp(e.target.value)}>
                  <option value="all">All employees ({employees.length})</option>
                  {employees.map((x) => <option key={x.id} value={x.id}>{x.id} — {x.name}</option>)}
                </select>
              </label>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Employee</th><th>Month</th>
                    <th className="num">Gross (RM)</th><th className="num">EPF (RM)</th>
                    <th className="num">PCB (RM)</th><th className="num">Net (RM)</th>
                    <th>Band</th><th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r._id}>
                      <td>
                        <strong>{r.employeeId}</strong>
                        <span className="muted" style={{ display: 'block', fontSize: 12 }}>{r.employeeName}</span>
                      </td>
                      <td>{r.month}</td>
                      <td className="num">{rm(r.grossPay)}</td>
                      <td className="num">{rm(r.employeeEpf)}</td>
                      <td className="num pcb-num">{rm(r.estimatedPcbCurrentMonth)}</td>
                      <td className="num pos">{rm(r.netSalary)}</td>
                      <td><span className="band-chip">{r.taxBand}</span></td>
                      <td>
                        <span className={`badge ${r.estimatedPcbCurrentMonth > 0 ? 'req' : 'no'}`}>
                          {r.estimatedPcbCurrentMonth > 0 ? 'PCB Required' : 'No PCB'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
