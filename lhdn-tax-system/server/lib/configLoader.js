import Settings from '../models/Settings.js';
import TaxBand from '../models/TaxBand.js';
import StatutoryRate from '../models/StatutoryRate.js';
import { DEFAULT_TAX_BANDS, DEFAULT_SETTINGS } from './taxEngine.js';
import { ratesFromConfig, DEFAULT_RATES } from './statutory.js';

// Returns { settings, bands, rates } in the shape the tax + statutory engines
// expect, falling back to built-in defaults if the database has not been seeded
// yet. `rates` resolves the active statutory rate version (statutoryrates) so a
// gazetted change made in the Rate Updates screen flows through every calculation.
export async function loadConfig(asOf) {
  const statFilter = { key: 'current', active: true };
  if (asOf) statFilter.effectiveFrom = { $lte: new Date(asOf) };

  const [settingsDoc, bandDocs, statDoc] = await Promise.all([
    Settings.getGlobal().catch(() => null),
    TaxBand.find().sort({ lower: 1 }).lean().catch(() => []),
    StatutoryRate.findOne(statFilter).sort({ effectiveFrom: -1 }).lean().catch(() => null),
  ]);

  const settings = settingsDoc ? settingsDoc.toObject() : { ...DEFAULT_SETTINGS };
  const bands = bandDocs && bandDocs.length
    ? bandDocs.map((b) => ({ code: b.code, lower: b.lower, upper: b.upper, base: b.base, rate: b.rate }))
    : DEFAULT_TAX_BANDS;
  const rates = statDoc ? ratesFromConfig(statDoc) : DEFAULT_RATES;

  return { settings, bands, rates };
}
