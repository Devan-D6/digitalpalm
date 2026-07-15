# LHDN Tax System — Database Schema

**Engine:** MongoDB (via Mongoose ODM). Default connection
`mongodb://127.0.0.1:27017/lhdn_tax` (override with `MONGODB_URI`).

Mongoose adds an `_id` (`ObjectId`) primary key to every document, and — where
`{ timestamps: true }` is set — `createdAt` and `updatedAt` (`Date`) fields.

## Collections overview

Each application module maps to a collection:

| Module (UI page)      | Collection (model)   | Purpose                                                              | Cardinality |
|-----------------------|----------------------|---------------------------------------------------------------------|-------------|
| Employees             | `employees`          | Employee master record + statutory profile                          | many        |
| Payroll & PCB         | `payrollrecords`     | One calculated PCB row per employee / year / month                  | many        |
| PCB Calculator        | `pcbcalculations`    | Saved e-PCB calculator scenarios (full input + result snapshot)     | many        |
| Import / Export       | `importbatches`      | Bulk-import runs: file, per-row inputs, results and totals          | many        |
| EA Form (C.P.8A)      | `eaforms`            | Annual statement of remuneration, one per employee / year           | many        |
| CP8D                  | `cp8dstatements`     | Statement of remuneration filed with Form E, one per year           | few         |
| Tax Rates             | `taxbands`           | Resident progressive tax bands (A–J) — reference data               | 10 rows     |
| Statutory Tables      | `statutoryrates`     | Versioned EPF / SOCSO / SKBBK / EIS contribution configuration      | 1+ rows     |
| Settings              | `settings`           | Single global config document (reliefs, rates, year)                | 1 row       |

> **Provisioning.** The Mongoose models in `server/models/*.js` are the application
> source of truth. To create the collections (with `$jsonSchema` validation and
> indexes) directly in MongoDB, run `mongosh "<uri>" server/scripts/mongo-init.js`.
> `npm run seed` then populates reference + sample data (tax bands, statutory rates,
> sample employees, a 12-month payroll, EA forms and a CP8D). Validators use
> `validationLevel:"moderate"` so they never block writes on pre-existing documents.

## Relationships

```
                ┌───────────────────┐
                │     employees     │
                │  _id (PK)         │
                │  employeeId (UQ)  │◄────────────┐  logical key
                └───────────────────┘             │  (employeeId)
                          ▲                         │
                          │ employee (ObjectId, ref)│ + employeeId snapshot
                          │                         │
                ┌─────────┴───────────────────────┐ │
                │          payrollrecords          │─┘
                │  _id (PK)                         │
                │  employee  → employees._id        │  (hard ref)
                │  employeeId (snapshot)            │
                │  UQ(employeeId, year, monthNo)    │
                └───────────────────────────────────┘

  taxbands  — standalone reference data (read by the tax engine)
  settings  — standalone single-row config (read by the tax engine)
```

`payrollrecords` keeps **both** a hard reference (`employee` → `employees._id`)
and a denormalised snapshot of the employee status at calculation time
(`employeeId`, `employeeName`, `residentStatus`, `maritalStatus`,
`spouseWorking`, `children`) so historical rows stay correct even if the
employee record later changes.

---

## `employees`

