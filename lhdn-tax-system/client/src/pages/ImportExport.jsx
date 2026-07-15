import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { api } from '../api.js';
import { rm } from '../format.js';
import {
  rowToInput, inputToRow, resultRow, employeeToImportRow,
  TEMPLATE_HEADERS, RESULT_COLUMNS, FULL_HEADERS, SAMPLE_ROWS, GROUPS, IMPORT_COLUMNS,
  parseCSV, toCSV,
} from '../lib/pcbImport.js';

const RESULT_HEADERS = RESULT_COLUMNS.map((c) => c.header);

// trigger a browser download for a Blob
function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click();
  a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500);
}
const csvBlob = (headers, rows) => new Blob(['\uFEFF' + toCSV(headers, rows)], { type: 'text/csv;charset=utf-8;' });

// build a styled-enough template workbook client-side (the richer .xlsx is also
// downloadable as a standalone file)
function templateWorkbook() {
  const wb = XLSX.utils.book_new();
  const aoa = [TEMPLATE_HEADERS, ...SAMPLE_ROWS.map((r) => TEMPLATE_HEADERS.map((h) => r[h] ?? ''))];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = TEMPLATE_HEADERS.map((h) => ({ wch: Math.max(12, Math.min(28, h.length + 3)) }));
  ws['!freeze'] = { xSplit: 0, ySplit: 1 };
  XLSX.utils.book_append_sheet(wb, ws, 'PCB Import');
  const guide = [['Column', 'Section', 'Type', 'Cap / allowed', 'Description']];
  IMPORT_COLUMNS.forEach((c) => guide.push([
    c.header, GROUPS[c.group], c.type,
    c.options ? c.options.join(' | ') : (c.cap != null ? `cap ${c.cap}` : ''), c.desc,
  ]));
  const gws = XLSX.utils.aoa_to_sheet(guide);
  gws['!cols'] = [{ wch: 26 }, { wch: 34 }, { wch: 8 }, { wch: 40 }, { wch: 64 }];
  XLSX.utils.book_append_sheet(wb, gws, 'Field Guide');
  return wb;
}

