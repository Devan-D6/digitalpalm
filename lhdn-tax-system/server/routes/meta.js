import { Router } from 'express';
import Settings from '../models/Settings.js';
import TaxBand from '../models/TaxBand.js';
import Employee from '../models/Employee.js';
import PayrollRecord from '../models/PayrollRecord.js';

const router = Router();

// ---- Settings -------------------------------------------------------------
router.get('/settings', async (req, res, next) => {
  try { res.json(await Settings.getGlobal()); } catch (e) { next(e); }
});

router.put('/settings', async (req, res, next) => {
  try {
    const doc = await Settings.getGlobal();
    const fields = [
      'yearOfAssessment', 'epfEmployeeRate', 'epfReliefCap', 'selfRelief',
      'spouseRelief', 'disabledIndividualRelief', 'disabledSpouseRelief',
      'childReliefPerChild', 'childTertiaryRelief', 'childDisabledRelief', 'childDisabledStudyRelief',
      'nonResidentRate', 'specialSchemeRate', 'taxRebateThreshold', 'taxRebateAmount', 'minPcb',
    ];
    for (const f of fields) if (req.body[f] !== undefined) doc[f] = req.body[f];
    await doc.save();
    res.json(doc);
  } catch (e) { next(e); }
});

// ---- Tax bands ------------------------------------------------------------
router.get('/tax-bands', async (req, res, next) => {
  try { res.json(await TaxBand.find().sort({ lower: 1 })); } catch (e) { next(e); }
});

// Replace the whole band table at once.
router.put('/tax-bands', async (req, res, next) => {
  try {
    const bands = req.body.bands;
    if (!Array.isArray(bands)) return res.status(400).json({ error: 'bands array required' });
    await TaxBand.deleteMany({});
    await TaxBand.insertMany(bands);
    res.json(await TaxBand.find().sort({ lower: 1 }));
  } catch (e) { next(e); }
});

// ---- Dashboard ------------------------------------------------------------
// GET /api/meta/dashboard?year=YYYY
router.get('/dashboard', async (req, res, next) => {
  try {
    const year = Number(req.query.year) || new Date().getFullYear();

    const [activeEmployees, totalEmployees] = await Promise.all([
      Employee.countDocuments({ active: true }),
      Employee.countDocuments({}),
    ]);

    const agg = await PayrollRecord.aggregate([
      { $match: { year } },
      {
        $group: {
          _id: null,
          totalGrossPay: { $sum: '$grossPay' },
          totalEmployeeEpf: { $sum: '$employeeEpf' },
          totalPcb: { $sum: '$estimatedPcbCurrentMonth' },
          totalNetSalary: { $sum: '$netSalary' },
          rowsRequiringPcb: { $sum: { $cond: [{ $gt: ['$estimatedPcbCurrentMonth', 0] }, 1, 0] } },
          recordCount: { $sum: 1 },
        },
      },
    ]);

    const monthly = await PayrollRecord.aggregate([
      { $match: { year } },
      {
        $group: {
          _id: '$monthNo',
          month: { $first: '$month' },
          grossPay: { $sum: '$grossPay' },
          pcb: { $sum: '$estimatedPcbCurrentMonth' },
          epf: { $sum: '$employeeEpf' },
          netSalary: { $sum: '$netSalary' },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    const byBand = await PayrollRecord.aggregate([
      { $match: { year } },
      { $group: { _id: '$taxBand', count: { $sum: 1 }, pcb: { $sum: '$estimatedPcbCurrentMonth' } } },
      { $sort: { _id: 1 } },
    ]);

    const totals = agg[0] || {
      totalGrossPay: 0, totalEmployeeEpf: 0, totalPcb: 0,
      totalNetSalary: 0, rowsRequiringPcb: 0, recordCount: 0,
    };

    res.json({
      year,
      activeEmployees,
      totalEmployees,
      ...totals,
      monthly: monthly.map((m) => ({
        monthNo: m._id, month: m.month, grossPay: m.grossPay,
        pcb: m.pcb, epf: m.epf, netSalary: m.netSalary,
      })),
      byBand: byBand.map((b) => ({ band: b._id, count: b.count, pcb: b.pcb })),
    });
  } catch (e) { next(e); }
});

export default router;
