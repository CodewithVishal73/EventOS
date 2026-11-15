import { Outlet, Link, NavLink, useNavigate, Navigate } from 'react-router-dom';
import { LayoutDashboard, Plus, Building2, Settings, ExternalLink, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import LogoMark from '../ui/LogoMark';
import Pill from '../ui/Pill';
import Button from '../ui/Button';
import Footer from '../ui/Footer';
import styles from './OrganizerLayout.module.css';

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
    <div style={{ minHeight: '100dvh', background: 'var(--color-paper)' }}>
      {/* Top Ops Navigation Bar */}
      <header className={styles.navbar}>
        <div className={styles.inner}>
          <Link to="/organizer/dashboard" className={styles.logo}>
            <LogoMark size={22} />
            <span>
              EventOS <span className={styles.badge}>OPS</span>
            </span>
          </Link>

          <nav className={styles.navLinks}>
            <NavLink to="/organizer/dashboard" end className={({ isActive }) => `${styles.navLink}${isActive ? ` ${styles.active}` : ''}`}>
              <LayoutDashboard size={14} style={{ marginRight: '6px' }} />
              Dashboard
            </NavLink>
            <NavLink to="/organizer/events/new" className={({ isActive }) => `${styles.navLink}${isActive ? ` ${styles.active}` : ''}`}>
              <Plus size={14} style={{ marginRight: '6px' }} />
              Create Event
            </NavLink>
            {isAdmin && (
              <NavLink to="/organizer/admin/colleges" className={({ isActive }) => `${styles.navLink}${isActive ? ` ${styles.active}` : ''}`}>
                <Building2 size={14} style={{ marginRight: '6px' }} />
                Colleges & Invites
              </NavLink>
            )}
            {isAdmin && (
              <NavLink to="/organizer/admin/settings" className={({ isActive }) => `${styles.navLink}${isActive ? ` ${styles.active}` : ''}`}>
                <Settings size={14} style={{ marginRight: '6px' }} />
                Admin Settings
              </NavLink>
            )}
            <Link to="/events" className={styles.navLink} target="_blank" rel="noreferrer" style={{ color: 'var(--color-muted)' }}>
              <span>Attendee Portal</span>
              <ExternalLink size={12} style={{ marginLeft: '4px' }} />
            </Link>
          </nav>

          <div className={styles.right}>
            {effectiveUser.college && (
              <span className={styles.collegePill}>
                <Building2 size={12} style={{ color: 'var(--color-accent)' }} />
                <span>{effectiveUser.college.name || 'Affiliated'}</span>
              </span>
            )}
            <span className={styles.userPill}>
              <span className={styles.roleDot} style={{ background: effectiveUser.role === 'admin' ? 'var(--color-danger)' : 'var(--color-accent)' }} />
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
      <main className={styles.mainContent}>
        <Outlet />
      </main>

      <Footer />
    </div>
  );
}