export default function ImportExport({ year }) {
  const [fileName, setFileName] = useState('');
  const [parsed, setParsed] = useState([]);   // [{ input, meta, warnings }]
  const [results, setResults] = useState([]); // calc results aligned with parsed
  const [warnings, setWarnings] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [recent, setRecent] = useState([]);
  const [savingBatch, setSavingBatch] = useState(false);

  useEffect(() => { api.listImportBatches().then(setRecent).catch(() => {}); }, []);

  const reset = () => { setParsed([]); setResults([]); setWarnings([]); setErr(''); setMsg(''); setFileName(''); };

  const ingestRows = async (rows) => {
    // drop junk / blank rows (e.g. the template's note line)
    const mapped = rows.map((r) => rowToInput(r))
      .filter(({ input }) => input.name || input.currentRemuneration || input.accumulatedRemuneration || input.addBonus);
    if (!mapped.length) { setErr('No employee rows found. Check that the header row matches the template.'); return; }
    setParsed(mapped);
    const warns = [];
    mapped.forEach(({ meta, warnings: w }, i) => w.forEach((x) => warns.push(`Row ${i + 1} (${meta.empId || ''}): ${x}`)));
    setWarnings(warns);
    setBusy(true); setErr(''); setMsg('');
    try {
      const { results: res } = await api.calculateBatch(mapped.map((m) => m.input));
      setResults(res);
      setMsg(`Calculated PCB for ${res.length} employee row(s).`);
    } catch (e) { setErr(e.message); setResults([]); } finally { setBusy(false); }
  };

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    reset(); setFileName(file.name);
    try {
      if (/\.csv$/i.test(file.name)) {
        const text = await file.text();
        await ingestRows(parseCSV(text));
      } else {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const sheet = wb.Sheets['PCB Import'] || wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: true });
        await ingestRows(rows);
      }
    } catch (e2) { setErr('Could not read the file: ' + e2.message); }
  };

  const exportResults = (fmt) => {
    const rows = parsed.map((p, i) => ({ ...inputToRow(p.input, p.meta), ...resultRow(results[i] || {}) }));
    if (fmt === 'csv') return download('pcb_results.csv', csvBlob(FULL_HEADERS, rows));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows, { header: FULL_HEADERS });
    ws['!cols'] = FULL_HEADERS.map((h) => ({ wch: Math.max(12, Math.min(26, h.length + 2)) }));
    XLSX.utils.book_append_sheet(wb, ws, 'PCB Results');
    XLSX.writeFile(wb, 'pcb_results.xlsx');
  };

  const exportRoster = async () => {
    setBusy(true); setErr('');
    try {
      const emps = await api.listEmployees('');
      if (!emps.length) { setErr('No employees to export.'); return; }
      const rows = emps.map((emp) => employeeToImportRow(emp));
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(rows, { header: TEMPLATE_HEADERS });
      ws['!cols'] = TEMPLATE_HEADERS.map((h) => ({ wch: Math.max(12, Math.min(28, h.length + 3)) }));
      XLSX.utils.book_append_sheet(wb, ws, 'PCB Import');
      XLSX.writeFile(wb, 'roster_pcb_import.xlsx');
      setMsg(`Exported ${emps.length} employee(s) in the import template format.`);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  const saveBatch = async () => {
    if (!parsed.length) return;
    setSavingBatch(true); setErr(''); setMsg('');
    try {
      const payload = {
        fileName, source: /\.csv$/i.test(fileName) ? 'csv' : 'xlsx', yearOfAssessment: year, warnings,
        rows: parsed.map((p, i) => ({ rowNo: i + 1, empId: p.meta.empId || '', name: p.input.name || '', input: p.input, warnings: p.warnings })),
      };
      const doc = await api.saveImportBatch(payload);
      setRecent((r) => [doc, ...r]);
      setMsg(`Saved batch “${doc.fileName || 'import'}” (${doc.rowCount} rows) to the database.`);
    } catch (e) { setErr(e.message); } finally { setSavingBatch(false); }
  };
  const deleteBatch = async (bid) => {
    try { await api.deleteImportBatch(bid); setRecent((r) => r.filter((x) => x._id !== bid)); }
    catch (e) { setErr(e.message); }
  };

  const totals = results.reduce((a, r) => ({
    gross: a.gross + (r.currentGross || 0), epf: a.epf + (r.employeeEpf || 0),
    pcb: a.pcb + (r.estimatedPcbCurrentMonth || 0), net: a.net + (r.netSalary || 0),
  }), { gross: 0, epf: 0, pcb: 0, net: 0 });

  return (
    <div className="grid">
      <div className="note">
        Import a whole roster — with accumulated (previous-month / previous-employer) figures plus the current month — and calculate everyone's PCB / MTD at once.
        Download the template, fill one employee per row, then upload it (<strong>.xlsx</strong> or <strong>.csv</strong>). Required columns: name, month, category, marital_status, current_remuneration. Hover the header cells in the Excel template for full notes.
      </div>

      <div className="card">
        <div className="card-h"><h2>1 · Template &amp; export</h2></div>
        <div className="card-pad row" style={{ gap: 10 }}>
          <button className="btn" onClick={() => XLSX.writeFile(templateWorkbook(), 'PCB_Import_Template.xlsx')}>⬇ Template (XLSX)</button>
          <button className="btn" onClick={() => download('PCB_Import_Template.csv', csvBlob(TEMPLATE_HEADERS, SAMPLE_ROWS))}>⬇ Template (CSV)</button>
          <button className="btn" onClick={exportRoster} disabled={busy}>⬇ Export current roster (XLSX)</button>
        </div>
      </div>

      <div className="card">
        <div className="card-h"><h2>2 · Import &amp; calculate</h2></div>
        <div className="card-pad">
          <label className="btn primary" style={{ cursor: 'pointer', display: 'inline-block' }}>
            ⬆ Upload filled template (.xlsx / .csv)
            <input type="file" accept=".xlsx,.xls,.csv" onChange={onFile} style={{ display: 'none' }} />
          </label>
          {fileName && <span className="muted" style={{ marginLeft: 12 }}>{fileName}</span>}
          {busy && <span className="muted" style={{ marginLeft: 12 }}>Working…</span>}
          {msg && <div style={{ color: 'var(--teal)', fontSize: 13, marginTop: 10 }}>{msg}</div>}
          {err && <div className="error" style={{ marginTop: 10 }}>{err}</div>}
          {warnings.length > 0 && (
            <details style={{ marginTop: 10 }}>
              <summary className="muted" style={{ cursor: 'pointer', fontSize: 12 }}>{warnings.length} cap warning(s)</summary>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 12, color: 'var(--muted)' }}>
                {warnings.slice(0, 50).map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            </details>
          )}
        </div>
      </div>

      {results.length > 0 && (
        <div className="card">
          <div className="card-h">
            <h2>3 · Results — {results.length} employee(s)</h2>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn sm" onClick={saveBatch} disabled={savingBatch}>{savingBatch ? 'Saving…' : '💾 Save batch'}</button>
              <button className="btn sm" onClick={() => exportResults('xlsx')}>⬇ Results (XLSX)</button>
              <button className="btn sm" onClick={() => exportResults('csv')}>⬇ Results (CSV)</button>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>No.</th><th>Employee</th><th className="num">Month</th><th>Category</th>
                  <th className="num">Gross (RM)</th><th className="num">EPF (RM)</th><th className="num">Chargeable (RM)</th>
                  <th>Band</th><th className="num">PCB (RM)</th><th className="num">Net (RM)</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r, i) => {
                  const m = parsed[i]?.meta || {}; const inp = parsed[i]?.input || {};
                  return (
                    <tr key={i}>
                      <td>{i + 1}</td>
                      <td><strong>{inp.name || m.empId || '—'}</strong>{m.empId && inp.name ? <span className="muted" style={{ display: 'block', fontSize: 12 }}>{m.empId}</span> : null}</td>
                      <td className="num">{r.monthNo}</td>
                      <td>{r.employeeCategory}</td>
                      <td className="num">{rm(r.currentGross)}</td>
                      <td className="num">{rm(r.employeeEpf)}</td>
                      <td className="num">{rm(r.estimatedAnnualTaxableIncome)}</td>
                      <td><span className="band-chip">{r.taxBand}</span></td>
                      <td className="num pcb-num">{rm(r.estimatedPcbCurrentMonth)}</td>
                      <td className="num pos">{rm(r.netSalary)}</td>
                      <td><span className={`badge ${r.estimatedPcbCurrentMonth > 0 ? 'req' : 'no'}`}>{r.status}</span></td>
                    </tr>
                  );
                })}
                <tr style={{ fontWeight: 700, borderTop: '2px solid var(--ink)' }}>
                  <td colSpan={4}>Total</td>
                  <td className="num">{rm(totals.gross)}</td>
                  <td className="num">{rm(totals.epf)}</td>
                  <td></td><td></td>
                  <td className="num pcb-num">{rm(totals.pcb)}</td>
                  <td className="num pos">{rm(totals.net)}</td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="card-pad" style={{ paddingTop: 0 }}>
            <p className="muted" style={{ margin: 0, fontSize: 11 }}>Estimator output. The exported file echoes every input column plus the calculated result columns ({RESULT_HEADERS.length}). Confirm against HASiL e-PCB / e-CP39 before submission.</p>
          </div>
        </div>
      )}

      {recent.length > 0 && (
        <div className="card">
          <div className="card-h"><h2>Recent imports</h2><span className="ya-pill">{recent.length} saved</span></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>File</th><th>Source</th><th className="num">Rows</th><th className="num">Total PCB (RM)</th><th>Saved</th><th></th></tr></thead>
              <tbody>
                {recent.map((b) => (
                  <tr key={b._id}>
                    <td>{b.fileName || '(unnamed)'}</td>
                    <td>{b.source}</td>
                    <td className="num">{b.rowCount}</td>
                    <td className="num pcb-num">{rm((b.totals && b.totals.pcb) || 0)}</td>
                    <td className="muted" style={{ fontSize: 12 }}>{b.createdAt ? new Date(b.createdAt).toLocaleString() : ''}</td>
                    <td><button className="btn ghost" onClick={() => deleteBatch(b._id)}>Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
