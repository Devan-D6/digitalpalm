import { Router } from 'express';
import Employee from '../models/Employee.js';
import PayrollRecord from '../models/PayrollRecord.js';
import { calculatePcb, generateSchedule, calculateMtdFull, round2 } from '../lib/taxEngine.js';
import { loadConfig } from '../lib/configLoader.js';
import { pcbCalcDetail, pcbCalcText, pcbFileName, ecp39Csv } from '../lib/lhdnFormats.js';

const router = Router();
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

// GET /api/payroll/pcb-file/:employeeId?year=&month=&format=txt|json
// Per-employee PCB (MTD) calculation detail — the working sheet / PCB II data.
router.get('/pcb-file/:employeeId', async (req, res, next) => {
  try {
    const emp = await Employee.findOne({ employeeId: req.params.employeeId });
    if (!emp) return res.status(404).json({ error: 'Employee not found' });
    const year = Number(req.query.year) || new Date().getUTCFullYear();
    const month = Number(req.query.month) || 1;
    const { settings, bands } = await loadConfig();
    const monthlyGross = (emp.basicSalary || 0) + (emp.fixedAllowance || 0);
    const monthlyEpf = round2(monthlyGross * (emp.epfRate || 0));
    const mtdInput = (m, X) => ({
      monthNo: m, employeeCategory: emp.residentStatus,
      maritalStatus: emp.maritalStatus, spouseWorking: emp.spouseWorking, children: emp.children,
      disabledIndividual: emp.disabledIndividual, disabledSpouse: emp.disabledSpouse,
      currentRemuneration: monthlyGross, epfRate: emp.epfRate,
      accumulatedRemuneration: monthlyGross * (m - 1),
      accumulatedEpf: round2(monthlyEpf * (m - 1)),
      accumulatedMtdPaid: X,
    });
    // X (MTD already paid YTD): prefer the saved payroll schedule; otherwise
    // simulate the preceding months so the deduction stays level.
    const prior = await PayrollRecord.find(
      { employeeId: emp.employeeId, year, monthNo: { $lt: month } }
    ).lean();
    let accumulatedMtdPaid = prior.reduce((a, r) => a + (r.estimatedPcbCurrentMonth || 0), 0);
    if (!prior.length && month > 1) {
      let X = 0;
      for (let m = 1; m < month; m++) X += calculateMtdFull(mtdInput(m, X), settings, bands).estimatedPcbCurrentMonth || 0;
      accumulatedMtdPaid = round2(X);
    }
    const result = calculateMtdFull(mtdInput(month, accumulatedMtdPaid), settings, bands);
    const detail = pcbCalcDetail(emp, result, { year, month });
    if (String(req.query.format).toLowerCase() === 'json') return res.json(detail);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${pcbFileName(emp, year, month)}"`);
    res.send(pcbCalcText(detail));
  } catch (e) { next(e); }
});

