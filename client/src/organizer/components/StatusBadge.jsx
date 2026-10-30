export default function StatusBadge({ status, type = 'status', className = '' }) {
  if (!status) return null;

  const normalized = String(status).toLowerCase();

  // Status mapping
  const statusStyles = {
    draft: { bg: '#f1f5f9', color: '#475569', label: 'Draft' },
    published: { bg: '#e0e7ff', color: '#4338ca', label: 'Published' },
    live: { bg: '#dcfce7', color: '#15803d', label: '🔴 Live Now' },
    completed: { bg: '#f1f5f9', color: '#64748b', label: 'Completed' },
    cancelled: { bg: '#fee2e2', color: '#b91c1c', label: 'Cancelled' },
    // Visibility
    public: { bg: '#dcfce7', color: '#15803d', label: '🌐 Public' },
    college: { bg: '#eff6ff', color: '#1d4ed8', label: '🏛️ College' },
    private: { bg: '#fef3c7', color: '#b45309', label: '🔒 Private' },
    // Registration
    registered: { bg: '#dcfce7', color: '#15803d', label: 'Registered' },
    waitlisted: { bg: '#fef3c7', color: '#b45309', label: 'Waitlisted' },
    // Roles
    owner: { bg: '#fae8ff', color: '#86198f', label: 'Owner' },
    editor: { bg: '#e0e7ff', color: '#4338ca', label: 'Editor' },
    ops: { bg: '#ffedd5', color: '#c2410c', label: 'Ops' },
    volunteer: { bg: '#e0f2fe', color: '#0369a1', label: 'Volunteer' },
    viewer: { bg: '#f1f5f9', color: '#475569', label: 'Viewer' },
    admin: { bg: '#fce7f3', color: '#be185d', label: 'Admin' },
  };

  const style = statusStyles[normalized] || {
    bg: '#f1f5f9',
    color: '#475569',
    label: status,
  };

  return (
    <span
      className={`status-badge ${className}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '0.2rem 0.55rem',
        borderRadius: '9999px',
        fontSize: '0.75rem',
        fontWeight: 600,
        backgroundColor: style.bg,
        color: style.color,
        letterSpacing: '0.02em',
        lineHeight: 1.2,
      }}
    >
      {style.label}
    </span>
  );
}

