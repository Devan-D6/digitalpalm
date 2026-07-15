// Thin fetch wrapper around the LHDN tax API.
const BASE = import.meta.env.VITE_API_URL || '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try { const body = await res.json(); msg = body.error || msg; } catch { /* ignore */ }
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  return res.json();
}

// Fetch a file endpoint and trigger a browser download (keeps the exact bytes
// and filename the server sends via Content-Disposition).
async function download(path, fallbackName) {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
    try { const b = await res.json(); msg = b.error || msg; } catch { /* ignore */ }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition') || '';
  const m = /filename="?([^"]+)"?/.exec(cd);
  const name = (m && m[1]) || fallbackName || 'download.txt';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click();
  a.remove(); URL.revokeObjectURL(url);
  return name;
}

export const api = {
  // employees
  listEmployees: (params = '') => request(`/employees${params}`),
  createEmployee: (data) => request('/employees', { method: 'POST', body: JSON.stringify(data) }),
  updateEmployee: (id, data) => request(`/employees/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteEmployee: (id) => request(`/employees/${id}`, { method: 'DELETE' }),

  // payroll
  calculate: (data) => request('/payroll/calculate', { method: 'POST', body: JSON.stringify(data) }),
  calculateFull: (data) => request('/payroll/calculate-full', { method: 'POST', body: JSON.stringify(data) }),
  calculateBatch: (inputs) => request('/payroll/calculate-batch', { method: 'POST', body: JSON.stringify({ inputs }) }),
  generate: (data) => request('/payroll/generate', { method: 'POST', body: JSON.stringify(data) }),
  generateAll: (year) => request('/payroll/generate-all', { method: 'POST', body: JSON.stringify({ year }) }),
  listPayroll: (params = '') => request(`/payroll${params}`),
  clearPayroll: (params = '') => request(`/payroll${params}`, { method: 'DELETE' }),

  // meta
  getSettings: () => request('/meta/settings'),
  updateSettings: (data) => request('/meta/settings', { method: 'PUT', body: JSON.stringify(data) }),
  getTaxBands: () => request('/meta/tax-bands'),
  updateTaxBands: (bands) => request('/meta/tax-bands', { method: 'PUT', body: JSON.stringify({ bands }) }),
  getDashboard: (year) => request(`/meta/dashboard?year=${year}`),

  // EA Form (C.P.8A)
  listEaForms: (params = '') => request(`/eaforms${params}`),
  getEaFormByEmployee: (employeeId, year) => request(`/eaforms/by-employee/${employeeId}?year=${year}`),
  generateEaForm: (data) => request('/eaforms/generate', { method: 'POST', body: JSON.stringify(data) }),
  saveEaForm: (data) => request('/eaforms', { method: 'POST', body: JSON.stringify(data) }),
  deleteEaForm: (id) => request(`/eaforms/${id}`, { method: 'DELETE' }),

  // CP8D
  listCp8d: (params = '') => request(`/cp8d${params}`),
  getCp8d: (id) => request(`/cp8d/${id}`),
  generateCp8d: (data) => request('/cp8d/generate', { method: 'POST', body: JSON.stringify(data) }),
  saveCp8d: (data) => request('/cp8d', { method: 'POST', body: JSON.stringify(data) }),
  deleteCp8d: (id) => request(`/cp8d/${id}`, { method: 'DELETE' }),
  exportCp8d: (id, format = 'txt') => download(`/cp8d/${id}/export?format=${format}`, `CP8D.${format === 'csv' ? 'csv' : 'txt'}`),

  // PCB per-employee file + e-CP39 bulk CSV
  downloadPcbFile: (employeeId, year, month) => download(`/payroll/pcb-file/${employeeId}?year=${year}&month=${month}`),
  getPcbDetail: (employeeId, year, month) => request(`/payroll/pcb-file/${employeeId}?year=${year}&month=${month}&format=json`),
  downloadEcp39: (year, month) => download(`/payroll/ecp39?year=${year}&month=${month}`),

  // PCB Calculator — saved scenarios
  listCalculations: (params = '') => request(`/pcb-calculations${params}`),
  getCalculation: (id) => request(`/pcb-calculations/${id}`),
  saveCalculation: (data) => request('/pcb-calculations', { method: 'POST', body: JSON.stringify(data) }),
  deleteCalculation: (id) => request(`/pcb-calculations/${id}`, { method: 'DELETE' }),

  // Import / Export — batches
  listImportBatches: () => request('/import-batches'),
  getImportBatch: (id) => request(`/import-batches/${id}`),
  saveImportBatch: (data) => request('/import-batches', { method: 'POST', body: JSON.stringify(data) }),
  deleteImportBatch: (id) => request(`/import-batches/${id}`, { method: 'DELETE' }),

  // Statutory rate versions (EPF/SOCSO/EIS/SKBBK) — Rate Updates
  listStatutoryRates: () => request('/statutory-rates'),
  getActiveStatutoryRate: () => request('/statutory-rates/active'),
  createStatutoryRate: (data) => request('/statutory-rates', { method: 'POST', body: JSON.stringify(data) }),
  updateStatutoryRate: (id, data) => request(`/statutory-rates/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  activateStatutoryRate: (id) => request(`/statutory-rates/${id}/activate`, { method: 'POST' }),
  deleteStatutoryRate: (id) => request(`/statutory-rates/${id}`, { method: 'DELETE' }),
};