// GET /api/payroll/ecp39?year=&month=  → e-CP39 / e-PCB bulk CSV for all actives.
router.get('/ecp39', async (req, res, next) => {
  try {
    const year = Number(req.query.year) || new Date().getUTCFullYear();
    const month = Number(req.query.month) || 1;
    const { settings, bands } = await loadConfig();
    const emps = await Employee.find({ active: true }).sort({ employeeId: 1 });
    const rows = [];
    for (const emp of emps) {
      const rec = await PayrollRecord.findOne({ employeeId: emp.employeeId, year, monthNo: month }).lean();
      const monthlyGross = (emp.basicSalary || 0) + (emp.fixedAllowance || 0);
      const r = rec || calculatePcb({
        monthNo: month, residentStatus: emp.residentStatus, maritalStatus: emp.maritalStatus,
        spouseWorking: emp.spouseWorking, children: emp.children, grossBasicSalary: emp.basicSalary || 0,
        fixedAllowance: emp.fixedAllowance, epfRate: emp.epfRate,
      }, settings, bands);
      rows.push({ name: emp.name, icPassport: emp.icPassport, taxNo: emp.taxNo,
        remuneration: r.grossPay ?? monthlyGross, mtd: r.estimatedPcbCurrentMonth || 0,
        mtdAdditional: r.additionalMtd || 0, zakat: r.zakatCurrentMonth || 0 });
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="eCP39_${year}-${String(month).padStart(2,'0')}.csv"`);
    res.send(ecp39Csv(rows, { month, year }));
  } catch (e) { next(e); }
});

// POST /api/payroll/calculate — live single-month calculation (no save).
router.post('/calculate', async (req, res, next) => {
  try {
    const { settings, bands } = await loadConfig();
    const result = calculatePcb(req.body, settings, bands);
    res.json(result);
  } catch (e) { next(e); }
});

// POST /api/payroll/calculate-full — full e-PCB style calculation (no save).
router.post('/calculate-full', async (req, res, next) => {
  try {
    const { settings, bands } = await loadConfig();
    const result = calculateMtdFull(req.body, settings, bands);
    res.json(result);
  } catch (e) { next(e); }
});

// Bulk calculate: body { inputs: [ ...calculateMtdFull input objects ] }
// Returns { results: [...] } in the same order. Used by the Import / Export page.
router.post('/calculate-batch', async (req, res, next) => {
  try {
    const inputs = Array.isArray(req.body?.inputs) ? req.body.inputs : [];
    if (inputs.length > 5000) return res.status(413).json({ error: 'Too many rows (max 5000).' });
    const { settings, bands } = await loadConfig();
    const results = inputs.map((inp) => calculateMtdFull(inp, settings, bands));
    res.json({ results, count: results.length });
  } catch (e) { next(e); }
});

// Build the per-month constant inputs from an employee document.
function monthlyInputFromEmployee(emp, extra = {}) {
  return {
    residentStatus: emp.residentStatus,
    maritalStatus: emp.maritalStatus,
    spouseWorking: emp.spouseWorking,
    children: emp.children,
    disabledIndividual: emp.disabledIndividual,
    disabledSpouse: emp.disabledSpouse,
    grossBasicSalary: extra.grossBasicSalary ?? emp.basicSalary ?? 0,
    fixedAllowance: emp.fixedAllowance,
    epfRate: emp.epfRate,
    otherDeduction: emp.otherMonthlyDeduction,
    additionalRemuneration: 0,
    zakatCurrentMonth: 0,
  };
}

async function upsertSchedule(emp, year, monthly, overrides, settings, bands) {
  const rows = generateSchedule(monthly, settings, bands, overrides);
  const ops = rows.map((row) => ({
    updateOne: {
      filter: { employeeId: emp.employeeId, year, monthNo: row.monthNo },
      update: {
        $set: {
          ...row,
          employee: emp._id,
          employeeId: emp.employeeId,
          employeeName: emp.name,
          year,
          month: row.month || MONTHS[row.monthNo - 1],
          residentStatus: emp.residentStatus,
          maritalStatus: emp.maritalStatus,
          spouseWorking: emp.spouseWorking,
          children: emp.children,
        },
      },
      upsert: true,
    },
  }));
  if (ops.length) await PayrollRecord.bulkWrite(ops);
  return rows;
}

// POST /api/payroll/generate — generate & save a 12-month schedule for ONE employee.
// body: { employeeId, year, basicSalary?, overrides? }
router.post('/generate', async (req, res, next) => {
  try {
    const { employeeId, year = new Date().getFullYear(), basicSalary, overrides = {} } = req.body;
    const emp = await Employee.findOne({ employeeId });
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const { settings, bands } = await loadConfig();
    const monthly = monthlyInputFromEmployee(emp, { grossBasicSalary: basicSalary });
    const rows = await upsertSchedule(emp, Number(year), monthly, overrides, settings, bands);
    res.json({ employeeId, year: Number(year), months: rows.length, rows });
  } catch (e) { next(e); }
});

// POST /api/payroll/generate-all — generate schedules for all active employees.
// body: { year }
router.post('/generate-all', async (req, res, next) => {
  try {
    const year = Number(req.body.year) || new Date().getFullYear();
    const { settings, bands } = await loadConfig();
    const employees = await Employee.find({ active: true });
    let count = 0;
    for (const emp of employees) {
      const monthly = monthlyInputFromEmployee(emp);
      await upsertSchedule(emp, year, monthly, {}, settings, bands);
      count++;
    }
    res.json({ ok: true, year, employeesProcessed: count });
  } catch (e) { next(e); }
});

// GET /api/payroll?year=&employeeId=
router.get('/', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.year) filter.year = Number(req.query.year);
    if (req.query.employeeId) filter.employeeId = req.query.employeeId;
    const rows = await PayrollRecord.find(filter).sort({ employeeId: 1, monthNo: 1 });
    res.json(rows);
  } catch (e) { next(e); }
});

// DELETE /api/payroll?year=&employeeId=  (bulk clear)
router.delete('/', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.year) filter.year = Number(req.query.year);
    if (req.query.employeeId) filter.employeeId = req.query.employeeId;
    const result = await PayrollRecord.deleteMany(filter);
    res.json({ ok: true, deleted: result.deletedCount });
  } catch (e) { next(e); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const rec = await PayrollRecord.findByIdAndDelete(req.params.id);
    if (!rec) return res.status(404).json({ error: 'Record not found' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
