import { Router } from 'express';
import StatutoryRate from '../models/StatutoryRate.js';

const router = Router();

// Fields a client may set on a statutory rate version.
const RATE_FIELDS = ['effectiveFrom', 'wageCeiling', 'epf', 'socso', 'eis', 'skbbk', 'source', 'notes'];
const pickRate = (body) => {
  const out = {};
  for (const f of RATE_FIELDS) if (body[f] !== undefined) out[f] = body[f];
  return out;
};

// GET /api/statutory-rates  — all versions, newest effective first
router.get('/', async (req, res, next) => {
  try {
    res.json(await StatutoryRate.find({ key: 'current' }).sort({ effectiveFrom: -1, updatedAt: -1 }).lean());
  } catch (e) { next(e); }
});

// GET /api/statutory-rates/active  — the version currently driving calculations
router.get('/active', async (req, res, next) => {
  try {
    const doc = await StatutoryRate.findOne({ key: 'current', active: true }).sort({ effectiveFrom: -1 });
    if (doc) return res.json(doc);
    // none yet — materialise defaults so the editor has something to show
    res.json(await StatutoryRate.create({ key: 'current' }));
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const doc = await StatutoryRate.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Rate version not found' });
    res.json(doc);
  } catch (e) { next(e); }
});

// POST /api/statutory-rates  — create a new version. makeActive (default true)
// supersedes the current one (gazette change effective from a date).
router.post('/', async (req, res, next) => {
  try {
    const body = req.body || {};
    const makeActive = body.makeActive !== false;
    const doc = await StatutoryRate.create({ key: 'current', active: makeActive, ...pickRate(body) });
    if (makeActive) await StatutoryRate.updateMany({ key: 'current', _id: { $ne: doc._id } }, { active: false });
    res.status(201).json(doc);
  } catch (e) { next(e); }
});

// PUT /api/statutory-rates/:id  — edit a version in place
router.put('/:id', async (req, res, next) => {
  try {
    const doc = await StatutoryRate.findByIdAndUpdate(req.params.id, pickRate(req.body), { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ error: 'Rate version not found' });
    res.json(doc);
  } catch (e) { next(e); }
});

// POST /api/statutory-rates/:id/activate  — make this the active version
router.post('/:id/activate', async (req, res, next) => {
  try {
    const doc = await StatutoryRate.findByIdAndUpdate(req.params.id, { active: true }, { new: true });
    if (!doc) return res.status(404).json({ error: 'Rate version not found' });
    await StatutoryRate.updateMany({ key: 'current', _id: { $ne: doc._id } }, { active: false });
    res.json(doc);
  } catch (e) { next(e); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const doc = await StatutoryRate.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Rate version not found' });
    // if we removed the active one, promote the most recent remaining version
    if (doc.active) {
      const next_ = await StatutoryRate.findOne({ key: 'current' }).sort({ effectiveFrom: -1 });
      if (next_) { next_.active = true; await next_.save(); }
    }
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
