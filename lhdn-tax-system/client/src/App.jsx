import { useState, useEffect } from 'react';
import { api } from './api.js';
import Sidebar from './components/Sidebar.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Employees from './pages/Employees.jsx';
import Payroll from './pages/Payroll.jsx';
import Calculator from './pages/Calculator.jsx';
import Settings from './pages/Settings.jsx';
import TaxRates from './pages/TaxRates.jsx';
import ImportExport from './pages/ImportExport.jsx';
import Statutory from './pages/Statutory.jsx';
import EAForm from './pages/EAForm.jsx';
import CP8D from './pages/CP8D.jsx';
import RateUpdates from './pages/RateUpdates.jsx';

const TITLES = {
  dashboard: ['Dashboard', 'PCB / MTD overview for the year of assessment'],
  employees: ['Employees', 'Employee master data and statutory profile'],
  payroll: ['Payroll & PCB', 'Generated 12-month monthly tax deduction schedule'],
  calculator: ['PCB Calculator', 'Estimate monthly tax deduction for any scenario'],
  importexport: ['Import / Export', 'Bulk PCB calculation from a roster file (Excel / CSV)'],
  eaform: ['EA Form (C.P.8A)', 'Annual statement of remuneration per employee'],
  cp8d: ['CP8D', 'Statement of remuneration for all employees (with Form E)'],
  taxrates: ['Tax Rates', 'Resident progressive bands and statutory reliefs'],
  statutory: ['Statutory Tables', 'EPF, SOCSO, SOCSO Lindung 24 (SKBBK) and EIS / SIP schedules'],
  rateupdates: ['Rate Updates', 'Edit tax bands, reliefs and statutory rates when the government revises them'],
  settings: ['Settings', 'Reliefs, rates and year of assessment'],
};

export default function App() {
  const [view, setView] = useState('dashboard');
  const [settings, setSettings] = useState(null);

  const loadSettings = () => api.getSettings().then(setSettings).catch(() => {});
  useEffect(() => { loadSettings(); }, []);

  const ya = settings?.yearOfAssessment || new Date().getFullYear();
  const [title, sub] = TITLES[view] || ['', ''];

  return (
    <div className="app">
      <Sidebar view={view} onNavigate={setView} />
      <div className="main">
        <div className="topbar">
          <div>
            <h1>{title}</h1>
            <p>{sub}</p>
          </div>
          <span className="ya-pill">Year of Assessment {ya}</span>
        </div>
        <div className="content">
          {view === 'dashboard' && <Dashboard year={ya} />}
          {view === 'employees' && <Employees />}
          {view === 'payroll' && <Payroll year={ya} />}
          {view === 'calculator' && <Calculator settings={settings} year={ya} />}
          {view === 'importexport' && <ImportExport year={ya} />}
          {view === 'eaform' && <EAForm year={ya} />}
          {view === 'cp8d' && <CP8D year={ya} />}
          {view === 'taxrates' && <TaxRates settings={settings} />}
          {view === 'statutory' && <Statutory />}
          {view === 'rateupdates' && <RateUpdates />}
          {view === 'settings' && <Settings settings={settings} onSaved={loadSettings} />}
        </div>
      </div>
    </div>
  );
}
