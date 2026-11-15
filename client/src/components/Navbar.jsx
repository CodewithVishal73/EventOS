import { useState, useEffect, useRef } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../lib/api';
import SyncStatus from './SyncStatus';
import LogoMark from '../ui/LogoMark';
import Button from '../ui/Button';
import Pill from '../ui/Pill';
import { features } from '../config/features';
import styles from './Navbar.module.css';

let lastUnreadFetchTime = 0;
const UNREAD_FETCH_COOLDOWN = 15000;

export default function Navbar() {
  const { user, organizerUser, logout } = useAuth();
  const socketCtx = useSocket();
  const socket = socketCtx?.socket;
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  const fetchUnreadCount = async (force = false) => {
    if (!user) return;
    const now = Date.now();
    const storedTime = Number(sessionStorage.getItem('eventos_last_unread_check') || 0);
    if (!force && (now - lastUnreadFetchTime < UNREAD_FETCH_COOLDOWN || now - storedTime < UNREAD_FETCH_COOLDOWN)) return;
    lastUnreadFetchTime = now;
    sessionStorage.setItem('eventos_last_unread_check', String(now));

    try {
      const res = await api.get('/me/notifications/unread-count');
      if (res.data?.success) {
        setUnreadCount(res.data.data.unreadCount || 0);
      }
    } catch {
      // Non-fatal if offline
    }
  };

  useEffect(() => {
    fetchUnreadCount();
  }, [user?._id]);

  useEffect(() => {
    if (!socket || !user) return;

    const handleNew = () => {
      setUnreadCount((prev) => prev + 1);
    };

    const handleReconnect = () => {
      fetchUnreadCount();
    };

    socket.on('notification:new', handleNew);
    socket.on('connect', handleReconnect);

    return () => {
      socket.off('notification:new', handleNew);
      socket.off('connect', handleReconnect);
    };
  }, [socket, user]);

  // Click outside to close account menu
  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [menuOpen]);

  const handleLogout = () => {
    setMenuOpen(false);
    logout();
    navigate('/login');
  };

  const initial = user?.name ? user.name.charAt(0).toUpperCase() : 'U';

  return (
    <header className={styles.navbar}>
      <div className={styles.inner}>
        <Link to="/" className={styles.wordmark}>
          <LogoMark size={28} />
          <span>EventOS</span>
        </Link>

        {/* Top navigation shows at most 4 items on one line, labels never wrap */}
        <nav className={styles.links}>
          <NavLink
            to="/events"
            className={({ isActive }) => `${styles.link} ${isActive ? styles.linkActive : ''}`}
          >
            Discover
          </NavLink>
          <NavLink
            to="/organizer/signup"
            className={({ isActive }) => `${styles.link} ${isActive ? styles.linkActive : ''}`}
          >
            Organize events
          </NavLink>
          {user && (
            <>
              <NavLink
                to="/my-tickets"
                className={({ isActive }) => `${styles.link} ${isActive ? styles.linkActive : ''}`}
              >
                My tickets
              </NavLink>
              <NavLink
                to="/my-reports"
                className={({ isActive }) => `${styles.link} ${isActive ? styles.linkActive : ''}`}
              >
                My reports
              </NavLink>
            </>
          )}
        </nav>

        <div className={styles.right}>
          {user ? (
            <div className={styles.userRow}>
              <Link
                to="/notifications"
                className={styles.bell}
                title="Notifications"
                aria-label={`Notifications ${unreadCount > 0 ? `(${unreadCount} unread)` : ''}`}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                  <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
                {unreadCount > 0 && (
                  <span className={styles.badge}>
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Link>

              {/* Account Menu under Avatar */}
              <div className={styles.menuWrapper} ref={menuRef}>
                <button
                  type="button"
                  className={styles.avatarBtn}
                  onClick={() => setMenuOpen(!menuOpen)}
                  aria-expanded={menuOpen}
                  aria-haspopup="true"
                  aria-label="Account menu"
                >
                  {initial}
                </button>

                {menuOpen && (
                  <div className={styles.dropdownMenu} role="menu">
                    <div className={styles.menuHeader}>
                      <span className={styles.menuName}>{user.name}</span>
                      <span className={styles.menuEmail}>{user.email}</span>
                      {user.college && (
                        <div style={{ marginTop: '4px' }}>
                          <Pill variant="neutral">{user.college.name}</Pill>
                        </div>
                      )}
                    </div>

                    {features.offline && (
                      <div style={{ padding: '6px 16px' }}>
                        <SyncStatus />
                      </div>
                    )}

                    <div className={styles.menuDivider} />

                    <Link
                      to="/profile"
                      className={styles.menuItem}
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                    >
                      Profile
                    </Link>

                    <Link
                      to="/volunteer"
                      className={styles.menuItem}
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                    >
                      Volunteer tools
                    </Link>

                    {(organizerUser || user?.role === 'organizer' || user?.role === 'admin') && (
                      <Link
                        to="/organizer/dashboard"
                        className={styles.menuItem}
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                      >
                        Organizer workspace
                      </Link>
                    )}

                    {(organizerUser?.role === 'admin' || user?.role === 'admin') && (
                      <Link
                        to="/admin/settings"
                        className={styles.menuItem}
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                      >
                        Admin
                      </Link>
                    )}

                    <div className={styles.menuDivider} />

                    <button
                      type="button"
                      className={styles.menuItem}
                      role="menuitem"
                      onClick={handleLogout}
                      style={{ color: 'var(--color-danger)' }}
                    >
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <Link to="/login" className={styles.signInBtn}>
                Sign in
              </Link>
              <Link to="/register" className={styles.signUpBtn}>
                Sign up
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
