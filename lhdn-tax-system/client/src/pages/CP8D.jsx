import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { rm } from '../format.js';
import { aggregateAnnual } from '../lib/annual.js';
import { ratesFromConfig, DEFAULT_RATES } from '../lib/statutory.js';

export default function CP8D({ year }) {
  const [employees, setEmployees] = useState([]);
  const [rows, setRows] = useState([]);
  const [err, setErr] = useState('');
  const [company, setCompany] = useState({ name: 'Your Company Sdn. Bhd.', eno: 'E 1234567890' });
  const [savedInfo, setSavedInfo] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [rates, setRates] = useState(DEFAULT_RATES);
  useEffect(() => { api.getActiveStatutoryRate().then((d) => setRates(ratesFromConfig(d))).catch(() => {}); }, []);

  useEffect(() => {
    setErr('');
    Promise.all([api.listEmployees(''), api.listPayroll(`?year=${year}`)])
      .then(([emps, pay]) => { setEmployees(emps); setRows(pay); })
      .catch((e) => setErr(e.message));
  }, [year]);

  useEffect(() => {
    api.listCp8d(`?year=${year}`).then((list) => {
      const doc = list && list[0];
      if (doc) {
        setSavedInfo({ updatedAt: doc.updatedAt, count: doc.employeeCount });
        if (doc.employer) setCompany({ name: doc.employer.name || 'Your Company Sdn. Bhd.', eno: doc.employer.eNumber || 'E 1234567890' });
      } else setSavedInfo(null);
    }).catch(() => {});
  }, [year]);

  const active = employees.filter((e) => e.active);
  const data = useMemo(
    () => active.map((e) => ({ e, f: aggregateAnnual(e.employeeId, rows, e, rates) })).filter((x) => x.f.months > 0),
    [active, rows, rates]
  );
  const tot = data.reduce(
    (a, { f }) => ({
      gross: a.gross + f.annualGross, epf: a.epf + f.epfEmployee, socso: a.socso + f.socsoEmployee,
      eis: a.eis + f.eisEmployee, skbbk: a.skbbk + f.skbbk, pcb: a.pcb + f.pcb,
    }),
    { gross: 0, epf: 0, socso: 0, eis: 0, skbbk: 0, pcb: 0 }
  );

  const buildRows = () => data.map(({ e, f }, i) => ({
    no: i + 1, employeeId: e.employeeId, name: e.name, taxNo: e.taxNo, icPassport: e.icPassport,
    category: `${e.residentStatus}${e.maritalStatus === 'Married' ? ', Married' : ''}`,
    maritalStatus: e.maritalStatus, spouseWorking: e.spouseWorking,
    numChildren: e.children || 0, childRelief: (e.children || 0) * 2000,
    taxBorneByEmployer: !!e.taxBorneByEmployer, endDate: e.endDate || e.resignDate || null,
    cp8dStatusCode: e.cp8dStatusCode, isManagement: e.isManagement || e.director,
    deceased: e.deceased, leftMalaysia: e.leftMalaysia,
    bik: 0, vola: 0, esos: 0, taxExemptAllowances: 0, tp1Relief: 0, tp1Zakat: 0, cp38: 0, medicalInsurance: 0,
    grossRemuneration: f.annualGross, epfEmployee: f.epfEmployee, socsoEmployee: f.socsoEmployee,
    eisEmployee: f.eisEmployee, skbbk: f.skbbk, mtd: f.pcb, zakat: 0, totalRemuneration: f.annualGross,
  }));

  const persist = async () => {
    const doc = await api.saveCp8d({
      yearOfAssessment: year, status: 'draft', employer: { name: company.name, eNumber: company.eno },
      employeeCount: data.length, rows: buildRows(),
      totals: { grossRemuneration: tot.gross, epf: tot.epf, socso: tot.socso, eis: tot.eis, skbbk: tot.skbbk, mtd: tot.pcb, zakat: 0 },
    });
    setSavedInfo({ updatedAt: doc.updatedAt, count: doc.employeeCount, id: doc._id });
    return doc;
  };

  const save = async () => {
    setBusy(true); setMsg(''); setErr('');
    try { await persist(); setMsg('CP8D statement saved.'); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  // Save first (so the server has the latest rows), then download the LHDN file.
  const exportFile = async (format) => {
    setBusy(true); setMsg(''); setErr('');
    try {
      const doc = await persist();
      const n = await api.exportCp8d(doc._id, format);
      setMsg(`Downloaded ${n}`);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  const downloadEcp39 = async () => {
    setBusy(true); setMsg(''); setErr('');
    try { const n = await api.downloadEcp39(year, 12); setMsg(`Downloaded ${n}`); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="grid">
      <div className="card no-print">
        <div className="card-pad" style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
          <label className="field" style={{ minWidth: 200, marginBottom: 0 }}><span>Employer name</span><input value={company.name} onChange={(e) => setCompany({ ...company, name: e.target.value })} /></label>
          <label className="field" style={{ minWidth: 140, marginBottom: 0 }}><span>Employer's No. (E)</span><input value={company.eno} onChange={(e) => setCompany({ ...company, eno: e.target.value })} /></label>
          <div className="spacer" />
          {savedInfo && <span className="muted" style={{ alignSelf: 'center', fontSize: 12 }}>saved · {savedInfo.count} emp · {new Date(savedInfo.updatedAt).toLocaleString()}</span>}
          <button className="btn" onClick={save} disabled={data.length === 0 || busy}>{busy ? 'Saving…' : 'Save statement'}</button>
          <button className="btn ghost" onClick={() => exportFile('txt')} disabled={data.length === 0 || busy}>CP8D .txt (e-Data Praisi)</button>
          <button className="btn ghost" onClick={() => exportFile('csv')} disabled={data.length === 0 || busy}>CP8D .csv</button>
          <button className="btn ghost" onClick={() => exportFile('employer')} disabled={data.length === 0 || busy}>Employer .txt</button>
          <button className="btn ghost" onClick={downloadEcp39} disabled={data.length === 0 || busy}>e-CP39 CSV</button>
          <button className="btn primary" onClick={() => window.print()} disabled={data.length === 0}>Print / Save PDF</button>
        </div>
        {msg && <div className="card-pad" style={{ paddingTop: 0, color: 'var(--teal)', fontSize: 13 }}>{msg}</div>}
        {err && <div className="card-pad" style={{ paddingTop: 0 }}><span className="error">{err}</span></div>}
      </div>

      {data.length === 0 ? (
        <div className="empty">No payroll records for {year}. Generate the 12-month schedule on the <strong>Payroll &amp; PCB</strong> page first — CP8D is built from it.</div>
      ) : (
        <div className="card print-area">
          <div className="card-h"><h2>C.P.8D — Maklumat Saraan Pekerja {year}</h2><span className="ya-pill">{data.length} employee(s)</span></div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="num">No.</th><th>Nama / Name</th><th>No. Cukai / Tax No.</th><th>No. K.P. / Passport</th><th>Taraf / Status</th>
                  <th className="num">Saraan Kasar / Gross (RM)</th><th className="num">KWSP / EPF (RM)</th><th className="num">PERKESO / SOCSO (RM)</th><th className="num">SIP / EIS (RM)</th><th className="num">SKBBK (RM)</th><th className="num">PCB / MTD (RM)</th>
                </tr>
              </thead>
              <tbody>
                {data.map(({ e, f }, i) => (
                  <tr key={e.employeeId}>
                    <td className="num">{i + 1}</td>
                    <td><strong>{e.name}</strong><span className="muted" style={{ display: 'block', fontSize: 12 }}>{e.employeeId}</span></td>
                    <td>{e.taxNo || '—'}</td>
                    <td>{e.icPassport || '—'}</td>
                    <td>{e.maritalStatus === 'Married' ? (e.spouseWorking ? 'Married/WW' : 'Married') : 'Single'}</td>
                    <td className="num">{rm(f.annualGross)}</td>
                    <td className="num">{rm(f.epfEmployee)}</td>
                    <td className="num">{rm(f.socsoEmployee)}</td>
                    <td className="num">{rm(f.eisEmployee)}</td>
                    <td className="num">{rm(f.skbbk)}</td>
                    <td className="num pcb-num">{rm(f.pcb)}</td>
                  </tr>
                ))}
                <tr style={{ fontWeight: 700, borderTop: '2px solid var(--ink)' }}>
                  <td colSpan={5}>Jumlah / Total ({data.length} pekerja)</td>
                  <td className="num">{rm(tot.gross)}</td>
                  <td className="num">{rm(tot.epf)}</td>
                  <td className="num">{rm(tot.socso)}</td>
                  <td className="num">{rm(tot.eis)}</td>
                  <td className="num">{rm(tot.skbbk)}</td>
                  <td className="num pcb-num">{rm(tot.pcb)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="card-pad" style={{ paddingTop: 0 }}>
            <p className="muted" style={{ margin: 0, fontSize: 11 }}>Annual figures derived from the generated payroll schedule (gross &amp; employee EPF from payroll; SOCSO / EIS / SKBBK annualised from the statutory schedule). Add BIK, allowances and zakat as required by the official CP8D / e-Data Praisi layout before submission.</p>
          </div>
        </div>
      )}
    </div>
  );
}
