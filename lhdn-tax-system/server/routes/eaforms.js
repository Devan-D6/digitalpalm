import { Router } from 'express';
import EAForm from '../models/EAForm.js';
import Employee from '../models/Employee.js';
import { aggregateAnnual } from '../lib/annual.js';
import { loadConfig } from '../lib/configLoader.js';

const router = Router();

// GET /api/eaforms?year=YYYY
router.get('/', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.year) filter.yearOfAssessment = Number(req.query.year);
    res.json(await EAForm.find(filter).sort({ employeeId: 1 }).lean());
  } catch (e) { next(e); }
});

// GET /api/eaforms/by-employee/:employeeId?year=YYYY  (null if none saved)
router.get('/by-employee/:employeeId', async (req, res, next) => {
  try {
    const doc = await EAForm.findOne({ employeeId: req.params.employeeId, yearOfAssessment: Number(req.query.year) });
    res.json(doc || null);
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const doc = await EAForm.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'EA form not found' });
    res.json(doc);
  } catch (e) { next(e); }
});

// POST /api/eaforms/generate  { employeeId, year, employer? }
// Builds annual figures from payroll + employee master and upserts a draft EA form.
router.post('/generate', async (req, res, next) => {
  try {
    const { employeeId, year, employer } = req.body || {};
    if (!employeeId || !year) return res.status(400).json({ error: 'employeeId and year required' });
    const emp = await Employee.findOne({ employeeId });
    if (!emp) return res.status(404).json({ error: 'Employee not found' });
    const { rates } = await loadConfig();
    const fig = await aggregateAnnual(employeeId, year, emp, rates);
    const update = {
      employee: emp._id, employeeId, yearOfAssessment: Number(year),
      particulars: {
        name: emp.name, icPassport: emp.icPassport, taxNo: emp.taxNo,
        residentStatus: emp.residentStatus, maritalStatus: emp.maritalStatus, numChildren: emp.children,
      },
      income: { salary: fig.annualGross, grossExcludingArrears: fig.annualGross, totalGross: fig.annualGross },
      mtd: { mtdPaid: fig.pcb },
      contributions: {
        epfEmployee: fig.epfEmployee, epfEmployer: fig.epfEmployer,
        socsoEmployee: fig.socsoEmployee, socsoEmployer: fig.socsoEmployer,
        eisEmployee: fig.eisEmployee, eisEmployer: fig.eisEmployer, skbbkEmployee: fig.skbbk,
      },
    };
    if (employer) update.employer = employer;
    const saved = await EAForm.findOneAndUpdate(
      { employeeId, yearOfAssessment: Number(year) },
      { $set: update },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    res.json(saved);
  } catch (e) { next(e); }
});

// POST /api/eaforms  — save (upsert by employeeId + year)
router.post('/', async (req, res, next) => {
  try {
    const body = req.body || {};
    if (!body.employeeId || !body.yearOfAssessment) return res.status(400).json({ error: 'employeeId and yearOfAssessment required' });
    const saved = await EAForm.findOneAndUpdate(
      { employeeId: body.employeeId, yearOfAssessment: body.yearOfAssessment },
      { $set: body },
      { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true }
    );
    res.status(201).json(saved);
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: 'EA form already exists for this employee/year' });
    next(e);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const doc = await EAForm.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ error: 'EA form not found' });
    res.json(doc);
  } catch (e) { next(e); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const doc = await EAForm.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ error: 'EA form not found' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