| Field                  | Type     | Required / Default | Constraints                         | Description                              |
|------------------------|----------|--------------------|-------------------------------------|------------------------------------------|
| `_id`                  | ObjectId | auto               | PK                                  | Mongo document id                        |
| `employeeId`           | String   | **required**       | **unique**, trimmed                 | Business key (e.g. `E001`)               |
| `name`                 | String   | **required**       | trimmed                             | Full name                                |
| `icPassport`           | String   | —                  | trimmed                             | NRIC / passport no.                      |
| `taxNo`                | String   | —                  | trimmed                             | LHDN tax file no. (e.g. `IG…`)           |
| `residentStatus`       | String   | `'Resident'`       | enum `Resident` \| `Non-Resident`   | Tax residence                            |
| `maritalStatus`        | String   | `'Single'`         | enum `Single` \| `Married`          | Marital status                           |
| `spouseWorking`        | Boolean  | `false`            |                                     | Spouse working (drives spouse relief)    |
| `children`             | Number   | `0`                | min 0                               | Number of qualifying children            |
| `disabledIndividual`   | Boolean  | `false`            |                                     | Disabled individual relief flag          |
| `disabledSpouse`       | Boolean  | `false`            |                                     | Disabled spouse relief flag              |
| `epfRate`              | Number   | `0.11`             | min 0, max 1                        | Employee EPF rate                        |
| `fixedAllowance`       | Number   | `0`                | min 0                               | Recurring monthly fixed allowance        |
| `otherMonthlyDeduction`| Number   | `0`                | min 0                               | Other monthly deduction                  |
| `basicSalary`          | Number   | `0`                | min 0                               | Default monthly basic for payroll runs   |
| `active`               | Boolean  | `true`             |                                     | Active flag                              |
| `remarks`              | String   | `''`               | trimmed                             | Free-text notes                          |
| `createdAt`/`updatedAt`| Date     | auto               |                                     | Timestamps                               |

**Indexes:** `_id` (PK); `employeeId` unique.

---

## `payrollrecords`

One document per `(employeeId, year, monthNo)`.

| Field                         | Type     | Required / Default | Description                                              |
|-------------------------------|----------|--------------------|----------------------------------------------------------|
| `_id`                         | ObjectId | auto               | PK                                                       |
| `employee`                    | ObjectId | —                  | Ref → `employees._id`                                    |
| `employeeId`                  | String   | **required**       | Indexed business key (snapshot)                          |
| `employeeName`                | String   | —                  | Snapshot of name                                         |
| `year`                        | Number   | **required**       | Year of assessment (indexed)                             |
| `monthNo`                     | Number   | **required**       | 1–12                                                     |
| `month`                       | String   | —                  | Month label (`Jan`…`Dec`)                                |
| **Status snapshot**           |          |                    |                                                          |
| `residentStatus`              | String   | —                  | Snapshot                                                 |
| `maritalStatus`               | String   | —                  | Snapshot                                                 |
| `spouseWorking`               | Boolean  | —                  | Snapshot                                                 |
| `children`                    | Number   | —                  | Snapshot                                                 |
| **Inputs**                    |          |                    |                                                          |
| `grossBasicSalary`            | Number   | —                  | Monthly basic                                            |
| `fixedAllowance`              | Number   | —                  | Monthly fixed allowance                                  |
| `additionalRemuneration`      | Number   | —                  | One-off additional remuneration                          |
| `grossPay`                    | Number   | —                  | basic + allowance + additional                           |
| `epfRate`                     | Number   | —                  | Employee EPF rate                                        |
| `employeeEpf`                 | Number   | —                  | Monthly EPF deducted (uncapped)                          |
| `otherDeduction`              | Number   | —                  | Other monthly deduction                                  |
| `zakatCurrentMonth`           | Number   | —                  | Zakat for the month                                      |
| `previousPcbPaidYtd`          | Number   | —                  | PCB already paid YTD (drives level MTD)                  |
| `previousZakatPaidYtd`        | Number   | —                  | Zakat already paid YTD                                   |
| **Reliefs (annual)**          |          |                    |                                                          |
| `selfRelief`                  | Number   | —                  | Individual relief                                        |
| `spouseRelief`                | Number   | —                  | Spouse relief                                            |
| `disabledIndividualRelief`    | Number   | —                  | Disabled individual relief                               |
| `disabledSpouseRelief`        | Number   | —                  | Disabled spouse relief                                   |
| `childRelief`                 | Number   | —                  | Total child relief                                       |
| `epfReliefUsed`               | Number   | —                  | EPF relief used (capped at RM4,000)                      |
| **Results**                   |          |                    |                                                          |
| `estimatedAnnualTaxableIncome`| Number   | —                  | Chargeable income                                        |
| `taxBand`                     | String   | —                  | Band code A–J                                            |
| `annualTaxBeforeRebate`       | Number   | —                  | Annual tax before rebate                                 |
| `taxRebate`                   | Number   | —                  | Rebate (individual + spouse if eligible)                 |
| `annualTaxAfterRebate`        | Number   | —                  | Annual tax after rebate                                  |
| `remainingMonths`             | Number   | —                  | n+1 (current + remaining)                                |
| `estimatedPcbCurrentMonth`    | Number   | —                  | Monthly PCB (rounded to nearest 5 sen)                   |
| `netSalary`                   | Number   | —                  | Net pay for the month                                    |
| `status`                      | String   | —                  | `PCB Required` \| `No PCB`                                |
| `createdAt`/`updatedAt`       | Date     | auto               | Timestamps                                               |

