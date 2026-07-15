import { Router } from 'express';
import Employee from '../models/Employee.js';

const router = Router();

// GET /api/employees?active=true
router.get('/', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.active === 'true') filter.active = true;
    if (req.query.active === 'false') filter.active = false;
    const employees = await Employee.find(filter).sort({ employeeId: 1 });
    res.json(employees);
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const emp = await Employee.findById(req.params.id);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });
    res.json(emp);
  } catch (e) { next(e); }
});

router.post('/', async (req, res, next) => {
  try {
    const emp = await Employee.create(req.body);
    res.status(201).json(emp);
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: 'Employee ID already exists' });
    next(e);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const emp = await Employee.findByIdAndUpdate(req.params.id, req.body, {
      new: true, runValidators: true,
    });
    if (!emp) return res.status(404).json({ error: 'Employee not found' });
    res.json(emp);
  } catch (e) { next(e); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const emp = await Employee.findByIdAndDelete(req.params.id);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
