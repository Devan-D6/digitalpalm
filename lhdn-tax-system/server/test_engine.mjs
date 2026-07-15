import { calculatePcb, calculateMtdFull, roundTo5Sen, trunc2 } from './lib/taxEngine.js';

// =============================================================================
// Part 1 — simple schedule engine (calculatePcb) vs the source workbook.
// NOTE: E002 Jan was 244.15 in the workbook (nearest-5-sen). The official 2026
// spec (E.1–E.2) truncates to 2dp then rounds UP to the next 5 sen:
// 2,930 / 12 = 244.1666 → 244.16 → 244.20. The spec value is authoritative.
// =============================================================================
const cases = [
  { label:'E001 Jan', in:{monthNo:1, residentStatus:'Resident', maritalStatus:'Single', spouseWorking:'Yes', children:0, grossBasicSalary:4000, fixedAllowance:300, epfRate:0.11, previousPcbPaidYtd:0}, exp:{taxable:38600, band:'D', annual:816, pcb:68, net:3759.0000}},
  { label:'E001 Feb', in:{monthNo:2, residentStatus:'Resident', maritalStatus:'Single', spouseWorking:'Yes', children:0, grossBasicSalary:4000, fixedAllowance:300, epfRate:0.11, previousPcbPaidYtd:0}, exp:{pcb:74.20, net:3752.80}},
  { label:'E001 Dec', in:{monthNo:12, residentStatus:'Resident', maritalStatus:'Single', spouseWorking:'Yes', children:0, grossBasicSalary:4000, fixedAllowance:300, epfRate:0.11, previousPcbPaidYtd:0}, exp:{pcb:816, net:3011.0000}},
  // spec E.2 round-UP: 244.16 → 244.20 (workbook used off-spec nearest → 244.15)
  { label:'E002 Jan', in:{monthNo:1, residentStatus:'Resident', maritalStatus:'Married', spouseWorking:'No', children:2, grossBasicSalary:6500, fixedAllowance:500, epfRate:0.11, otherDeduction:100, previousPcbPaidYtd:0}, exp:{taxable:63000, band:'E', annual:2930, pcb:244.20, net:5885.80}},
  { label:'E002 Dec', in:{monthNo:12, residentStatus:'Resident', maritalStatus:'Married', spouseWorking:'No', children:2, grossBasicSalary:6500, fixedAllowance:500, epfRate:0.11, otherDeduction:100, previousPcbPaidYtd:0}, exp:{pcb:2930, net:3200.0000}},
  { label:'E003 Jan', in:{monthNo:1, residentStatus:'Non-Resident', maritalStatus:'Single', spouseWorking:'Yes', children:0, grossBasicSalary:10000, fixedAllowance:0, epfRate:0, previousPcbPaidYtd:0}, exp:{taxable:111000, band:'G', annual:36000, pcb:3000, net:7000}},
  { label:'E003 Dec', in:{monthNo:12, residentStatus:'Non-Resident', maritalStatus:'Single', spouseWorking:'Yes', children:0, grossBasicSalary:10000, fixedAllowance:0, epfRate:0, previousPcbPaidYtd:0}, exp:{pcb:36000, net:-26000}},
];

const close = (a,b,t=0.01)=>Math.abs(a-b)<=t;
let pass=0, fail=0;
const report=(ok,label,detail)=>{console.log(`${ok?'PASS':'FAIL'}  ${label}`); if(!ok) detail.forEach(d=>console.log('        '+d)); ok?pass++:fail++;};

for (const c of cases){
  const r = calculatePcb(c.in);
  const checks=[];
  if(c.exp.taxable!==undefined) checks.push(['taxable', r.estimatedAnnualTaxableIncome, c.exp.taxable]);
  if(c.exp.band!==undefined)    checks.push(['band', r.taxBand, c.exp.band]);
  if(c.exp.annual!==undefined)  checks.push(['annualTax', r.annualTaxAfterRebate, c.exp.annual]);
  if(c.exp.pcb!==undefined)     checks.push(['pcb', r.estimatedPcbCurrentMonth, c.exp.pcb]);
  if(c.exp.net!==undefined)     checks.push(['net', r.netSalary, c.exp.net]);
  let ok=true; const detail=[];
  for(const [k,got,want] of checks){
    const good = (typeof want==='string') ? got===want : close(got,want);
    if(!good) ok=false;
    detail.push(`${k}: got ${typeof got==='number'?got.toFixed(4):got} want ${want}${good?'':'  <-- MISMATCH'}`);
  }
  report(ok, c.label, detail);
}

