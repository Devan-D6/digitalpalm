# LHDN PCB / MTD Tax System — File Manifest

Complete codebase across the three layers. The tax engine is aligned to the **official HASiL computerised MTD specification for 2026** and validated against the specification's worked example to the sen. Includes the persistence layer and the **rates-driven engine + Rate Updates** admin page. Line counts in parentheses.


## HTML — standalone single-file app

- `LHDN_Tax_System_Preview.html` (1757) — Self-contained app — all modules, in-browser 2026-spec engine, opens with no backend

_subtotal: 1757 lines_

## JSX — React (Vite) client

- `client/src/App.jsx` (67) — Shell, routing, titles (incl. Rate Updates)
- `client/src/api.js` (74) — fetch wrapper — calc/EA/CP8D/import + tax-bands + statutory-rate methods
- `client/src/components/Sidebar.jsx` (40) — Nav sidebar (incl. Rate Updates)
- `client/src/format.js` (12) — rm / rm0 / pct helpers
- `client/src/index.css` (227) — Design system (navy + gold) + print
- `client/src/lib/annual.js` (30) — Annual aggregation for EA/CP8D (client mirror) — threads rates
- `client/src/lib/epcbForm.js` (106) — e-PCB form defs: child categories & TP1 groups per 2026 (incl. tourism relief)
- `client/src/lib/pcbImport.js` (282) — Import/export spec: 53 columns (incl. tp1_tourism), row↔input, CSV helpers
- `client/src/lib/statutory.js` (257) — Statutory engine (client mirror) — rates-driven, byte-identical to server
- `client/src/main.jsx` (10) — React entry
- `client/src/pages/CP8D.jsx` (129) — CP8D — generate/save, printable
- `client/src/pages/Calculator.jsx` (257) — PCB Calculator + save/load/delete scenarios
- `client/src/pages/Dashboard.jsx` (95) — Dashboard
- `client/src/pages/EAForm.jsx` (188) — EA Form (C.P.8A) — load/generate/save, printable
- `client/src/pages/Employees.jsx` (167) — Employees CRUD
- `client/src/pages/ImportExport.jsx` (259) — Import/Export (bulk PCB) + save batch + recent
- `client/src/pages/Payroll.jsx` (111) — Payroll & PCB (12-month schedule)
- `client/src/pages/RateUpdates.jsx` (363) — Rate Updates — edit tax bands + reliefs/rebate + versioned EPF/SOCSO/EIS/SKBBK
- `client/src/pages/Settings.jsx` (89) — Settings
- `client/src/pages/Statutory.jsx` (80) — Statutory Tables — reads active rate version
- `client/src/pages/TaxRates.jsx` (111) — Tax Rates (reference view)

_subtotal: 2954 lines_

## DATABASE & API — Express + MongoDB

- `server/config/db.js` (9) — MongoDB connection
- `server/lib/annual.js` (33) — Annual aggregation (EA/CP8D) — threads active rates
- `server/lib/configLoader.js` (28) — loadConfig() → {settings, bands, rates} (active statutory version or defaults)
- `server/lib/statutory.js` (257) — EPF/SOCSO/EIS/SKBBK engine — rates-driven (DEFAULT_RATES, ratesFromConfig)
- `server/lib/taxEngine.js` (501) — PCB/MTD engine — official HASiL 2026 computerised spec (validated vs worked example)
- `server/models/CP8DStatement.js` (66) — cp8dstatements collection
- `server/models/EAForm.js` (81) — eaforms collection
- `server/models/Employee.js` (25) — employees collection
- `server/models/ImportBatch.js` (41) — importbatches collection
- `server/models/PayrollRecord.js` (55) — payrollrecords collection
- `server/models/PcbCalculation.js` (103) — pcbcalculations collection
- `server/models/Settings.js` (33) — settings collection (editable reliefs/rebate; 2026 defaults)
- `server/models/StatutoryRate.js` (86) — statutoryrates collection — effective-dated EPF/SOCSO/EIS/SKBBK versions
- `server/models/TaxBand.js` (14) — taxbands collection (editable tax bands)
- `server/routes/calculations.js` (75) — CRUD /api/pcb-calculations (recomputed server-side)
- `server/routes/cp8d.js` (96) — CRUD + generate /api/cp8d
- `server/routes/eaforms.js` (101) — CRUD + generate /api/eaforms
- `server/routes/employees.js` (53) — CRUD /api/employees
- `server/routes/imports.js` (71) — CRUD /api/import-batches (recomputed server-side)
- `server/routes/meta.js` (111) — /api/meta: dashboard, settings (reliefs incl. child/disabled 2026), tax-bands
- `server/routes/payroll.js` (146) — /api/payroll: calculate, calculate-full, calculate-batch, generate (all use loadConfig)
- `server/routes/rates.js` (83) — Versioned /api/statutory-rates — list/active/create/edit/activate/delete
- `server/scripts/mongo-init.js` (219) — mongosh provisioner — createCollection + $jsonSchema + indexes (all 9)
- `server/seed.js` (177) — Seeds bands, statutory rates, employees, payroll, EA forms, CP8D
- `server/server.js` (47) — Express entry (port 5000) — mounts all 8 routers
- `server/test_engine.mjs` (111) — Engine validation — 19 tests incl. the official 2026 spec worked example

