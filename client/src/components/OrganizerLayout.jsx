import { Outlet, Link, NavLink, useNavigate, Navigate } from 'react-router-dom';
import { LayoutDashboard, Plus, Building2, Settings, ExternalLink, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import LogoMark from '../ui/LogoMark';
import Pill from '../ui/Pill';
import Button from '../ui/Button';

export default function OrganizerLayout() {
  const { organizerUser, user, organizerLogout, logout, loading, isAdmin } = useAuth();
  const navigate = useNavigate();

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100dvh', background: 'var(--color-paper)' }}>
        <div style={{ fontSize: 'var(--text-sm)', color: 'var(--color-muted)' }}>Loading Operations Command...</div>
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
    <div className="organizer-app" style={{ minHeight: '100dvh', background: 'var(--color-paper)' }}>
      {/* Top Ops Navigation Bar */}
      <header className="org-navbar">
        <div className="org-navbar-inner">
          <Link to="/organizer/dashboard" className="org-logo">
            <LogoMark size={22} />
            <span>
              EventOS <span className="org-badge">OPS</span>
            </span>
          </Link>

          <nav className="org-nav-links">
            <NavLink to="/organizer/dashboard" end className={({ isActive }) => `org-nav-link${isActive ? ' active' : ''}`}>
              <LayoutDashboard size={14} style={{ marginRight: '6px' }} />
              Dashboard
            </NavLink>
            <NavLink to="/organizer/events/new" className={({ isActive }) => `org-nav-link${isActive ? ' active' : ''}`}>
              <Plus size={14} style={{ marginRight: '6px' }} />
              Create Event
            </NavLink>
            {isAdmin && (
              <NavLink to="/organizer/admin/colleges" className={({ isActive }) => `org-nav-link${isActive ? ' active' : ''}`}>
                <Building2 size={14} style={{ marginRight: '6px' }} />
                Colleges & Invites
              </NavLink>
            )}
            {isAdmin && (
              <NavLink to="/organizer/admin/settings" className={({ isActive }) => `org-nav-link${isActive ? ' active' : ''}`}>
                <Settings size={14} style={{ marginRight: '6px' }} />
                Admin Settings
              </NavLink>
            )}
            <Link to="/events" className="org-nav-link" target="_blank" rel="noreferrer" style={{ color: 'var(--color-muted)' }}>
              <span>Attendee Portal</span>
              <ExternalLink size={12} style={{ marginLeft: '4px' }} />
            </Link>
          </nav>

          <div className="org-navbar-right">
            {effectiveUser.college && (
              <span className="org-college-pill">
                <Building2 size={12} style={{ color: 'var(--color-accent)' }} />
                <span>{effectiveUser.college.name || 'Affiliated'}</span>
              </span>
            )}
            <span className="org-user-pill">
              <span className="org-role-dot" style={{ background: effectiveUser.role === 'admin' ? 'var(--color-danger)' : 'var(--color-accent)' }} />
              <strong>{effectiveUser?.name ? effectiveUser.name.split(' ')[0] : (effectiveUser?.email?.split('@')[0] || 'Admin')}</strong>
              <small style={{ color: 'var(--color-muted)', fontSize: 'var(--text-xs)', textTransform: 'capitalize' }}>
                ({effectiveUser.role})
              </small>
            </span>
            <Button variant="secondary" size="sm" onClick={handleLogout}>
              Sign Out
            </Button>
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
          background: var(--color-paper);
          border-bottom: 1px solid var(--color-border);
        }
        .org-navbar-inner {
          max-width: 1300px;
          margin: 0 auto;
          padding: 0 var(--space-4);
          height: 56px;
          display: flex;
          align-items: center;
          gap: var(--space-4);
        }
        .org-logo {
          display: flex;
          align-items: center;
          gap: 8px;
          font-weight: 700;
          font-size: var(--text-base);
          color: var(--color-ink);
          text-decoration: none;
        }
        .org-badge {
          font-size: 10px;
          font-weight: 700;
          background: var(--color-ink);
          color: var(--color-paper);
          padding: 1px 5px;
          border-radius: var(--radius-sm);
          letter-spacing: 0.05em;
          font-family: var(--font-mono);
        }
        .org-nav-links {
          display: flex;
          align-items: center;
          gap: var(--space-1);
          flex: 1;
        }
        .org-nav-link {
          display: inline-flex;
          align-items: center;
          padding: 6px 10px;
          border-radius: var(--radius-sm);
          font-size: var(--text-xs);
          font-weight: 600;
          color: var(--color-ink-2);
          text-decoration: none;
        }
        .org-nav-link:hover {
          color: var(--color-ink);
          background: var(--color-paper-2);
        }
        .org-nav-link.active {
          color: var(--color-ink);
          background: var(--color-paper-2);
          border-bottom: 2px solid var(--color-accent);
        }
        .org-navbar-right {
          margin-left: auto;
          display: flex;
          align-items: center;
          gap: var(--space-3);
        }
        .org-college-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: var(--text-xs);
          font-weight: 500;
          background: var(--color-paper-2);
          border: 1px solid var(--color-border);
          padding: 2px 8px;
          border-radius: var(--radius-sm);
          color: var(--color-ink-2);
        }
        .org-user-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: var(--text-xs);
          color: var(--color-ink);
        }
        .org-role-dot {
          width: 6px;
          height: 6px;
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