// =============================================================================
// Part 2 — rounding primitives (spec E.1–E.2).
// =============================================================================
{
  const rc = [
    ['roundTo5Sen 287.02 → 287.05', roundTo5Sen(287.02), 287.05],
    ['roundTo5Sen 152.06 → 152.10', roundTo5Sen(152.06), 152.10],
    ['roundTo5Sen 666.16667 → 666.20', roundTo5Sen(666.16667), 666.20],
    ['roundTo5Sen 110.00 stays', roundTo5Sen(110.00), 110.00],
    ['trunc2 123.4534 → 123.45', trunc2(123.4534), 123.45],
    ['trunc2 -5.678 → -5.67', trunc2(-5.678), -5.67],
  ];
  for (const [label, got, want] of rc) report(close(got, want, 0.0001), label, [`got ${got} want ${want}`]);
}

// =============================================================================
// Part 3 — OFFICIAL HASiL 2026 worked example (computerised MTD spec, updated
// 1 Jan 2026). Married, spouse working (category 3), 3 children under 18,
// RM5,500/month, EPF 11% (K1 = 605). Expected values straight from the PDF.
// =============================================================================
{
  const base = { maritalStatus:'Married and working spouse',
    childrenDetail:{ under18:{ r100:3 } }, currentRemuneration:5500, epfRate:0.11 };

  let r = calculateMtdFull({ ...base, monthNo:1 });
  report(close(r.estimatedAnnualTaxableIncome,47000.07) && close(r.estimatedPcbCurrentMonth,110.00),
    'SPEC26 Jan  (P 47,000.07 → MTD 110.00)',
    [`P ${r.estimatedAnnualTaxableIncome} MTD ${r.estimatedPcbCurrentMonth}`]);

  r = calculateMtdFull({ ...base, monthNo:2, accumulatedRemuneration:5500, accumulatedEpf:605, accumulatedMtdPaid:110 });
  report(close(r.estimatedAnnualTaxableIncome,47000.00) && close(r.estimatedPcbCurrentMonth,110.00),
    'SPEC26 Feb  (P 47,000.00 → MTD 110.00)',
    [`P ${r.estimatedAnnualTaxableIncome} MTD ${r.estimatedPcbCurrentMonth}`]);

  r = calculateMtdFull({ ...base, monthNo:3, accumulatedRemuneration:11000, accumulatedEpf:1210, accumulatedMtdPaid:220,
    deductions:{ lifestyle:100, parents_medical:200 } });
  report(close(r.tp1Deductions,300) && close(r.estimatedAnnualTaxableIncome,46700.07) && close(r.estimatedPcbCurrentMonth,108.20),
    'SPEC26 Mar  (TP1 300; P 46,700.07 → MTD 108.20)',
    [`LP1 ${r.tp1Deductions} P ${r.estimatedAnnualTaxableIncome} MTD ${r.estimatedPcbCurrentMonth}`]);

  r = calculateMtdFull({ ...base, monthNo:4, accumulatedRemuneration:16500, accumulatedEpf:1815, accumulatedMtdPaid:328.20,
    accumulatedDeductions:300, deductions:{ lifestyle_sports:100, sspn:200 }, addBonus:8250, addEpf:908 });
  report(close(r.estimatedAnnualTaxableIncome,46400.00) && close(r.normalMtd,106.20)
      && close(r.chargeableWithAdditional,54650.00) && close(r.additionalMtd,727.50)
      && close(r.estimatedPcbCurrentMonth,833.70),
    'SPEC26 Apr  (bonus: 106.20 + 727.50 → 833.70)',
    [`P ${r.estimatedAnnualTaxableIncome} normal ${r.normalMtd} PwA ${r.chargeableWithAdditional} add ${r.additionalMtd} payable ${r.estimatedPcbCurrentMonth}`]);
}