**Indexes:** `_id` (PK); `employeeId`; `year`; **unique compound**
`(employeeId, year, monthNo)`.

---

## `taxbands` (reference data, residents)

| Field    | Type   | Required / Default            | Description                       |
|----------|--------|-------------------------------|-----------------------------------|
| `_id`    | ObjectId | auto                        | PK                                |
| `code`   | String | **required**, **unique**      | Band code `A`–`J`                 |
| `lower`  | Number | **required**                  | Lower chargeable-income bound     |
| `upper`  | Number | **required**                  | Upper bound                       |
| `base`   | Number | **required**                  | Cumulative tax at `lower`         |
| `rate`   | Number | **required**                  | Marginal rate (fraction)          |
| `source` | String | `'HASiL Tax Rate page'`       | Provenance note                   |

**Indexes:** `_id` (PK); `code` unique; `lower` ascending.

**Seeded values (YA 2026):**

| code | lower     | upper       | base    | rate |
|------|-----------|-------------|---------|------|
| A    | 0         | 5,000       | 0       | 0.00 |
| B    | 5,000     | 20,000      | 0       | 0.01 |
| C    | 20,000    | 35,000      | 150     | 0.03 |
| D    | 35,000    | 50,000      | 600     | 0.06 |
| E    | 50,000    | 70,000      | 1,500   | 0.11 |
| F    | 70,000    | 100,000     | 3,700   | 0.19 |
| G    | 100,000   | 400,000     | 9,400   | 0.25 |
| H    | 400,000   | 600,000     | 84,400  | 0.26 |
| I    | 600,000   | 2,000,000   | 136,400 | 0.28 |
| J    | 2,000,000 | 999,999,999 | 528,400 | 0.30 |

`tax = base + (chargeableIncome − lower) × rate`

---

## `settings` (single global document, `key = 'global'`)

| Field                      | Type   | Default | Description                                          |
|----------------------------|--------|---------|------------------------------------------------------|
| `_id`                      | ObjectId | auto  | PK                                                   |
| `key`                      | String | `'global'` (**unique**) | Singleton key                        |
| `yearOfAssessment`         | Number | `2026`  | Year of assessment                                   |
| `epfEmployeeRate`          | Number | `0.11`  | Default employee EPF rate                            |
| `epfReliefCap`             | Number | `4000`  | EPF relief cap per year                              |
| `selfRelief`               | Number | `9000`  | Individual relief                                    |
| `spouseRelief`             | Number | `4000`  | Spouse relief (Category 2)                           |
| `disabledIndividualRelief` | Number | `7000`  | Disabled individual relief                           |
| `disabledSpouseRelief`     | Number | `6000`  | Disabled spouse relief                               |
| `childReliefPerChild`      | Number | `2000`  | Child relief (under 18 / pre-tertiary)               |
| `childTertiaryRelief`      | Number | `8000`  | Child in tertiary education                          |
| `childDisabledRelief`      | Number | `8000`  | Disabled child                                       |
| `childDisabledStudyRelief` | Number | `16000` | Disabled child in tertiary education                 |
| `nonResidentRate`          | Number | `0.30`  | Flat MTD rate (non-resident)                         |
| `specialSchemeRate`        | Number | `0.15`  | Flat rate (REP / Knowledge Worker / C-Suite)         |
| `taxRebateThreshold`       | Number | `35000` | Chargeable income ≤ this gets the rebate             |
| `taxRebateAmount`          | Number | `400`   | Individual (and spouse) rebate                       |
| `minPcb`                   | Number | `10`    | PCB below this (before zakat) is treated as 0        |
| `createdAt`/`updatedAt`    | Date   | auto    | Timestamps                                           |

