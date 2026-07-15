const NAV = [
  { id: 'dashboard', label: 'Dashboard', ic: '▦' },
  { id: 'employees', label: 'Employees', ic: '👤' },
  { id: 'payroll', label: 'Payroll & PCB', ic: '▤' },
  { id: 'calculator', label: 'PCB Calculator', ic: '∑' },
  { id: 'importexport', label: 'Import / Export', ic: '⇅' },
  { id: 'eaform', label: 'EA Form (C.P.8A)', ic: '🧾' },
  { id: 'cp8d', label: 'CP8D', ic: '📑' },
  { id: 'taxrates', label: 'Tax Rates', ic: '%' },
  { id: 'statutory', label: 'Statutory Tables', ic: '🛡' },
  { id: 'rateupdates', label: 'Rate Updates', ic: '✎' },
  { id: 'settings', label: 'Settings', ic: '⚙' },
];

export default function Sidebar({ view, onNavigate }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">PCB</div>
        <div className="brand-text">
          <strong>LHDN Tax System</strong>
          <span>MTD / PCB Estimator</span>
        </div>
      </div>
      {NAV.map((n) => (
        <div
          key={n.id}
          className={`nav-item ${view === n.id ? 'active' : ''}`}
          onClick={() => onNavigate(n.id)}
        >
          <span className="ic">{n.ic}</span>
          {n.label}
        </div>
      ))}
      <div className="sidebar-foot">
        Estimator only. Confirm final figures against HASiL e-PCB / e-CP39 before submission.
      </div>
    </aside>
  );
}
