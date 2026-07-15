# LHDN Tax System — PCB / MTD Dashboard

A full-stack **employee monthly tax deduction (PCB / MTD)** dashboard for Malaysian
payroll, built with **React (Vite)** on the front end and **Express + MongoDB
(Mongoose)** on the back end. The calculation engine is reconstructed from the
source workbook `LHDN_Employee_Tax_Calculation_System.xlsx` and reproduces its
figures exactly.

> **Estimator only.** This tool estimates PCB for planning and review. Final
> statutory figures must always be confirmed against **HASiL e-PCB / e-CP39**
> before submission.

---

## Quick look (no install)

Open **`LHDN_Tax_System_Preview.html`** in any browser. It runs the entire UI
in-memory with the three sample employees — no Node or MongoDB required — and is
the fastest way to see the dashboard, calculator, payroll schedule and settings.

---

## Stack

| Layer    | Technology                                   |
| -------- | -------------------------------------------- |
| Frontend | React 18, Vite, Recharts                     |
| Backend  | Node.js, Express, Mongoose                   |
| Database | MongoDB                                       |
| Engine   | Pure-function PCB/MTD module (no framework)  |

## Project structure

```
lhdn-tax-system/
├── server/                  Express + MongoDB API
│   ├── lib/taxEngine.js      PCB/MTD calculation engine (pure functions)
│   ├── lib/statutory.js      EPF / SOCSO / SKBBK / EIS contribution engine
│   ├── lib/configLoader.js   loads settings + tax bands (DB or defaults)
│   ├── models/               Employee, PayrollRecord, TaxBand, Settings, PcbCalculation, ImportBatch, EAForm, CP8DStatement, StatutoryRate
│   ├── routes/               employees, payroll, meta, eaforms, cp8d, pcb-calculations (calculations.js), import-batches (imports.js)
│   ├── config/db.js          Mongo connection
│   ├── scripts/mongo-init.js mongosh provisioner — creates every collection with $jsonSchema validators + indexes
│   ├── seed.js               seeds bands, statutory rates, sample employees, payroll, EA forms & CP8D
│   ├── test_engine.mjs       validation test (7 cases vs the workbook)
│   └── server.js             app entry (port 5000)
├── client/                  React (Vite) front end
│   ├── src/pages/            Dashboard, Employees, Payroll, Calculator, EAForm, CP8D, TaxRates, Statutory, Settings
│   ├── src/components/       Sidebar
│   ├── src/lib/              statutory engine + annual (EA / CP8D) aggregation
│   ├── src/api.js            fetch wrapper
│   └── src/index.css         design system (navy + gold)
└── LHDN_Tax_System_Preview.html   self-contained, no-backend preview
```

## Prerequisites

- **Node.js** 18+ and npm
- **MongoDB** running locally (default `mongodb://127.0.0.1:27017`) or a connection string

## Setup

### 1. Backend

```bash
cd server
npm install
cp .env.example .env          # adjust MONGODB_URI / PORT if needed
# optional: provision collections with validators + indexes directly in MongoDB
mongosh "$MONGODB_URI" scripts/mongo-init.js
npm run seed                  # seeds bands, statutory rates, employees, payroll, EA forms & CP8D
npm start                     # API on http://localhost:5000
```

Useful scripts:

- `npm run dev` — start with file watching
- `npm run seed` — reset and re-seed the database (also creates EA forms, a CP8D and statutory-rate config)
- `npm run test:engine` — run the calculation validation test
- `mongosh "<uri>" scripts/mongo-init.js` — create/refresh all collections, `$jsonSchema` validators and indexes (idempotent)

### 2. Frontend

```bash
cd client
npm install
npm run dev                   # app on http://localhost:5173
```

The Vite dev server proxies `/api` to the backend on port 5000, so no extra
configuration is needed. To point at a different API, set `VITE_API_URL` (see
`client/.env.example`).

## Features

- **Dashboard** — active employees, annual gross, EPF, estimated PCB and net,
  a stacked monthly breakdown chart, and distribution by tax band.
- **Employees** — full statutory master record (residency, marital status,
  spouse working, children, disabled reliefs, EPF rate, salary, allowances).
- **Payroll & PCB** — generate the proper 12-month MTD schedule for every active
  employee and review monthly gross / EPF / PCB / net with band and status.