**Indexes:** `_id` (PK); `key` unique. Access via `Settings.getGlobal()`
(creates the document on first use).

---

## `pcbcalculations` (PCB Calculator — saved scenarios)

Persists a full e-PCB Plus / TP1 calculator run plus a snapshot of its result.

| Field | Type | Notes |
|-------|------|-------|
| `_id` | ObjectId | PK |
| `label` | String | User label for the scenario |
| `employee` | ObjectId → `employees` | Optional link |
| `employeeId` | String | Denormalised, indexed |
| `yearOfAssessment` | Number | Indexed (required) |
| `input` | Object | e-PCB input (sub-document, below) |
| `result` | Object | Result snapshot (sub-document, below) |
| `notes` | String | Free text |
| `createdAt` / `updatedAt` | Date | timestamps |

**`input` sub-document** — `name`, `identificationNo` (String); `monthNo` (1–12); `employeeCategory` (enum: Resident, Non-Resident, REP, Knowledge Worker (IRDA), Position C-Suites); `maritalStatus` (enum of the four MTD statuses); `disabledIndividual`, `disabledSpouse` (Bool); `childrenDetail` (object `{ <categoryId>: { r100, r50 } }`); `accumulatedRemuneration`, `accumulatedEpf`, `accumulatedMtdPaid`, `accumulatedZakat`, `accumulatedDeductions` (Number); `currentRemuneration`, `epfRate`, `currentEpf` (Number or `''`), `currentBik`, `currentVola` (Number); `addBonus`, `addArrears`, `addCommissions`, `addGratuity`, `addCompensation`, `addDirectorFee`, `addTaxBorne`, `addOthers`, `addEpf` (Number); `deductions` (object `{ <tp1LeafId>: Number }`); `zakatCurrentMonth`, `departureLevy` (Number).

**`result` sub-document** — `mtdCategory` (Number); `currentGross`, `employeeEpf`, `totalAdditional`, `totalDeductions`, `estimatedAnnualTaxableIncome`, `annualTaxAfterRebate`, `normalMtd`, `additionalMtd`, `estimatedPcbCurrentMonth`, `netSalary` (Number); `taxBand`, `status` (String).

**Indexes:** `{ employeeId: 1, yearOfAssessment: 1, 'input.monthNo': 1 }`, `{ createdAt: -1 }`.

## `importbatches` (Import / Export — bulk runs)

One document per uploaded roster, logging the parsed rows, calculated results and totals.

| Field | Type | Notes |
|-------|------|-------|
| `_id` | ObjectId | PK |
| `fileName` | String | Source file name |
| `source` | String enum | `xlsx` \| `csv` \| `manual` |
| `yearOfAssessment` | Number | Indexed |
| `rowCount` | Number | Number of employee rows |
| `status` | String enum | `parsed` \| `calculated` \| `saved` \| `error` |
| `warnings` | [String] | Cap / coercion warnings |
| `totals` | Object | `{ gross, epf, pcb, net }` (Number) |
| `rows` | [Object] | Array of `{ rowNo, empId, name, input, result, warnings[] }` |
| `createdBy` | String | Optional user/actor |
| `createdAt` / `updatedAt` | Date | timestamps |

**Indexes:** `{ createdAt: -1 }`, `{ yearOfAssessment: 1 }`.

## `eaforms` (EA Form — Borang C.P.8A)

Annual statement of remuneration, **one per employee per year of assessment**.

| Field | Type | Notes |
|-------|------|-------|
| `_id` | ObjectId | PK |
| `employee` | ObjectId → `employees` | Link |
| `employeeId` | String | Denormalised, indexed |
| `yearOfAssessment` | Number | Indexed (required) |
| `status` | String enum | `draft` \| `issued` |
| `employer` | Object | `{ name, eNumber, address }` |
| `particulars` | Object | `{ name, icPassport, taxNo, epfNo, socsoNo, designation, residentStatus, maritalStatus, numChildren }` |
| `income` | Object | `{ salary, feesCommissionBonus, arrears, grossExcludingArrears, bik, vola, esos, gratuity, compensation, totalGross }` (Number) |
| `pensionOthers` | Object | `{ pension, annuity }` |
| `mtd` | Object | `{ mtdPaid, cp38, zakatPaid }` |
| `contributions` | Object | `{ epfEmployee, epfEmployer, socsoEmployee, socsoEmployer, eisEmployee, eisEmployer, skbbkEmployee, lifeInsurance, tp1Total }` |
| `notes` | String | Free text |
| `createdAt` / `updatedAt` | Date | timestamps |

