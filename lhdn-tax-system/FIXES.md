# Changelog

## Enhancement — 16 Jul 2026: PDF download of the estimated result

The PCB Calculator's **Estimated result** can now be downloaded as a formatted
A4 PDF (header with YA / month / category / employee, headline net PCB, and the
full remuneration → reliefs → chargeable income → MTD breakdown, plus the
statutory block in the preview). Implemented with jsPDF:

- **React client** — new `client/src/lib/pcbPdf.js` + a "⬇ Download PDF"
  button on the Calculator result panel; `jspdf` added to
  `client/package.json` (run `npm install` in `client/` after updating).
- **Standalone preview** — same generator inlined; jsPDF loaded from the
  cdnjs CDN alongside React/Babel/XLSX.

# Bug-fix changelog — 15 Jul 2026

All fixes are applied consistently to the server engine, the mirrored client
libs and the standalone `LHDN_Tax_System_Preview.html`. The validation suite
(`server/test_engine.mjs`) still reproduces the official HASiL 2026 worked
examples to the sen and now includes regression tests for every fix
(26 checks, all passing). `FULL_SOURCE_BUNDLE.md` was regenerated from the
fixed sources.

## Calculation fixes

1. **Married + working spouse (full engine)** — `calculateMtdFull` ignored the
   employee master's `spouseWorking` flag: `maritalStatus: 'Married'` always
   mapped to MTD category 2 with RM4,000 spouse relief and a doubled rebate.
   It now maps to category 3 (no spouse relief) when the spouse works.
   *(server/lib/taxEngine.js, preview)*

2. **EPF Third Schedule brackets** — contributions used RM20 brackets all the
   way to RM20,000. The Third Schedule uses RM20 brackets only up to RM5,000,
   then RM100 brackets to RM20,000; wages in between were understated (e.g.
   RM5,050 → employee RM557 instead of RM561).
   *(server + client statutory.js, preview)*

3. **Zero wage no longer contributes** — a wage of 0 fell through the SOCSO
   band lookup to the TOP band, charging maximum SOCSO/EIS/SKBBK on an unpaid
   month. Zero/negative wages now return zero contributions.
   *(server + client statutory.js, preview)*

4. **One-off bonus annualised once (simple engine)** — `calculatePcb` folded
   additional remuneration into gross and multiplied ×12, massively
   overstating a bonus month (RM10,000 bonus was treated as RM120,000 of
   annual income). The one-off amount now enters the annual estimate once.
   The simple engine also now offsets accumulated zakat when spreading the
   remaining annual tax. *(server/lib/taxEngine.js, preview)*

5. **e-CP39 CSV Total column** — Total was `MTD + additional − zakat`, but the
   MTD passed in is already net of zakat and already includes the additional
   component, so zakat was subtracted twice. Total now equals the MTD payable.
   *(server + client lhdnFormats.js, preview)*

6. **PCB working-sheet file (months > 1)** — `/api/payroll/pcb-file` never
   passed MTD-already-paid (X), so a mid-year sheet spread the FULL annual tax
   over the remaining months (overstated). It now sums the saved payroll
   schedule, or simulates the preceding months when none is saved.
   *(server/routes/payroll.js)*

## Consistency / UI fixes

7. Calculator no longer locks marital-status and disability inputs for
   REP / Knowledge Worker / C-Suite — those categories keep full reliefs under
   the 2026 spec; only Non-Resident is a no-relief flat rate.
   *(client/src/pages/Calculator.jsx)*
8. Import template Field Guide showed the pre-2026 disabled-child reliefs
   (RM6,000 / RM14,000); corrected to RM8,000 / RM16,000.
   *(client/src/lib/pcbImport.js)*
9. CP8D generation used a hard-coded RM2,000 child relief; it now reads
   `childReliefPerChild` from Settings. *(server/routes/cp8d.js)*
10. `PUT /api/meta/settings` can now update `minPcb`. *(server/routes/meta.js)*
11. Server EA/CP8D annual aggregation now derives statutory contributions from
    each month's actual gross (same method as the client), returns
    `eisEmployer`, and no longer reports contributions for years with no
    payroll rows. *(server/lib/annual.js)*
12. Dashboard "Total Employee EPF" footnote corrected — the figure is the
    actual (uncapped) deduction, not relief-capped. *(client + preview)*

> Reminder: this system remains an estimator — confirm final statutory figures
> against HASiL e-PCB Plus / e-CP39 before submission.
