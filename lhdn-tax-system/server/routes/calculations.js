import { Router } from 'express';
import PcbCalculation from '../models/PcbCalculation.js';
import { calculateMtdFull } from '../lib/taxEngine.js';
import { loadConfig } from '../lib/configLoader.js';

const router = Router();

// Take only the fields the result sub-schema stores.
const snap = (r) => ({
  mtdCategory: r.mtdCategory, currentGross: r.currentGross, employeeEpf: r.employeeEpf,
  totalAdditional: r.totalAdditional, totalDeductions: r.totalDeductions,
  estimatedAnnualTaxableIncome: r.estimatedAnnualTaxableIncome, taxBand: r.taxBand,
  annualTaxAfterRebate: r.annualTaxAfterRebate, normalMtd: r.normalMtd, additionalMtd: r.additionalMtd,
  estimatedPcbCurrentMonth: r.estimatedPcbCurrentMonth, netSalary: r.netSalary, status: r.status,
});

// GET /api/pcb-calculations?employeeId=&year=
router.get('/', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.employeeId) filter.employeeId = req.query.employeeId;
    if (req.query.year) filter.yearOfAssessment = Number(req.query.year);
    res.json(await PcbCalculation.find(filter).sort({ createdAt: -1 }).limit(200).lean());
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const doc = await PcbCalculation.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Calculation not found' });
    res.json(doc);
  } catch (e) { next(e); }
});

// POST /api/pcb-calculations  { label?, employeeId?, yearOfAssessment?, input, notes? }
// Recomputes the result from input via the engine so the stored snapshot is authoritative.
router.post('/', async (req, res, next) => {
  try {
    const { label, employeeId, yearOfAssessment, input, notes } = req.body || {};
    if (!input) return res.status(400).json({ error: 'input required' });
    const { settings, bands } = await loadConfig();
    const result = snap(calculateMtdFull(input, settings, bands));
    const doc = await PcbCalculation.create({
      label: label || '', employeeId: employeeId || '',
      yearOfAssessment: Number(yearOfAssessment) || settings.yearOfAssessment,
      input, result, notes: notes || '',
    });
    res.status(201).json(doc);
  } catch (e) { next(e); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const update = {};
    ['label', 'notes', 'employeeId', 'yearOfAssessment'].forEach((k) => { if (req.body[k] !== undefined) update[k] = req.body[k]; });
    if (req.body.input) {
      const { settings, bands } = await loadConfig();
      update.input = req.body.input;
      update.result = snap(calculateMtdFull(req.body.input, settings, bands));
    }
    const doc = await PcbCalculation.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ error: 'Calculation not found' });
    res.json(doc);
  } catch (e) { next(e); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const doc = await PcbCalculation.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Calculation not found' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