**Unique index:** `{ employeeId: 1, yearOfAssessment: 1 }`.

## `cp8dstatements` (CP8D — Borang C.P.8D, filed with Form E)

Statement of remuneration of all employees, **one document per year of assessment** (status separates `draft` from `submitted`).

| Field | Type | Notes |
|-------|------|-------|
| `_id` | ObjectId | PK |
| `yearOfAssessment` | Number | Indexed (required) |
| `status` | String enum | `draft` \| `submitted` |
| `employer` | Object | `{ name, eNumber, mtdNumber, address }` |
| `employeeCount` | Number | Number of rows |
| `rows` | [Object] | Per-employee rows (below) |
| `totals` | Object | `{ grossRemuneration, bik, vola, epf, socso, eis, skbbk, mtd, zakat }` |
| `createdAt` / `updatedAt` | Date | timestamps |

**`rows[]` sub-document** — `no` (Number); `employee` (ObjectId → `employees`); `employeeId`, `name`, `taxNo`, `icPassport`, `category` (String); `grossRemuneration`, `bik`, `vola`, `epfEmployee`, `socsoEmployee`, `eisEmployee`, `skbbk`, `mtd`, `cp38`, `zakat`, `totalRemuneration` (Number).

**Index:** `{ yearOfAssessment: 1, status: 1 }`.

## `statutoryrates` (Statutory Tables — contribution configuration)

> **Effective-dated & engine-driven.** Each document is one version, stamped with `effectiveFrom` and an `active` flag. `loadConfig()` resolves the active version and feeds it to the contribution engine, so EPF / SOCSO / EIS / SKBBK figures everywhere come from the active version (not hard-coded constants). A government rate change is entered on the **Rate Updates** page as a new version effective from a date (`POST /api/statutory-rates` with `makeActive`); the previous version is retained for audit and back-dated recalculation. `phases` is a `Map` of phase → rate; `skbbk.provisional` flags rates pending the gazetted schedule. If no document exists the engine falls back to built-in defaults that match the figures currently in force.

Versioned EPF / SOCSO / SKBBK / EIS parameters. `key:'current'` + latest `effectiveFrom` is the active record (`StatutoryRate.getCurrent()`); older rows are retained as history. Mirrors the constants in `server/lib/statutory.js`.

| Field | Type | Notes |
|-------|------|-------|
| `_id` | ObjectId | PK |
| `key` | String | `current` for the active config |
| `effectiveFrom` | Date | When this config takes effect (default 2024-10-01) |
| `active` | Boolean | Active flag |
| `wageCeiling` | Number | SOCSO / EIS / SKBBK monthly ceiling (6000) |
| `epf` | Object | `{ reliefCap, bracketStep, roundUpToRinggit, categories: { below60, age60_citizen, age60_pr, foreign } }`; each category = `{ label, employee, employerLow, employerHigh }` |
| `socso` | Object | `{ method, rounding, cat1: { employmentInjury, invalidity }, cat2: { employmentInjury } }` |
| `eis` | Object | `{ employee, employer, minAge, maxAge }` |
| `skbbk` | Object | `{ label, employeeBorne, effectiveFrom, activePhase, phases: { 1, 2, 3 }, rounding, provisional }` |
| `source` | String | Citation |
| `notes` | String | Free text |
| `createdAt` / `updatedAt` | Date | timestamps |

**Index:** `{ key: 1, effectiveFrom: -1 }`.

