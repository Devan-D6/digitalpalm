import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { connectDB } from './config/db.js';
import employeesRouter from './routes/employees.js';
import payrollRouter from './routes/payroll.js';
import metaRouter from './routes/meta.js';
import eaFormsRouter from './routes/eaforms.js';
import cp8dRouter from './routes/cp8d.js';
import calculationsRouter from './routes/calculations.js';
import importsRouter from './routes/imports.js';
import ratesRouter from './routes/rates.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (req, res) => res.json({ ok: true, service: 'lhdn-tax-api' }));

app.use('/api/employees', employeesRouter);
app.use('/api/payroll', payrollRouter);
app.use('/api/meta', metaRouter);
app.use('/api/eaforms', eaFormsRouter);
app.use('/api/cp8d', cp8dRouter);
app.use('/api/pcb-calculations', calculationsRouter);
app.use('/api/import-batches', importsRouter);
app.use('/api/statutory-rates', ratesRouter);

// 404
app.use((req, res) => res.status(404).json({ error: 'Not found' }));

// Centralised error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Server error' });
});

const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => {
    app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('Failed to connect to MongoDB:', err.message);
    process.exit(1);
  });