_subtotal: 2622 lines_

## Docs

- `README.md` (231) — Setup, scripts, structure, full API reference + 2026 MTD spec notes
- `DATABASE_SCHEMA.md` (431) — Full schema: 9 collections, fields, indexes, provisioning, effective-dating

_subtotal: 662 lines_


**Total source: ~7995 lines** (excludes node_modules, dist, package-lock).


## The 9 modules → 9 MongoDB collections
| Module | Collection | Persistence |
|---|---|---|
| Employees | `employees` | CRUD |
| Payroll & PCB | `payrollrecords` | generate + CRUD |
| PCB Calculator | `pcbcalculations` | save / load / delete |
| Import / Export | `importbatches` | save batch + recent |
| EA Form (C.P.8A) | `eaforms` | load / generate / save |
| CP8D | `cp8dstatements` | generate / save |
| Tax Rates | `taxbands` | editable (Rate Updates) |
| Statutory Tables | `statutoryrates` | editable, effective-dated (Rate Updates) |
| Settings | `settings` | editable (Rate Updates) |


## 2026 MTD specification alignment
The engine implements the official HASiL *Amendment to Specification for MTD Calculations Using Computerized Calculation for 2026* (updated 1 Jan 2026) and reproduces the spec's worked example exactly (19 regression tests in `server/test_engine.mjs`):

- **Rounding**: calculations truncated to 2 decimals; MTD rounded **UP** to the next 5 sen (287.02 → 287.05; 152.06 → 152.10).
- **RM10 rule** applied per component (normal / additional) before zakat; zakat can drive the normal component negative to offset the additional; net-after-zakat below RM10 is still deducted.
- **Exact K2 chain** for the EPF relief projection, and the Step 1[C]/[E] → Step 3 → Step 4 chain for additional remuneration (bonus months).
- **REP / Knowledge Worker**: 15% of chargeable income with full reliefs + RM400/800 rebate at P ≤ 35,000; **C-Suite**: 15%, no rebate; **Non-resident**: flat 30% of remuneration.
- **2026 reliefs**: disabled individual 7,000; disabled spouse 6,000; disabled child 8,000 (16,000 if in tertiary education).
- **TP1 (1/2026)**: new tourist-attraction / cultural-programme admission relief (1,000); learning-disability item raised to 10,000; childcare 3,000 for children ≤6 (daycare/transit ≤12); vaccination = all NPRA-approved vaccines; EV item extended to waste grinders & home CCTV.

The bulk-import template is now **53 columns** (new `tp1_tourism`).


## Rate Updates — one place to revise rates when the government changes them
A single admin page (`pages/RateUpdates.jsx`) edits three things, and the **engine reads all of them** via `loadConfig()`:

1. **Tax bands** (resident progressive) — `PUT /api/meta/tax-bands`. Applies immediately.
2. **Reliefs & rebate** (self/spouse/child incl. disabled-child values, EPF+life cap, non-resident rate, rebate) — `PUT /api/meta/settings`. Applies immediately.
3. **Statutory rates** (EPF / SOCSO / EIS / SKBBK) — **effective-dated versions** via `/api/statutory-rates`. The calculator uses the **active** version; a gazette change is saved as a new version effective from a date.

```
GET    /api/statutory-rates           all versions (newest effective first)
GET    /api/statutory-rates/active    version currently driving calculations
POST   /api/statutory-rates           new version {effectiveFrom, epf, socso, eis, skbbk, ..., makeActive?}
PUT    /api/statutory-rates/:id       edit a version in place
POST   /api/statutory-rates/:id/activate
DELETE /api/statutory-rates/:id
```
**Statutory defaults are byte-identical to the gazetted figures in force** (spot-checks 10/10). SKBBK remains flagged provisional and is **effective from the June 2026 salary** — the engine returns zero for Jan–May 2026, so those payslips show no SKBBK and annual EA/CP8D figures count only the 7 in-force months of YA2026. The start month follows the `skbbk.effectiveFrom` date on the Rate Updates page.


## Run
```bash
cd server && npm install && cp .env.example .env
npm run db:init && npm run seed && npm start    # http://localhost:5000
cd client && npm install && npm run dev          # http://localhost:5173
# No backend? Open LHDN_Tax_System_Preview.html
```