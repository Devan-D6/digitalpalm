/* ===========================================================================
 * LHDN Tax System — MongoDB provisioning script
 *
 * Creates every collection used by the app with a $jsonSchema validator and the
 * required indexes. Safe to re-run (idempotent): existing collections get their
 * validator updated via collMod, indexes are created only if missing.
 *
 * Run against the target database, e.g.:
 *   mongosh "mongodb://127.0.0.1:27017/lhdn_tax" server/scripts/mongo-init.js
 *
 * The Mongoose models in server/models/*.js remain the application source of
 * truth; this script lets you provision / document the schema at the DB level.
 * Validators use validationLevel:"moderate" so they never block the app's writes
 * on pre-existing documents.
 * ======================================================================== */

const NUM = ['double', 'int', 'long', 'decimal'];
const NUM_N = ['double', 'int', 'long', 'decimal', 'null'];

function ensure(name, schema, indexes) {
  const validator = { $jsonSchema: schema };
  const names = db.getCollectionNames();
  if (names.indexOf(name) === -1) {
    db.createCollection(name, { validator: validator, validationLevel: 'moderate', validationAction: 'error' });
  } else {
    db.runCommand({ collMod: name, validator: validator, validationLevel: 'moderate', validationAction: 'error' });
  }
  (indexes || []).forEach(function (ix) { db[name].createIndex(ix.key, ix.opts || {}); });
  print('  ensured collection: ' + name + '  (' + (indexes ? indexes.length : 0) + ' index spec[s])');
}

print('Provisioning LHDN Tax System collections in DB "' + db.getName() + '" ...');

/* 1) employees ----------------------------------------------------------- */
ensure('employees', {
  bsonType: 'object',
  required: ['employeeId', 'name'],
  properties: {
    employeeId: { bsonType: 'string' },
    name: { bsonType: 'string' },
    icPassport: { bsonType: ['string', 'null'] },
    taxNo: { bsonType: ['string', 'null'] },
    residentStatus: { enum: ['Resident', 'Non-Resident'] },
    maritalStatus: { enum: ['Single', 'Married'] },
    spouseWorking: { bsonType: 'bool' },
    children: { bsonType: NUM, minimum: 0 },
    disabledIndividual: { bsonType: 'bool' },
    disabledSpouse: { bsonType: 'bool' },
    epfRate: { bsonType: NUM, minimum: 0, maximum: 1 },
    fixedAllowance: { bsonType: NUM, minimum: 0 },
    otherMonthlyDeduction: { bsonType: NUM, minimum: 0 },
    basicSalary: { bsonType: NUM, minimum: 0 },
    active: { bsonType: 'bool' },
    remarks: { bsonType: ['string', 'null'] },
  },
}, [{ key: { employeeId: 1 }, opts: { unique: true } }]);

/* 2) payrollrecords ------------------------------------------------------ */
ensure('payrollrecords', {
  bsonType: 'object',
  required: ['employeeId', 'year', 'monthNo'],
  properties: {
    employee: { bsonType: ['objectId', 'null'] },
    employeeId: { bsonType: 'string' },
    employeeName: { bsonType: ['string', 'null'] },
    year: { bsonType: NUM },
    monthNo: { bsonType: NUM, minimum: 1, maximum: 12 },
    month: { bsonType: ['string', 'null'] },
    grossPay: { bsonType: NUM_N },
    employeeEpf: { bsonType: NUM_N },
    estimatedAnnualTaxableIncome: { bsonType: NUM_N },
    taxBand: { bsonType: ['string', 'null'] },
    annualTaxAfterRebate: { bsonType: NUM_N },
    estimatedPcbCurrentMonth: { bsonType: NUM_N },
    netSalary: { bsonType: NUM_N },
    status: { bsonType: ['string', 'null'] },
  },
}, [
  { key: { employeeId: 1, year: 1, monthNo: 1 }, opts: { unique: true } },
  { key: { year: 1 } },
  { key: { employeeId: 1 } },
]);

/* 3) taxbands (Tax Rates) ------------------------------------------------ */
ensure('taxbands', {
  bsonType: 'object',
  required: ['code', 'lower', 'upper', 'base', 'rate'],
  properties: {
    code: { bsonType: 'string' },
    lower: { bsonType: NUM },
    upper: { bsonType: NUM },
    base: { bsonType: NUM },
    rate: { bsonType: NUM },
    source: { bsonType: ['string', 'null'] },
  },
}, [{ key: { code: 1 }, opts: { unique: true } }, { key: { lower: 1 } }]);

/* 4) settings ------------------------------------------------------------ */
ensure('settings', {
  bsonType: 'object',
  required: ['key'],
  properties: {
    key: { bsonType: 'string' },
    yearOfAssessment: { bsonType: NUM },
    epfEmployeeRate: { bsonType: NUM },
    epfReliefCap: { bsonType: NUM },
    selfRelief: { bsonType: NUM },
    spouseRelief: { bsonType: NUM },
    disabledIndividualRelief: { bsonType: NUM },
    disabledSpouseRelief: { bsonType: NUM },
    childReliefPerChild: { bsonType: NUM },
    childTertiaryRelief: { bsonType: NUM },
    childDisabledRelief: { bsonType: NUM },
    childDisabledStudyRelief: { bsonType: NUM },
    nonResidentRate: { bsonType: NUM },
    specialSchemeRate: { bsonType: NUM },
    taxRebateThreshold: { bsonType: NUM },
    taxRebateAmount: { bsonType: NUM },
    minPcb: { bsonType: NUM },
  },
}, [{ key: { key: 1 }, opts: { unique: true } }]);

