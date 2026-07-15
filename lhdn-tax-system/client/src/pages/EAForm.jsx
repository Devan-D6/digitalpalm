import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { rm } from '../format.js';
import { aggregateAnnual } from '../lib/annual.js';
import { ratesFromConfig, DEFAULT_RATES } from '../lib/statutory.js';

function FormLine({ label, value, indent, strong }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '6px 0', borderBottom: '1px solid #EDF0F3', paddingLeft: indent ? 18 : 0 }}>
      <span style={{ color: strong ? 'var(--ink)' : '#52606D', fontWeight: strong ? 600 : 400, fontSize: 13 }}>{label}</span>
      <span className="tnum" style={{ fontWeight: strong ? 700 : 500, fontSize: 13 }}>{value}</span>
    </div>
  );
}

const numv = (v) => (v === '' || v == null ? 0 : Number(v));

export default function EAForm({ year }) {
  const [employees, setEmployees] = useState([]);
  const [rows, setRows] = useState([]);
  const [id, setId] = useState('');
  const [company, setCompany] = useState({ name: 'Your Company Sdn. Bhd.', eno: 'E 1234567890' });
  const [extra, setExtra] = useState({
    bonus: 0, arrears: 0, gratuity: 0, esos: 0, bik: 0, vola: 0,
    pension: 0, taxExempt: 0, zakat: 0, cp38: 0, tp1: 0,
  });
  const [savedDoc, setSavedDoc] = useState(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [rates, setRates] = useState(DEFAULT_RATES);
  useEffect(() => { api.getActiveStatutoryRate().then((d) => setRates(ratesFromConfig(d))).catch(() => {}); }, []);

  useEffect(() => {
    setErr('');
    Promise.all([api.listEmployees('?active=true'), api.listPayroll(`?year=${year}`)])
      .then(([emps, pay]) => {
        setEmployees(emps);
        setRows(pay);
        if (emps[0] && !emps.find((e) => e.employeeId === id)) setId(emps[0].employeeId);
      })
      .catch((e) => setErr(e.message));
  }, [year]);

  // load any saved EA form for the selected employee + year, seeding editable fields
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setMsg('');
    api.getEaFormByEmployee(id, year)
      .then((doc) => {
        if (cancelled) return;
        setSavedDoc(doc);
        if (doc) {
          setCompany({ name: (doc.employer && doc.employer.name) || 'Your Company Sdn. Bhd.', eno: (doc.employer && doc.employer.eNumber) || 'E 1234567890' });
          const i = doc.income || {}; const m = doc.mtd || {}; const c = doc.contributions || {}; const po = doc.pensionOthers || {};
          setExtra({
            bonus: i.feesCommissionBonus || 0, arrears: i.arrears || 0, gratuity: i.gratuity || 0,
            esos: i.esos || 0, bik: i.bik || 0, vola: i.vola || 0, pension: po.pension || 0,
            taxExempt: i.taxExempt || 0, zakat: m.zakatPaid || 0, cp38: m.cp38 || 0, tp1: c.tp1Total || 0,
          });
        } else {
          setExtra({ bonus: 0, arrears: 0, gratuity: 0, esos: 0, bik: 0, vola: 0, pension: 0, taxExempt: 0, zakat: 0, cp38: 0, tp1: 0 });
        }
      })
      .catch(() => setSavedDoc(null));
    return () => { cancelled = true; };
  }, [id, year]);

  const active = employees.filter((e) => e.active);
  const emp = active.find((e) => e.employeeId === id) || active[0];
  const fig = useMemo(() => (emp ? aggregateAnnual(emp.employeeId, rows, emp, rates) : null), [emp, rows, rates]);

  // base figures: saved doc takes precedence, else computed from payroll
  const base = useMemo(() => {
    if (savedDoc) {
      const c = savedDoc.contributions || {}; const i = savedDoc.income || {}; const m = savedDoc.mtd || {};
      return { salary: i.salary || 0, epfEmployee: c.epfEmployee || 0, socsoEmployee: c.socsoEmployee || 0, eisEmployee: c.eisEmployee || 0, skbbk: c.skbbkEmployee || 0, pcb: m.mtdPaid || 0 };
    }
    if (fig) return { salary: fig.annualGross, epfEmployee: fig.epfEmployee, socsoEmployee: fig.socsoEmployee, eisEmployee: fig.eisEmployee, skbbk: fig.skbbk, pcb: fig.pcb };
    return null;
  }, [savedDoc, fig]);

  const hasData = !!(savedDoc || (fig && fig.months > 0));
  const grossEmployment = base
    ? base.salary + numv(extra.bonus) + numv(extra.arrears) + numv(extra.gratuity) + numv(extra.esos) + numv(extra.bik) + numv(extra.vola)
    : 0;
  const totalGross = grossEmployment + (base ? numv(extra.pension) : 0);
  const cat = emp ? (emp.maritalStatus === 'Married' ? (emp.spouseWorking ? 'Married — spouse working' : 'Married — spouse not working') : 'Single') : '';

  const buildDoc = () => ({
    employeeId: emp.employeeId, yearOfAssessment: year, status: 'draft',
    employer: { name: company.name, eNumber: company.eno },
    particulars: { name: emp.name, icPassport: emp.icPassport, taxNo: emp.taxNo, residentStatus: emp.residentStatus, maritalStatus: emp.maritalStatus, numChildren: emp.children },
    income: {
      salary: base.salary, feesCommissionBonus: numv(extra.bonus), arrears: numv(extra.arrears),
      gratuity: numv(extra.gratuity), esos: numv(extra.esos), bik: numv(extra.bik), vola: numv(extra.vola),
      taxExempt: numv(extra.taxExempt), grossExcludingArrears: base.salary, totalGross,
    },
    pensionOthers: { pension: numv(extra.pension) },
    mtd: { mtdPaid: base.pcb, zakatPaid: numv(extra.zakat), cp38: numv(extra.cp38) },
    contributions: {
      epfEmployee: base.epfEmployee, socsoEmployee: base.socsoEmployee, eisEmployee: base.eisEmployee,
      skbbkEmployee: base.skbbk, tp1Total: numv(extra.tp1),
    },
  });

  const downloadPcb = async () => {
    if (!emp) return;
    setBusy(true); setErr(''); setMsg('');
    try { const n = await api.downloadPcbFile(emp.employeeId, year, 12); setMsg(`Downloaded ${n}`); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  const save = async () => {
    if (!emp || !base) return;
    setBusy(true); setErr(''); setMsg('');
    try { const doc = await api.saveEaForm(buildDoc()); setSavedDoc(doc); setMsg('EA form saved.'); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const generate = async () => {
    if (!emp) return;
    setBusy(true); setErr(''); setMsg('');
    try {
      const doc = await api.generateEaForm({ employeeId: emp.employeeId, year, employer: { name: company.name, eNumber: company.eno } });
      setSavedDoc(doc); setMsg('Regenerated from payroll and saved as draft.');
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  const ExtraInput = ({ k, label }) => (
    <label className="field" style={{ minWidth: 120, marginBottom: 0 }}>
      <span>{label}</span>
      <input type="number" value={extra[k]} onChange={(e) => setExtra((s) => ({ ...s, [k]: e.target.value === '' ? 0 : Number(e.target.value) }))} />
    </label>
  );

  return (
    <div className="grid">
      <div className="card no-print">
        <div className="card-pad" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label className="field" style={{ minWidth: 200, marginBottom: 0 }}>
            <span>Employee</span>
            <select value={id} onChange={(e) => setId(e.target.value)}>
              {active.map((e) => <option key={e.employeeId} value={e.employeeId}>{e.employeeId} — {e.name}</option>)}
            </select>
          </label>
          <label className="field" style={{ minWidth: 170, marginBottom: 0 }}><span>Employer name</span><input value={company.name} onChange={(e) => setCompany({ ...company, name: e.target.value })} /></label>
          <label className="field" style={{ minWidth: 120, marginBottom: 0 }}><span>Employer's No. (E)</span><input value={company.eno} onChange={(e) => setCompany({ ...company, eno: e.target.value })} /></label>
          <ExtraInput k="bonus" label="Fees / bonus" />
          <ExtraInput k="arrears" label="Arrears" />
          <ExtraInput k="gratuity" label="Gratuity" />
          <ExtraInput k="esos" label="ESOS" />
          <ExtraInput k="bik" label="BIK" />
          <ExtraInput k="vola" label="VOLA" />
          <ExtraInput k="pension" label="Pension/annuity" />
          <ExtraInput k="taxExempt" label="Tax-exempt allow." />
          <ExtraInput k="tp1" label="TP1 relief" />
          <ExtraInput k="cp38" label="CP38" />
          <ExtraInput k="zakat" label="Zakat" />
          <div className="spacer" />
          {savedDoc ? <span className="badge no" style={{ alignSelf: 'center' }}>saved</span> : <span className="badge req" style={{ alignSelf: 'center' }}>computed</span>}
          <button className="btn ghost" onClick={generate} disabled={!emp || busy}>Regenerate</button>
          <button className="btn ghost" onClick={downloadPcb} disabled={!emp || busy}>PCB file</button>
          <button className="btn" onClick={save} disabled={!hasData || busy}>Save</button>
          <button className="btn primary" onClick={() => window.print()} disabled={!hasData}>Print / PDF</button>
        </div>
        {msg && <div className="card-pad" style={{ paddingTop: 0, color: 'var(--teal)', fontSize: 13 }}>{msg}</div>}
        {err && <div className="card-pad" style={{ paddingTop: 0 }}><span className="error">{err}</span></div>}
      </div>

      {!emp ? (
        <div className="empty">No active employees. Add an employee first.</div>
      ) : !hasData ? (
        <div className="empty">No saved EA form and no payroll for {year}. Click <strong>Regenerate</strong> (after generating the 12-month schedule on the Payroll &amp; PCB page), or enter figures and Save.</div>
      ) : (
        <div className="card print-area">
          <div className="card-pad">
            <div style={{ textAlign: 'center', borderBottom: '2px solid var(--ink)', paddingBottom: 10, marginBottom: 14 }}>
              <div style={{ fontWeight: 800, letterSpacing: '.04em' }}>BORANG / FORM C.P.8A — [EA]</div>
              <div style={{ fontSize: 12.5, color: '#52606D' }}>Penyata Saraan Pekerja Swasta bagi Tahun {year}</div>
              <div style={{ fontSize: 12.5, color: '#52606D' }}>Statement of Remuneration from Employment for the Year {year} (Private Sector)</div>
            </div>
            <div className="two-col" style={{ gap: 24 }}>
              <div>
                <div className="result-label">A · Maklumat Majikan / Employer's Particulars</div>
                <FormLine label="Nama Majikan / Employer's name" value={company.name} />
                <FormLine label="No. Majikan / Employer's No. E" value={company.eno} />
                <div className="result-label" style={{ marginTop: 14 }}>B · Maklumat Pekerja / Employee's Particulars</div>
                <FormLine label="1. Nama / Name" value={emp.name} />
                <FormLine label="2. No. K.P. Baru / New I.C. No." value={emp.icPassport || '—'} />
                <FormLine label="3. No. Cukai Pendapatan / Income Tax No." value={emp.taxNo || '—'} />
                <FormLine label="4. No. Majikan Terdahulu / Employee No." value={emp.employeeId} />
                <FormLine label="5. Jawatan / Designation" value={emp.designation || '—'} />
                <FormLine label="6. Taraf Mastautin / Residence status" value={emp.residentStatus} />
                <FormLine label="7. Taraf & Bil. anak / Status & no. of children" value={`${cat} · ${emp.children}`} />

                <div className="result-label" style={{ marginTop: 14 }}>E · Caruman & Potongan / Contributions &amp; Deductions</div>
                <FormLine label="Jumlah PCB / Total MTD (excl. CP38)" value={`RM ${rm(base.pcb)}`} strong />
                <FormLine label="Jumlah CP38 / Total CP38" value={`RM ${rm(numv(extra.cp38))}`} />
                <FormLine label="Caruman KWSP pekerja / Employee's EPF" value={`RM ${rm(base.epfEmployee)}`} />
                <FormLine label="No. KWSP / EPF No." value={emp.epfNo || '—'} indent />
                <FormLine label="Caruman PERKESO pekerja / Employee's SOCSO" value={`RM ${rm(base.socsoEmployee)}`} />
                <FormLine label="Caruman SIP pekerja / Employee's EIS" value={`RM ${rm(base.eisEmployee)}`} />
                <FormLine label="SKBBK (Lindung 24 Jam) / employee" value={`RM ${rm(base.skbbk)}`} />
                <FormLine label="Zakat potongan gaji / Zakat via salary" value={`RM ${rm(numv(extra.zakat))}`} />
                <FormLine label="Pelepasan TP1 / TP1 reliefs claimed" value={`RM ${rm(numv(extra.tp1))}`} />
              </div>
              <div>
                <div className="result-label">C · Pendapatan Penggajian / Employment Income</div>
                <FormLine label="1.(a) Gaji, upah, cuti / Salary, wages, leave pay" value={`RM ${rm(base.salary)}`} />
                <FormLine label="1.(b) Fi, komisen, bonus / Fees, commission, bonus" value={`RM ${rm(numv(extra.bonus))}`} indent />
                <FormLine label="1.(c) Tunggakan & lain-lain / Arrears & others" value={`RM ${rm(numv(extra.arrears))}`} indent />
                <FormLine label="1.(d) Gratuiti / Gratuity" value={`RM ${rm(numv(extra.gratuity))}`} indent />
                <FormLine label="1.(e) ESOS / Share option benefit" value={`RM ${rm(numv(extra.esos))}`} indent />
                <FormLine label="2. Manfaat berupa barangan / Benefits-in-kind (BIK)" value={`RM ${rm(numv(extra.bik))}`} />
                <FormLine label="3. Nilai tempat kediaman / VOLA" value={`RM ${rm(numv(extra.vola))}`} />
                <FormLine label="Jumlah Pendapatan Penggajian / Total Employment Income" value={`RM ${rm(grossEmployment)}`} strong />

                <div className="result-label" style={{ marginTop: 14 }}>D · Pencen & Lain-lain / Pension &amp; Others</div>
                <FormLine label="Pencen, anuiti / Pension, annuity" value={`RM ${rm(numv(extra.pension))}`} />
                <FormLine label="Jumlah Pendapatan Kasar / Total Gross Income" value={`RM ${rm(totalGross)}`} strong />

                <div className="result-label" style={{ marginTop: 14 }}>F · Elaun / Perkuisit Dikecualikan Cukai / Tax-Exempt Allowances</div>
                <FormLine label="Jumlah elaun dikecualikan / Total exempt allowances" value={`RM ${rm(numv(extra.taxExempt))}`} />
              </div>
            </div>
            <p className="muted" style={{ marginTop: 14, fontSize: 11 }}>Salary, EPF and PCB derive from the generated payroll schedule for {year}; the remaining line items (fees/bonus, arrears, gratuity, ESOS, BIK, VOLA, pension, tax-exempt allowances, TP1, CP38, zakat) are entered above. SOCSO / EIS / SKBBK are annualised from the statutory schedule. Section letters follow the current LHDN C.P.8A layout — reconcile EA ⇄ CP8D ⇄ Form E and confirm against HASiL e-Data Praisi / e-Filing before issuing.</p>
          </div>
        </div>
      )}
    </div>
  );
}
