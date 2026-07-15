import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api } from '../api.js';
import { rm, rm0 } from '../format.js';

const Stat = ({ label, value, unit, foot, color }) => (
  <div className="card stat">
    <span className="accent" style={{ background: color }} />
    <div className="label">{label}</div>
    <div className="value tnum">{unit && <span className="unit">{unit}</span>}{value}</div>
    {foot && <div className="foot">{foot}</div>}
  </div>
);

export default function Dashboard({ year }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    setErr('');
    api.getDashboard(year).then(setData).catch((e) => setErr(e.message));
  }, [year]);

  if (err) return <div className="card card-pad error">Could not load dashboard: {err}</div>;
  if (!data) return <div className="card card-pad muted">Loading…</div>;

  const hasData = data.recordCount > 0;

  return (
    <div className="grid">
      <div className="grid stat-grid">
        <Stat label="Active Employees" value={rm0(data.activeEmployees)} foot={`${data.totalEmployees} total on file`} color="var(--ink)" />
        <Stat label="Total Gross Pay" unit="RM" value={rm(data.totalGrossPay)} foot="Annual, all months" color="var(--gold)" />
        <Stat label="Total Employee EPF" unit="RM" value={rm(data.totalEmployeeEpf)} foot="Actual annual deduction" color="var(--epf)" />
        <Stat label="Total Estimated PCB" unit="RM" value={rm(data.totalPcb)} foot="Annual MTD" color="var(--pcb)" />
        <Stat label="Total Net Salary" unit="RM" value={rm(data.totalNetSalary)} foot="After EPF, PCB & deductions" color="var(--teal)" />
        <Stat label="Rows Requiring PCB" value={rm0(data.rowsRequiringPcb)} foot={`of ${data.recordCount} monthly rows`} color="var(--ink-2)" />
      </div>

      {!hasData ? (
        <div className="card empty">
          No payroll records yet for {year}. Go to <strong>Payroll &amp; PCB</strong> and generate the schedule.
        </div>
      ) : (
        <>
          <div className="card">
            <div className="card-h">
              <h2>Monthly breakdown</h2>
              <span className="sub">Net + EPF + PCB stacked against gross pay</span>
            </div>
            <div className="card-pad">
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={data.monthly} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EDF0F3" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#67798B' }} axisLine={{ stroke: '#CBD3DC' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#67798B' }} axisLine={false} tickLine={false} width={64}
                         tickFormatter={(v) => `RM${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v, n) => [`RM ${rm(v)}`, n]} contentStyle={{ borderRadius: 10, border: '1px solid #E4E8ED', fontSize: 12 }} />
                  <Bar dataKey="netSalary" name="Net salary" stackId="a" fill="#0E7C7B" />
                  <Bar dataKey="epf" name="EPF" stackId="a" fill="#2E6CB5" />
                  <Bar dataKey="pcb" name="PCB" stackId="a" fill="#C4622D" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
              <div className="legend" style={{ marginTop: 12, justifyContent: 'center' }}>
                <span><i style={{ background: '#0E7C7B' }} />Net salary</span>
                <span><i style={{ background: '#2E6CB5' }} />EPF</span>
                <span><i style={{ background: '#C4622D' }} />PCB</span>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-h"><h2>Distribution by tax band</h2></div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Band</th><th className="num">Monthly rows</th><th className="num">PCB (annual, RM)</th></tr>
                </thead>
                <tbody>
                  {data.byBand.map((b) => (
                    <tr key={b.band}>
                      <td><span className="band-chip">{b.band}</span></td>
                      <td className="num">{b.count}</td>
                      <td className="num">{rm(b.pcb)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