> SOCSO / EIS / SKBBK contributions are computed on the band **midpoint** and
> rounded to 5 sen; EPF follows the Third Schedule (wage to the top of its RM20
> bracket, rounded up to the next ringgit). SKBBK (Lindung 24 Jam) is employee-borne
> and **provisional**. It is **effective from the June 2026 salary** (`skbbk.effectiveFrom`
> = 1 Jun 2026): the engine returns zero SKBBK for any payroll month before that
> date, so Jan–May 2026 payslips show none and annual EA/CP8D figures count only
> the in-force months (7 of 12 in YA2026). Moving `effectiveFrom` shifts the start.

## Equivalent SQL DDL (MS SQL Server)

The system runs on MongoDB; this DDL is provided only as a relational reference
(e.g. if mirroring into MSSQL). MongoDB `_id` → `ObjectId`; here modelled as the
business/compound keys.

```sql
CREATE TABLE Employees (
    EmployeeId            VARCHAR(20)   NOT NULL PRIMARY KEY,
    Name                  NVARCHAR(150) NOT NULL,
    IcPassport            VARCHAR(30)   NULL,
    TaxNo                 VARCHAR(30)   NULL,
    ResidentStatus        VARCHAR(15)   NOT NULL DEFAULT 'Resident'
        CONSTRAINT CK_Emp_Resident CHECK (ResidentStatus IN ('Resident','Non-Resident')),
    MaritalStatus         VARCHAR(10)   NOT NULL DEFAULT 'Single'
        CONSTRAINT CK_Emp_Marital CHECK (MaritalStatus IN ('Single','Married')),
    SpouseWorking         BIT           NOT NULL DEFAULT 0,
    Children              INT           NOT NULL DEFAULT 0 CHECK (Children >= 0),
    DisabledIndividual    BIT           NOT NULL DEFAULT 0,
    DisabledSpouse        BIT           NOT NULL DEFAULT 0,
    EpfRate               DECIMAL(5,4)  NOT NULL DEFAULT 0.11 CHECK (EpfRate BETWEEN 0 AND 1),
    FixedAllowance        DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (FixedAllowance >= 0),
    OtherMonthlyDeduction DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (OtherMonthlyDeduction >= 0),
    BasicSalary           DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (BasicSalary >= 0),
    Active                BIT           NOT NULL DEFAULT 1,
    Remarks               NVARCHAR(500) NULL DEFAULT '',
    CreatedAt             DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    UpdatedAt             DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
);

CREATE TABLE TaxBands (
    Code   CHAR(1)       NOT NULL PRIMARY KEY,
    Lower  DECIMAL(14,2) NOT NULL,
    Upper  DECIMAL(14,2) NOT NULL,
    Base   DECIMAL(14,2) NOT NULL,
    Rate   DECIMAL(6,4)  NOT NULL,
    Source NVARCHAR(100) NOT NULL DEFAULT 'HASiL Tax Rate page'
);
CREATE INDEX IX_TaxBands_Lower ON TaxBands (Lower);

CREATE TABLE Settings (
    [Key]                    VARCHAR(20)  NOT NULL PRIMARY KEY DEFAULT 'global',
    YearOfAssessment         INT          NOT NULL DEFAULT 2026,
    EpfEmployeeRate          DECIMAL(5,4) NOT NULL DEFAULT 0.11,
    EpfReliefCap             DECIMAL(12,2) NOT NULL DEFAULT 4000,
    SelfRelief               DECIMAL(12,2) NOT NULL DEFAULT 9000,
    SpouseRelief             DECIMAL(12,2) NOT NULL DEFAULT 4000,
    DisabledIndividualRelief DECIMAL(12,2) NOT NULL DEFAULT 6000,
    DisabledSpouseRelief     DECIMAL(12,2) NOT NULL DEFAULT 5000,
    ChildReliefPerChild      DECIMAL(12,2) NOT NULL DEFAULT 2000,
    ChildTertiaryRelief      DECIMAL(12,2) NOT NULL DEFAULT 8000,
    ChildDisabledRelief      DECIMAL(12,2) NOT NULL DEFAULT 6000,
    ChildDisabledStudyRelief DECIMAL(12,2) NOT NULL DEFAULT 14000,
    NonResidentRate          DECIMAL(5,4) NOT NULL DEFAULT 0.30,
    SpecialSchemeRate        DECIMAL(5,4) NOT NULL DEFAULT 0.15,
    TaxRebateThreshold       DECIMAL(12,2) NOT NULL DEFAULT 35000,
    TaxRebateAmount          DECIMAL(12,2) NOT NULL DEFAULT 400,
    MinPcb                   DECIMAL(8,2) NOT NULL DEFAULT 10,
    CreatedAt                DATETIME2    NOT NULL DEFAULT SYSUTCDATETIME(),
    UpdatedAt                DATETIME2    NOT NULL DEFAULT SYSUTCDATETIME()
);

CREATE TABLE PayrollRecords (
    PayrollRecordId            BIGINT IDENTITY(1,1) PRIMARY KEY,
    EmployeeId                 VARCHAR(20)   NOT NULL,
    EmployeeName               NVARCHAR(150) NULL,
    Year                       INT           NOT NULL,
    MonthNo                    INT           NOT NULL CHECK (MonthNo BETWEEN 1 AND 12),
    Month                      VARCHAR(3)    NULL,
    ResidentStatus             VARCHAR(15)   NULL,
    MaritalStatus              VARCHAR(10)   NULL,
    SpouseWorking              BIT           NULL,
    Children                   INT           NULL,
    GrossBasicSalary           DECIMAL(12,2) NULL,
    FixedAllowance             DECIMAL(12,2) NULL,
    AdditionalRemuneration     DECIMAL(12,2) NULL,
    GrossPay                   DECIMAL(12,2) NULL,
    EpfRate                    DECIMAL(5,4)  NULL,
    EmployeeEpf                DECIMAL(12,2) NULL,
    OtherDeduction             DECIMAL(12,2) NULL,
    ZakatCurrentMonth          DECIMAL(12,2) NULL,
    PreviousPcbPaidYtd         DECIMAL(12,2) NULL,
    PreviousZakatPaidYtd       DECIMAL(12,2) NULL,
    SelfRelief                 DECIMAL(12,2) NULL,
    SpouseRelief               DECIMAL(12,2) NULL,
    DisabledIndividualRelief   DECIMAL(12,2) NULL,
    DisabledSpouseRelief       DECIMAL(12,2) NULL,
    ChildRelief                DECIMAL(12,2) NULL,
    EpfReliefUsed              DECIMAL(12,2) NULL,
    EstimatedAnnualTaxableIncome DECIMAL(14,2) NULL,
    TaxBand                    CHAR(1)       NULL,
    AnnualTaxBeforeRebate      DECIMAL(14,2) NULL,
    TaxRebate                  DECIMAL(12,2) NULL,
    AnnualTaxAfterRebate       DECIMAL(14,2) NULL,
    RemainingMonths            INT           NULL,
    EstimatedPcbCurrentMonth   DECIMAL(12,2) NULL,
    NetSalary                  DECIMAL(12,2) NULL,
    Status                     VARCHAR(20)   NULL,
    CreatedAt                  DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    UpdatedAt                  DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_Payroll_Employee FOREIGN KEY (EmployeeId) REFERENCES Employees (EmployeeId),
    CONSTRAINT UQ_Payroll_Emp_Year_Month UNIQUE (EmployeeId, Year, MonthNo)
);
CREATE INDEX IX_Payroll_EmployeeId ON PayrollRecords (EmployeeId);
CREATE INDEX IX_Payroll_Year       ON PayrollRecords (Year);
```

> **Note:** the comprehensive e-PCB calculator (`POST /api/payroll/calculate-full`)
> runs as a live estimator. To **save** a scenario, persist the full input + result
> snapshot in `pcbcalculations`; bulk roster runs from the Import / Export page are
> logged in `importbatches`. The `payrollrecords` collection continues to hold the
> generated 12-month `calculatePcb` schedule used by the dashboard, EA Form and CP8D.
> The SQL DDL above covers the four original tables; the five newer collections
> (`pcbcalculations`, `importbatches`, `eaforms`, `cp8dstatements`, `statutoryrates`)
> are document-shaped (nested objects / arrays) and are best provisioned via the
> Mongoose models or `server/scripts/mongo-init.js`.