- **PCB Calculator** — a comprehensive e-PCB Plus / TP1 style calculator that
  mirrors the official HASiL input set: employee particulars (with the five
  employee categories — Resident, Non-Resident, REP, Knowledge Worker (IRDA) and
  C-Suite — and the four marital statuses that map to MTD categories 1/2/3),
  children by relief
  category (100% / 50% qualification rates), accumulated prior-month figures
  (Y / K / MTD paid / zakat), current-month remuneration plus BIK & VOLA,
  additional remuneration (bonus, arrears, commissions, gratuity, etc.), all 16
  TP1 deduction groups with per-item and group caps, and the zakat / departure
  levy rebates. Returns the full relief, chargeable-income, rebate, normal-MTD,
  additional-MTD and net-salary breakdown. Additional remuneration uses the
  standard difference method (tax on chargeable income with vs without the
  additional payment). The estimated result can be **downloaded as a PDF**
  (formatted A4 working sheet) from the result panel — in both the React
  client (jsPDF dependency) and the standalone HTML preview (jsPDF via CDN).
- **EA Form (C.P.8A)** — per-employee annual statement of remuneration for the
  year of assessment, bilingual (Bahasa Melayu / English) and printable. Gross,
  EPF, SOCSO, EIS and PCB are aggregated from the generated payroll records.
- **CP8D** — statement of remuneration for *all* employees (filed together with
  Form E), bilingual, with a totals row and print support.
- **Tax Rates** — resident progressive bands and the statutory relief table.
- **Statutory Tables** — reference schedules for EPF / KWSP (rate by category +
  sample amounts), SOCSO / PERKESO (Category 1 & 2 by wage band), SOCSO
  Lindung 24 Jam / SKBBK (employee contribution by band, phased) and EIS / SIP,
  all on the RM6,000 wage ceiling and the band-midpoint + 5-sen method. **SKBBK
  begins with the June 2026 salary**, so it is not deducted on Jan–May 2026
  payslips or counted in those months' totals; the start month is the SKBBK
  `effectiveFrom` date on the Rate Updates page.
- **Settings** — editable reliefs, rates and year of assessment.
- **Rate Updates** — one admin screen to revise the figures the calculations use
  when the government changes a rate: resident **tax bands**, **reliefs & rebate**,
  and the **statutory rates** (EPF / SOCSO / EIS / SKBBK). Statutory rates are kept
  as **effective-dated versions** and the engine reads the active one, so a gazette
  change is entered as a new version effective from a date without touching code.

## API reference

| Method | Endpoint                       | Purpose                                   |
| ------ | ------------------------------ | ----------------------------------------- |
| GET    | `/api/health`                  | health check                              |
| GET    | `/api/employees`               | list employees (`?active=true`)           |
| POST   | `/api/employees`               | create employee                           |
| PUT    | `/api/employees/:id`           | update employee                           |
| DELETE | `/api/employees/:id`           | delete employee                           |
| POST   | `/api/payroll/calculate`       | live single-month calculation (no save)   |
| POST   | `/api/payroll/generate`        | generate & save a 12-month schedule (one) |
| POST   | `/api/payroll/generate-all`    | generate for all active employees         |
| GET    | `/api/payroll`                 | list records (`?year=&employeeId=`)       |
| DELETE | `/api/payroll`                 | bulk clear (`?year=&employeeId=`)         |
| GET    | `/api/meta/dashboard`          | dashboard aggregations (`?year=`)         |
| GET/PUT| `/api/meta/settings`           | read / update settings                    |
| GET/PUT| `/api/meta/tax-bands`          | read / update tax bands                   |

## Calculation notes

- **Gross pay** = basic + fixed allowance + additional remuneration.
- **Employee EPF** is the actual monthly contribution = EPF rate × monthly wages
  (default 11%), **uncapped**. The RM 4,000 figure is the income-tax *relief*
  limit, not a deduction cap — so a higher earner still has 11% deducted from pay
  each month while only RM 4,000 of it counts as relief.
- **Reliefs (annual, YA 2026):** self 9,000; spouse 4,000 (married & spouse not
  working); 2,000 per child (18+ tertiary 8,000; disabled child 8,000; disabled
  child in tertiary 16,000); disabled individual 7,000; disabled spouse 6,000;
  EPF capped at 4,000. All configurable in Settings / Rate Updates.