// =============================================================================
// Part 4 — import sample rows (per 2026 spec: trunc + round-UP; exact K2 chain).
// Aisyah stepC = 111.42 → 111.45; Daniel 154.28 + 530.04 = 684.32 → 684.35.
// =============================================================================
{
  const { SAMPLE_ROWS, rowToInput } = await import('../client/src/lib/pcbImport.js');
  for (const row of SAMPLE_ROWS) {
    const { input, meta } = rowToInput(row);
    const r = calculateMtdFull(input);
    if (meta.empId === 'E001')
      report(close(r.estimatedPcbCurrentMonth,111.45) && close(r.netSalary,5228.55),
        'SAMPLE Aisyah (PCB 111.45, net 5,228.55)',
        [`PCB ${r.estimatedPcbCurrentMonth} net ${r.netSalary}`]);
    if (meta.empId === 'E002')
      report(close(r.estimatedPcbCurrentMonth,684.35),
        'SAMPLE Daniel (PCB 684.35 = 154.28 + 530.04 → round-up)',
        [`PCB ${r.estimatedPcbCurrentMonth} normal ${r.normalMtd} add ${r.additionalMtd}`]);
  }
}

// =============================================================================
// Part 5 — regression tests for fixed bugs.
// =============================================================================
{
  const { statutoryDeductions, epfContribution } = await import('./lib/statutory.js');
  const { ecp39Csv } = await import('./lib/lhdnFormats.js');

  // Legacy master-record shape must honour spouseWorking (category 3, no S).
  let r = calculateMtdFull({ monthNo:1, maritalStatus:'Married', spouseWorking:true, currentRemuneration:6000, epfRate:0.11 });
  report(r.mtdCategory === 3 && r.spouseRelief === 0,
    'FIX married + working spouse → category 3, no spouse relief',
    [`category ${r.mtdCategory} spouseRelief ${r.spouseRelief}`]);
  r = calculateMtdFull({ monthNo:1, maritalStatus:'Married', spouseWorking:false, currentRemuneration:6000, epfRate:0.11 });
  report(r.mtdCategory === 2 && r.spouseRelief === 4000,
    'FIX married + non-working spouse → category 2, spouse relief 4,000',
    [`category ${r.mtdCategory} spouseRelief ${r.spouseRelief}`]);

  // Zero wage must produce zero statutory contributions (was: top band).
  const z = statutoryDeductions(0);
  report(z.employeeTotal === 0 && z.employerTotal === 0,
    'FIX zero wage → zero EPF/SOCSO/EIS/SKBBK',
    [`employee ${z.employeeTotal} employer ${z.employerTotal}`]);

  // EPF Third Schedule: RM100 brackets above RM5,000 (5,050 → base 5,100).
  const e1 = epfContribution(5050);
  report(e1.employee === 561 && e1.employer === 612,
    'FIX EPF bracket above 5,000 (5,050 → 561 / 612)',
    [`employee ${e1.employee} employer ${e1.employer}`]);
  const e2 = epfContribution(5000);
  report(e2.employee === 550 && e2.employer === 650,
    'EPF at exactly 5,000 unchanged (RM20 bracket, employer 13%)',
    [`employee ${e2.employee} employer ${e2.employer}`]);

  // e-CP39 Total must not re-subtract zakat from an already-net MTD.
  const csv = ecp39Csv([{ name:'T', icPassport:'X', taxNo:'Y', remuneration:12000, mtd:1229.20, mtdAdditional:0, zakat:200 }], { month:1, year:2026 });
  const last = csv.trim().split('\r\n').pop();
  report(last.endsWith(',1229.20'), 'FIX e-CP39 Total equals MTD payable (no zakat double-count)', [last]);

  // Simple engine: a one-off bonus enters the annual estimate once, not ×12.
  // 5,000×12 + 10,000 = 70,000; reliefs self 9,000 + EPF cap 4,000 → P 57,000.
  const b = calculatePcb({ monthNo:6, residentStatus:'Resident', maritalStatus:'Single', grossBasicSalary:5000, epfRate:0.11, additionalRemuneration:10000 });
  report(close(b.estimatedAnnualTaxableIncome, 57000),
    'FIX one-off bonus annualised once (P 57,000, not 167,000)',
    [`P ${b.estimatedAnnualTaxableIncome}`]);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
