import { Router } from 'express';
import CP8DStatement from '../models/CP8DStatement.js';
import Employee from '../models/Employee.js';
import { aggregateAnnual } from '../lib/annual.js';
import { loadConfig } from '../lib/configLoader.js';
import {
  cp8dEmployeesTxt, cp8dEmployerTxt, cp8dCsv,
  cp8dEmployeeFileName, cp8dEmployerFileName,
} from '../lib/lhdnFormats.js';

const router = Router();
const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

// Map a stored CP8D statement's rows to the flat shape lhdnFormats expects.
function toCp8dInputs(doc, year) {
  return (doc.rows || []).map((r) => ({
    year,
    name: r.name, taxNo: r.taxNo, icPassport: r.icPassport,
    maritalStatus: r.maritalStatus || (String(r.category || '').includes('Married') ? 'Married and working spouse' : 'Single'),
    spouseWorking: r.spouseWorking,
    taxBorneByEmployer: r.taxBorneByEmployer,
    endDate: r.endDate, resignDate: r.resignDate, cp8dStatusCode: r.cp8dStatusCode,
    isManagement: r.isManagement, deceased: r.deceased, leftMalaysia: r.leftMalaysia,
    numChildren: r.numChildren ?? r.children ?? 0,
    childRelief: r.childRelief ?? 0,
    grossRemuneration: r.grossRemuneration, bik: r.bik, vola: r.vola, esos: r.esos,
    taxExemptAllowances: r.taxExemptAllowances,
    tp1Relief: r.tp1Relief, tp1Zakat: r.tp1Zakat,
    epf: r.epfEmployee ?? r.epf, zakatViaSalary: r.zakat ?? r.zakatViaSalary,
    mtd: r.mtd, cp38: r.cp38,
    medicalInsurance: r.medicalInsurance, socso: r.socsoEmployee ?? r.socso,
  }));
}

// GET /api/cp8d/:id/export?format=txt|csv|employer  → download the LHDN file.
router.get('/:id/export', async (req, res, next) => {
  try {
    const doc = await CP8DStatement.findById(req.params.id).lean();
    if (!doc) return res.status(404).json({ error: 'CP8D not found' });
    const year = doc.yearOfAssessment;
    const employer = doc.employer || {};
    const format = String(req.query.format || 'txt').toLowerCase();
    const inputs = toCp8dInputs(doc, year);
    if (format === 'employer') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${cp8dEmployerFileName(employer, year)}"`);
      return res.send(cp8dEmployerTxt(employer, year));
    }
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="CP8D_${year}.csv"`);
      return res.send(cp8dCsv(inputs));
    }
    // default: the pipe-delimited employees txt for e-Data Praisi / e-CP8D.
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${cp8dEmployeeFileName(employer, year)}"`);
    return res.send(cp8dEmployeesTxt(inputs));
  } catch (e) { next(e); }
});

// GET /api/cp8d?year=YYYY
router.get('/', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.year) filter.yearOfAssessment = Number(req.query.year);
    res.json(await CP8DStatement.find(filter).sort({ yearOfAssessment: -1, createdAt: -1 }).lean());
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const doc = await CP8DStatement.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'CP8D not found' });
    res.json(doc);
  } catch (e) { next(e); }
});

// POST /api/cp8d/generate  { year, employer? }
// Aggregates every active employee's payroll for the year and upserts the draft CP8D.
router.post('/generate', async (req, res, next) => {
  try {
    const { year, employer } = req.body || {};
    if (!year) return res.status(400).json({ error: 'year required' });
    const yr = Number(year);
    const { settings, rates } = await loadConfig();
    const emps = await Employee.find({ active: true }).sort({ employeeId: 1 });
    const rows = [];
    for (const emp of emps) {
      const fig = await aggregateAnnual(emp.employeeId, yr, emp, rates);
      if (fig.months === 0) continue;
      rows.push({
        no: rows.length + 1, employee: emp._id, employeeId: emp.employeeId, name: emp.name,
        taxNo: emp.taxNo, icPassport: emp.icPassport,
        category: `${emp.residentStatus}${emp.maritalStatus === 'Married' ? ', Married' : ''}`,
        // Fuller fields for the CP8D txt/CSV export (Pin. 2023):
        maritalStatus: emp.maritalStatus, spouseWorking: emp.spouseWorking,
        numChildren: emp.children || 0, childRelief: (emp.children || 0) * (Number(settings.childReliefPerChild) || 2000),
        taxBorneByEmployer: !!emp.taxBorneByEmployer,
        endDate: emp.endDate || emp.resignDate || null,
        cp8dStatusCode: emp.cp8dStatusCode, isManagement: emp.isManagement || emp.director,
        deceased: emp.deceased, leftMalaysia: emp.leftMalaysia,
        bik: 0, vola: 0, esos: 0, taxExemptAllowances: 0, tp1Relief: 0, tp1Zakat: 0, cp38: 0, medicalInsurance: 0,
        grossRemuneration: fig.annualGross, epfEmployee: fig.epfEmployee, socsoEmployee: fig.socsoEmployee,
        eisEmployee: fig.eisEmployee, skbbk: fig.skbbk, mtd: fig.pcb, zakat: 0, totalRemuneration: fig.annualGross,
      });
    }
    const sum = (k) => r2(rows.reduce((a, x) => a + (x[k] || 0), 0));
    const update = {
      yearOfAssessment: yr, employeeCount: rows.length, rows,
      totals: {
        grossRemuneration: sum('grossRemuneration'), epf: sum('epfEmployee'), socso: sum('socsoEmployee'),
        eis: sum('eisEmployee'), skbbk: sum('skbbk'), mtd: sum('mtd'), zakat: 0,
      },
    };
    if (employer) update.employer = employer;
    const saved = await CP8DStatement.findOneAndUpdate(
      { yearOfAssessment: yr, status: 'draft' },
      { $set: update },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    res.json(saved);
  } catch (e) { next(e); }
});

// POST /api/cp8d — save (upsert by year + status)
router.post('/', async (req, res, next) => {
  try {
    const body = req.body || {};
    if (!body.yearOfAssessment) return res.status(400).json({ error: 'yearOfAssessment required' });
    const saved = await CP8DStatement.findOneAndUpdate(
      { yearOfAssessment: body.yearOfAssessment, status: body.status || 'draft' },
      { $set: body },
      { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true }
    );
    res.status(201).json(saved);
  } catch (e) { next(e); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const doc = await CP8DStatement.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ error: 'CP8D not found' });
    res.json(doc);
  } catch (e) { next(e); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const doc = await CP8DStatement.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ error: 'CP8D not found' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