- **Residents** are taxed on chargeable income using the progressive bands and
  receive the rebate when chargeable income is at or below the threshold
  (doubled if a spouse relief is claimed). **Non-residents** pay a flat 30% of
  gross income (reliefs and rebate do not apply; a band is shown for reference).
- **Monthly PCB** spreads the remaining annual tax across the remaining months
  of the year, offsets zakat, and follows the official rounding rules: values are
  **truncated to 2 decimals** (subsequent figures omitted) and the MTD amount is
  then **rounded UP to the next 5 sen** (e.g. 7,994 ÷ 12 = 666.1667 → 666.16 →
  **666.20**; 287.02 → 287.05; 152.06 → 152.10). An MTD below RM10 is not
  deducted — the RM10 rule applies separately to the normal and the additional-
  remuneration components, before zakat — but a net amount that only falls below
  RM10 *because of* zakat is still deducted.

### 2026 computerised MTD specification

The full e-PCB engine (`calculateMtdFull`) implements the official HASiL
*Amendment to Specification for MTD Calculations Using Computerized Calculation
for 2026* (updated 1 Jan 2026) and reproduces the specification's worked example
to the sen (validated in `test_engine.mjs`), including:

- the exact **K2 chain** — `K2 = min(trunc2((4,000 − K − K1) / n), K1)` for
  normal remuneration and `K2' = min(trunc2((4,000 − K − K1 − Kt) / n), K1)`
  when additional remuneration is present;
- the **additional-remuneration steps** (Step 1[C]/[E] → Step 3 → Step 4), so a
  bonus month produces the spec's normal + additional split exactly;
- **REP / Knowledge Worker (IRDA)** at 15% of chargeable income *with* full
  reliefs and the RM400/800 rebate when P ≤ 35,000; **C-Suite** at 15% with no
  rebate; **non-residents** at a flat 30% of remuneration with no reliefs;
- the **TP1 (1/2026)** relief list: new tourist-attraction / cultural-programme
  admission relief (1,000); learning-disability diagnosis & intervention raised
  to 10,000; childcare 3,000 extended to daycare / transit centres for children
  ≤12; vaccination covering all NPRA-approved vaccines; the EV item extended to
  food-waste grinders and home CCTV; life insurance covering children.

Reference: hasil.gov.my — *spesifikasi-kaedah-pengiraan-berkomputer-pcb-2026.pdf*.

### Proper accumulation vs the workbook

The source workbook leaves *"Previous PCB Paid YTD"* at 0 for every month, which
makes the monthly PCB appear to climb through the year. The engine's
`generateSchedule()` **accumulates** previous PCB paid — the correct MTD
behaviour — so the monthly deduction stays level (e.g. sample E001 is a flat
RM 68/month, RM 816 for the year). The single-month calculator still accepts a
manual *Previous PCB Paid YTD* input if you need to reproduce a specific month.

## Reference

- HASiL employer PCB payment: https://www.hasil.gov.my/majikan/pembayaran-pcb/
- e-PCB Plus / e-CP39: https://calcpcb.hasil.gov.my/
- Individual tax rates: HASiL — Individual → Tax Rate

## API endpoints

Existing:
- `GET/POST/PUT/DELETE /api/employees`
- `POST /api/payroll/calculate` · `/calculate-full` · `/calculate-batch` · `/generate` · `GET /api/payroll` · `DELETE /api/payroll`
- `GET/PUT /api/meta/settings` · `GET/PUT /api/meta/tax-bands` · `GET /api/meta/dashboard`

Added (persistence for the annual + calculator + import modules):
- **EA Form** — `GET /api/eaforms?year=` · `GET /api/eaforms/by-employee/:employeeId?year=` · `GET /api/eaforms/:id` · `POST /api/eaforms/generate` `{employeeId,year,employer?}` · `POST /api/eaforms` (upsert by employee+year) · `PUT /api/eaforms/:id` · `DELETE /api/eaforms/:id`
- **CP8D** — `GET /api/cp8d?year=` · `GET /api/cp8d/:id` · `POST /api/cp8d/generate` `{year,employer?}` · `POST /api/cp8d` (upsert by year) · `PUT /api/cp8d/:id` · `DELETE /api/cp8d/:id` · `GET /api/cp8d/:id/export?format=txt|csv|employer` (download the LHDN file)
- **Statutory file exports** — `GET /api/payroll/pcb-file/:employeeId?year=&month=&format=txt|json` (per-employee PCB/MTD detail) · `GET /api/payroll/ecp39?year=&month=` (e-CP39 / e-PCB bulk CSV for all active employees)