/* 5) pcbcalculations (PCB Calculator saved scenarios) -------------------- */
ensure('pcbcalculations', {
  bsonType: 'object',
  required: ['yearOfAssessment', 'input'],
  properties: {
    label: { bsonType: ['string', 'null'] },
    employee: { bsonType: ['objectId', 'null'] },
    employeeId: { bsonType: ['string', 'null'] },
    yearOfAssessment: { bsonType: NUM },
    input: {
      bsonType: 'object',
      properties: {
        monthNo: { bsonType: NUM, minimum: 1, maximum: 12 },
        employeeCategory: { enum: ['Resident', 'Non-Resident', 'Returning Expert Programme (REP)', 'Knowledge Worker (IRDA)', 'Position C-Suites'] },
        maritalStatus: { enum: ['Single / spouse does not claim child relief', 'Married and spouse not working', 'Married and working spouse', 'Widow / divorced'] },
        disabledIndividual: { bsonType: 'bool' },
        disabledSpouse: { bsonType: 'bool' },
        childrenDetail: { bsonType: 'object' },
        currentRemuneration: { bsonType: NUM_N },
        epfRate: { bsonType: NUM_N },
        deductions: { bsonType: 'object' },
      },
    },
    result: { bsonType: ['object', 'null'] },
    notes: { bsonType: ['string', 'null'] },
  },
}, [{ key: { employeeId: 1, yearOfAssessment: 1 } }, { key: { createdAt: -1 } }]);

/* 6) importbatches (Import / Export runs) -------------------------------- */
ensure('importbatches', {
  bsonType: 'object',
  properties: {
    fileName: { bsonType: ['string', 'null'] },
    source: { enum: ['xlsx', 'csv', 'manual'] },
    yearOfAssessment: { bsonType: NUM_N },
    rowCount: { bsonType: NUM_N },
    status: { enum: ['parsed', 'calculated', 'saved', 'error'] },
    warnings: { bsonType: 'array' },
    totals: { bsonType: ['object', 'null'] },
    rows: { bsonType: 'array' },
    createdBy: { bsonType: ['string', 'null'] },
  },
}, [{ key: { createdAt: -1 } }, { key: { yearOfAssessment: 1 } }]);

/* 7) eaforms (EA Form C.P.8A) ------------------------------------------- */
ensure('eaforms', {
  bsonType: 'object',
  required: ['yearOfAssessment'],
  properties: {
    employee: { bsonType: ['objectId', 'null'] },
    employeeId: { bsonType: ['string', 'null'] },
    yearOfAssessment: { bsonType: NUM },
    status: { enum: ['draft', 'issued'] },
    employer: { bsonType: ['object', 'null'] },
    particulars: { bsonType: ['object', 'null'] },
    income: { bsonType: ['object', 'null'] },
    pensionOthers: { bsonType: ['object', 'null'] },
    mtd: { bsonType: ['object', 'null'] },
    contributions: { bsonType: ['object', 'null'] },
    notes: { bsonType: ['string', 'null'] },
  },
}, [{ key: { employeeId: 1, yearOfAssessment: 1 }, opts: { unique: true } }]);

/* 8) cp8dstatements (CP8D / Form E) ------------------------------------- */
ensure('cp8dstatements', {
  bsonType: 'object',
  required: ['yearOfAssessment'],
  properties: {
    yearOfAssessment: { bsonType: NUM },
    status: { enum: ['draft', 'submitted'] },
    employer: { bsonType: ['object', 'null'] },
    employeeCount: { bsonType: NUM_N },
    rows: { bsonType: 'array' },
    totals: { bsonType: ['object', 'null'] },
    notes: { bsonType: ['string', 'null'] },
  },
}, [{ key: { yearOfAssessment: 1, status: 1 } }]);

/* 9) statutoryrates (Statutory Tables config) --------------------------- */
ensure('statutoryrates', {
  bsonType: 'object',
  required: ['key'],
  properties: {
    key: { bsonType: 'string' },
    effectiveFrom: { bsonType: ['date', 'null'] },
    active: { bsonType: 'bool' },
    wageCeiling: { bsonType: NUM },
    epf: { bsonType: ['object', 'null'] },
    socso: { bsonType: ['object', 'null'] },
    eis: { bsonType: ['object', 'null'] },
    skbbk: { bsonType: ['object', 'null'] },
    source: { bsonType: ['string', 'null'] },
    notes: { bsonType: ['string', 'null'] },
  },
}, [{ key: { key: 1, effectiveFrom: -1 } }]);

print('Done. Collections: ' + db.getCollectionNames().join(', '));
