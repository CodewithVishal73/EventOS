import { Outlet, Link, NavLink, useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function OrganizerLayout() {
  const { organizerUser, user, organizerLogout, logout, loading, isAdmin } = useAuth();
  const navigate = useNavigate();

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100dvh' }}>
        <div className="spinner spinner-lg" />
      </div>
    );
  }

  // Server remains the ultimate authority, but guard route client-side
  // Admin accounts are permitted across both attendee and organizer portal contexts
  const effectiveUser = organizerUser || (user?.role === 'admin' ? user : null);
  const hasToken = Boolean(
    localStorage.getItem('eventos_organizer_token') ||
    (user?.role === 'admin' && localStorage.getItem('eventos_token'))
  );

  if (!effectiveUser || !hasToken || !['organizer', 'admin'].includes(effectiveUser.role)) {
    const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
    const returnParam = currentPath && currentPath !== '/' ? `?returnTo=${encodeURIComponent(currentPath)}` : '';
    return <Navigate to={`/organizer/login${returnParam}`} replace />;
  }

  const handleLogout = () => {
    if (organizerUser) organizerLogout();
    if (user?.role === 'admin') logout();
    navigate('/organizer/login');
  };

  return (
    <div className="organizer-app" style={{ minHeight: '100dvh', background: 'var(--color-bg, #f8fafc)' }}>
      {/* Top Ops Navigation Bar */}
      <header className="org-navbar">
        <div className="org-navbar-inner">
          <Link to="/organizer/dashboard" className="org-logo">
            <span className="org-logo-icon">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" fill="#e0e7ff" stroke="#4f46e5" strokeWidth="2" />
                <path d="M12 2L2 7L12 12L22 7L12 2Z" fill="#4f46e5" />
                <path d="M2 17L12 22L22 17" stroke="#4f46e5" strokeWidth="2" strokeLinecap="round" />
                <path d="M2 12L12 17L22 12" stroke="#4f46e5" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </span>
            <span>
              Event<span style={{ color: '#4f46e5' }}>OS</span> <span className="org-badge">OPS</span>
            </span>
          </Link>

          <nav className="org-nav-links">
            <NavLink to="/organizer/dashboard" end className={({ isActive }) => `org-nav-link${isActive ? ' active' : ''}`}>
              📊 Dashboard
            </NavLink>
            <NavLink to="/organizer/events/new" className={({ isActive }) => `org-nav-link${isActive ? ' active' : ''}`}>
              ➕ Create Event
            </NavLink>
            {isAdmin && (
              <NavLink to="/organizer/admin/colleges" className={({ isActive }) => `org-nav-link${isActive ? ' active' : ''}`}>
                🏛️ Colleges & Invites
              </NavLink>
            )}
            {isAdmin && (
              <NavLink to="/organizer/admin/settings" className={({ isActive }) => `org-nav-link${isActive ? ' active' : ''}`}>
                ⚙️ Master Admin & SMTP
              </NavLink>
            )}
            <Link to="/events" className="org-nav-link" target="_blank" rel="noreferrer" style={{ color: '#64748b' }}>
              🌐 Attendee Portal ↗
            </Link>
          </nav>

          <div className="org-navbar-right">
            {effectiveUser.college && (
              <span className="org-college-pill">
                🏛️ {effectiveUser.college.name || 'Affiliated'}
              </span>
            )}
            <span className="org-user-pill">
              <span className="org-role-dot" style={{ background: effectiveUser.role === 'admin' ? '#ec4899' : '#4f46e5' }} />
              <strong>{effectiveUser?.name ? effectiveUser.name.split(' ')[0] : (effectiveUser?.email?.split('@')[0] || 'Admin')}</strong>
              <small style={{ color: '#64748b', fontSize: '0.75rem', textTransform: 'capitalize' }}>
                ({effectiveUser.role})
              </small>
            </span>
            <button className="btn btn-secondary btn-sm" onClick={handleLogout}>
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="org-main-content">
        <Outlet />
      </main>

      <style>{`
        .org-navbar {
          position: sticky;
          top: 0;
          z-index: 100;
          background: #ffffff;
          border-bottom: 1px solid #e2e8f0;
          box-shadow: 0 1px 3px rgba(0,0,0,0.02);
        }
        .org-navbar-inner {
          max-width: 1300px;
          margin: 0 auto;
          padding: 0 1.25rem;
          height: 64px;
          display: flex;
          align-items: center;
          gap: 1.5rem;
        }
        .org-logo {
          display: flex;
          align-items: center;
          gap: 8px;
          font-weight: 800;
          font-size: 1.25rem;
          color: #0f172a;
          text-decoration: none;
        }
        .org-badge {
          font-size: 0.7rem;
          font-weight: 800;
          background: #4f46e5;
          color: #ffffff;
          padding: 2px 6px;
          border-radius: 4px;
          letter-spacing: 0.05em;
        }
        .org-nav-links {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          flex: 1;
        }
        .org-nav-link {
          padding: 6px 12px;
          border-radius: 6px;
          font-size: 0.875rem;
          font-weight: 600;
          color: #475569;
          text-decoration: none;
          transition: all 0.15s ease;
        }
        .org-nav-link:hover {
          color: #0f172a;
          background: #f1f5f9;
        }
        .org-nav-link.active {
          color: #4f46e5;
          background: #eef2ff;
        }
        .org-navbar-right {
          margin-left: auto;
          display: flex;
          align-items: center;
          gap: 0.75rem;
        }
        .org-college-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 0.8rem;
          font-weight: 600;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          padding: 4px 10px;
          border-radius: 20px;
          color: #334155;
        }
        .org-user-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 0.85rem;
          color: #0f172a;
        }
        .org-role-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
        }
        @media (max-width: 768px) {
          .org-college-pill { display: none; }
          .org-nav-links { overflow-x: auto; }
        }
      `}</style>
    </div>
  );
}