### Statutory forms & files (latest formats)

The EA statement follows the current **C.P.8A** section layout (A employer, B employee, C employment income with line items 1(a)–1(e) + BIK + VOLA, D pension & others, E contributions & deductions incl. MTD/CP38/EPF/SOCSO/EIS/SKBBK/zakat/TP1, F tax-exempt allowances). It is issued to the employee, not submitted.

The **CP8D** export produces the pipe-delimited **C.P.8D INFORMATION LAYOUT — Pin. 2023** txt for e-Data Praisi / e-CP8D, including the two compulsory Pin. 2023 fields (Date of retirement/end of contract, Employee status 1–6) inserted after "Tax borne by employer". Field-level sen handling follows the spec (child relief / gross / BIK / VOLA / ESOS / exempt allowances / TP1 relief / EPF / medical insurance / SOCSO exclude sen; TP1 zakat / zakat via salary / MTD / CP38 keep sen; optional money fields are left blank). File name is `P<Eno>_<year>.txt`; an employer file `M<Eno>_<year>.txt` and a headered CSV variant are also available. The engine reproduces the official worked example line for line (verified in `lhdnFormats` self-tests).

A **per-employee PCB (MTD) calculation file** is generated from the tax engine as a printable/text working sheet (`PCB_<id>_<year>[-MM].txt`), and an **e-CP39 / e-PCB bulk CSV** covers all active employees for a month. All three layers (server API, React client, standalone HTML preview) generate the same files.

> These formats can change year to year — always download the current C.P.8A / C.P.8D layout from the HASiL portal and confirm on MyTax (e-Data Praisi / e-CP8D, e-PCB / e-CP39) before submission.
- **PCB Calculator (saved scenarios)** — `GET /api/pcb-calculations?employeeId=&year=` · `GET /api/pcb-calculations/:id` · `POST /api/pcb-calculations` `{label?,input,...}` · `PUT /api/pcb-calculations/:id` · `DELETE /api/pcb-calculations/:id`
- **Import batches** — `GET /api/import-batches` (summary) · `GET /api/import-batches/:id` (full) · `POST /api/import-batches` `{fileName,source,year,rows}` · `DELETE /api/import-batches/:id`

For `POST /api/pcb-calculations` and `POST /api/import-batches`, the **result is recomputed server-side** from the supplied input via the engine, so the stored snapshot is authoritative (the client never dictates the saved figures). `generate` endpoints derive annual figures from the saved payroll schedule.

- **Tax bands** — `PUT /api/meta/tax-bands` `{bands:[{code,lower,upper,base,rate}]}` (rate as a fraction, e.g. `0.08`).
- **Reliefs & rebate** — `PUT /api/meta/settings` (self/spouse/child/disabled reliefs, EPF+life cap, non-resident rate, rebate threshold & amount, year of assessment).
- **Statutory rates (versioned)** — `GET /api/statutory-rates` (all versions) · `GET /api/statutory-rates/active` (the version driving calculations) · `GET /api/statutory-rates/:id` · `POST /api/statutory-rates` `{effectiveFrom,wageCeiling,epf,socso,eis,skbbk,...,makeActive?}` (new version; `makeActive` supersedes the current) · `PUT /api/statutory-rates/:id` (edit in place) · `POST /api/statutory-rates/:id/activate` · `DELETE /api/statutory-rates/:id`.

The contribution engine (`lib/statutory.js`) and the tax engine (`lib/taxEngine.js`) are **rates-driven**: `loadConfig()` resolves the active tax bands, reliefs and statutory-rate version and passes them in, so edits made on the Rate Updates page flow into every PCB, payroll, EA/CP8D and bulk-import calculation. The built-in defaults match the gazetted figures currently in force, so behaviour is unchanged until a rate is edited.
