// ===========================================================================
// PCB Calculator — "Estimated result" PDF export.
// buildPcbResultPdf() is plain JS (no framework) so the identical function is
// mirrored into the standalone HTML preview; downloadPcbResultPdf() wires it
// to the bundled jsPDF for the React client.
// ===========================================================================
import { jsPDF } from 'jspdf';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fm = (v) => (Number.isFinite(+v) ? +v : 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Build the one-page A4 estimate sheet. `JsPdf` is the jsPDF constructor,
// `form` the calculator input, `res` the calculateMtdFull result.
// opts: { year, stat } — stat is the optional statutory-deduction block.
export function buildPcbResultPdf(JsPdf, form = {}, res = {}, opts = {}) {
  const doc = new JsPdf({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const M = 48;                       // page margin
  const R = W - M;                    // right edge for amounts
  let y = 0;

  const NAVY = [22, 41, 66], GOLD = [176, 141, 64], INK = [34, 44, 56], MUTED = [107, 121, 139], LINE = [222, 227, 233];

  // header band
  doc.setFillColor(...NAVY); doc.rect(0, 0, W, 86, 'F');
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(16);
  doc.text('LHDN PCB / MTD — Estimated Result', M, 38);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(200, 208, 218);
  const month = MONTH_NAMES[(res.monthNo || 1) - 1];
  doc.text(`Year of assessment ${opts.year || ''}   ·   Month: ${month}   ·   ${res.employeeCategory || 'Resident'}   ·   MTD category ${res.mtdCategory ?? '-'}`, M, 56);
  const who = [form.name, form.identificationNo].filter(Boolean).join('  ·  ');
  if (who) doc.text(who, M, 70);
  y = 116;

  // headline figure
  doc.setTextColor(...MUTED); doc.setFontSize(9);
  doc.text(`NET PCB PAYABLE — ${month.toUpperCase()}`, M, y);
  doc.setTextColor(...GOLD); doc.setFont('helvetica', 'bold'); doc.setFontSize(22);
  doc.text(`RM ${fm(res.estimatedPcbCurrentMonth)}`, M, y + 24);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...INK);
  doc.text(res.status || '', R, y + 24, { align: 'right' });
  y += 44;

  const ensure = (need) => { if (y + need > 800) { doc.addPage(); y = 56; } };
  const section = (title) => {
    ensure(30); y += 14;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...MUTED);
    doc.text(title.toUpperCase(), M, y);
    y += 5; doc.setDrawColor(...LINE); doc.setLineWidth(0.8); doc.line(M, y, R, y); y += 12;
  };
  const row = (label, value, strong) => {
    ensure(16);
    doc.setFont('helvetica', strong ? 'bold' : 'normal'); doc.setFontSize(9.5);
    doc.setTextColor(...(strong ? NAVY : INK));
    doc.text(label, M, y);
    doc.text(String(value), R, y, { align: 'right' });
    y += 15;
  };
  const money = (label, v, strong) => row(label, `RM ${fm(v)}`, strong);

  const flat = res.employeeCategory && res.employeeCategory !== 'Resident'
    && String(res.employeeCategory).toLowerCase().includes('non-resident');

  section('Remuneration');
  money('Current month remuneration', res.currentRemuneration);
  if (+res.bik) money('Benefit-in-kind (BIK)', res.bik);
  if (+res.vola) money('Living accommodation (VOLA)', res.vola);
  money('Current gross (incl. BIK / VOLA)', res.currentGross);
  money('Annual chargeable basis', res.annualNormalGross);
  money('Employee EPF (month)', res.employeeEpf);

  if (!flat) {
    section('Reliefs & deductions (annual)');
    money('Self', res.selfRelief);
    if (+res.spouseRelief) money('Spouse', res.spouseRelief);
    if (+res.childRelief) money('Child', res.childRelief);
    if (+res.disabledIndividualRelief) money('Disabled individual', res.disabledIndividualRelief);
    if (+res.disabledSpouseRelief) money('Disabled spouse', res.disabledSpouseRelief);
    money('EPF (relief used)', res.epfReliefUsed);
    if (+res.tp1Deductions) money('TP1 deductions (current month)', res.tp1Deductions);
    if (+res.accumulatedDeductions) money('Accumulated deductions (TP3)', res.accumulatedDeductions);
    money('Total deductions', res.totalDeductions, true);

    section('Chargeable income & annual tax');
    money('Chargeable income (P)', res.estimatedAnnualTaxableIncome, true);
    row('Tax band', res.taxBand ?? '-');
    money('Annual tax before rebate', res.annualTaxBeforeRebate);
    money('Rebate', res.taxRebate);
    money('Annual tax after rebate', res.annualTaxAfterRebate, true);
    row('Remaining months (n+1)', res.remainingMonths ?? '-');
  }

  if (+res.totalAdditional > 0) {
    section('Additional remuneration');
    money('Additional remuneration (total)', res.totalAdditional);
    if (+res.additionalEpf) money('EPF on additional', res.additionalEpf);
    if (!flat) money('Chargeable income incl. additional', res.chargeableWithAdditional);
    money('MTD on additional', res.additionalMtd);
  }

  section('Monthly tax deduction (MTD / PCB)');
  money('Normal MTD (month)', res.normalMtd);
  money('MTD on additional', res.additionalMtd);
  if (+res.zakatCurrentMonth) money('Zakat rebate', res.zakatCurrentMonth);
  if (+res.departureLevy) money('Departure levy rebate', res.departureLevy);
  money('NET PCB PAYABLE (month)', res.estimatedPcbCurrentMonth, true);
  money('Net salary (month)', res.netSalary, true);

  const stat = opts.stat;
  if (stat && stat.epf) {
    section('Statutory deductions (month) — employee share');
    money('EPF / KWSP', stat.epf.employee);
    money('SOCSO', stat.socso.employee);
    money('EIS / SIP', stat.eis.employee);
    money(stat.skbbk && stat.skbbk.inForce ? 'SOCSO Lindung 24 (SKBBK)' : 'SOCSO Lindung 24 (not yet in force)', stat.skbbk ? stat.skbbk.employee : 0);
    money('Total statutory (employee)', stat.employeeTotal, true);
    money('Employer statutory cost (month)', stat.employerTotal);
  }

  // footer
  ensure(40); y += 18;
  doc.setDrawColor(...LINE); doc.line(M, y, R, y); y += 14;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...MUTED);
  doc.text('Estimator only — confirm final statutory figures against HASiL e-PCB Plus / e-CP39 before submission.', M, y);
  doc.text(`Generated ${new Date().toLocaleString('en-MY')}`, R, y, { align: 'right' });
  return doc;
}

export function pcbPdfFileName(form = {}, res = {}, year) {
  const id = String(form.name || form.identificationNo || 'estimate').trim().replace(/[^\w-]+/g, '_').slice(0, 40) || 'estimate';
  const mm = String(res.monthNo || 1).padStart(2, '0');
  return `PCB_Estimate_${id}_${year || ''}-${mm}.pdf`;
}

// React-client entry point: build and trigger the browser download.
export function downloadPcbResultPdf(form, res, opts = {}) {
  const doc = buildPcbResultPdf(jsPDF, form, res, opts);
  doc.save(pcbPdfFileName(form, res, opts.year));
}
