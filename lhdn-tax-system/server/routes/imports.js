import { Router } from 'express';
import ImportBatch from '../models/ImportBatch.js';
import { calculateMtdFull } from '../lib/taxEngine.js';
import { loadConfig } from '../lib/configLoader.js';

const router = Router();
const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

// GET /api/import-batches  — summary list (heavy rows excluded)
router.get('/', async (req, res, next) => {
  try {
    res.json(await ImportBatch.find({}, { rows: 0 }).sort({ createdAt: -1 }).limit(100).lean());
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const doc = await ImportBatch.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Import batch not found' });
    res.json(doc);
  } catch (e) { next(e); }
});

// POST /api/import-batches  { fileName, source, yearOfAssessment, rows:[{ input, empId?, name?, warnings? }], warnings? }
// Recomputes each row's result from its input and stores the batch with totals.
router.post('/', async (req, res, next) => {
  try {
    const { fileName, source, yearOfAssessment, rows, createdBy, warnings } = req.body || {};
    if (!Array.isArray(rows) || !rows.length) return res.status(400).json({ error: 'rows required' });
    if (rows.length > 5000) return res.status(413).json({ error: 'Too many rows (max 5000).' });
    const { settings, bands } = await loadConfig();
    const totals = { gross: 0, epf: 0, pcb: 0, net: 0 };
    const stored = rows.map((row, i) => {
      const input = row.input || {};
      const r = calculateMtdFull(input, settings, bands);
      totals.gross += r.currentGross || 0;
      totals.epf += r.employeeEpf || 0;
      totals.pcb += r.estimatedPcbCurrentMonth || 0;
      totals.net += r.netSalary || 0;
      return {
        rowNo: row.rowNo || i + 1, empId: row.empId || '', name: row.name || input.name || '',
        input, warnings: row.warnings || [],
        result: {
          monthNo: r.monthNo, employeeCategory: r.employeeCategory, currentGross: r.currentGross,
          employeeEpf: r.employeeEpf, estimatedAnnualTaxableIncome: r.estimatedAnnualTaxableIncome,
          taxBand: r.taxBand, estimatedPcbCurrentMonth: r.estimatedPcbCurrentMonth,
          netSalary: r.netSalary, status: r.status,
        },
      };
    });
    Object.keys(totals).forEach((k) => { totals[k] = r2(totals[k]); });
    const doc = await ImportBatch.create({
      fileName: fileName || '', source: source || 'xlsx',
      yearOfAssessment: Number(yearOfAssessment) || settings.yearOfAssessment,
      rowCount: stored.length, status: 'saved', warnings: warnings || [], totals, rows: stored,
      createdBy: createdBy || '',
    });
    // return a summary (don't echo the heavy rows)
    res.status(201).json({ _id: doc._id, fileName: doc.fileName, source: doc.source, rowCount: doc.rowCount, totals: doc.totals, createdAt: doc.createdAt });
  } catch (e) { next(e); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const doc = await ImportBatch.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Import batch not found' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
