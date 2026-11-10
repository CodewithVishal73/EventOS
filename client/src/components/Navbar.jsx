import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../lib/api';
import SyncStatus from './SyncStatus';
import LogoMark from '../ui/LogoMark';
import Button from '../ui/Button';
import Pill from '../ui/Pill';
import styles from './Navbar.module.css';

let lastUnreadFetchTime = 0;
const UNREAD_FETCH_COOLDOWN = 15000;

export default function Navbar() {
  const { user, organizerUser, logout } = useAuth();
  const socketCtx = useSocket();
  const socket = socketCtx?.socket;
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);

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

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className={styles.navbar}>
      <div className={styles.inner}>
        <Link to="/" className={styles.wordmark}>
          <LogoMark size={28} />
          <span>EventOS</span>
        </Link>

        <nav className={styles.links}>
          <Link to="/events" className={styles.link}>
            Discover
          </Link>
          {user && (
            <>
              <Link to="/my-tickets" className={styles.link}>
                My tickets
              </Link>
              <Link to="/my-reports" className={styles.link}>
                My reports
              </Link>
              <Link to="/profile" className={styles.link}>
                Profile
              </Link>
              <Link to="/volunteer" className={styles.link}>
                Volunteer
              </Link>
            </>
          )}
          {(organizerUser || user?.role === 'organizer' || user?.role === 'admin') && (
            <Link to="/organizer/dashboard" className={styles.link}>
              Organizer workspace
            </Link>
          )}
          {(organizerUser?.role === 'admin' || user?.role === 'admin') && (
            <Link to="/admin/settings" className={styles.link}>
              Admin
            </Link>
          )}
        </nav>

        <div className={styles.right}>
          <SyncStatus />
          {user ? (
            <div className={styles.userRow}>
              <Link
                to="/notifications"
                className={styles.bell}
                title="Notifications"
                aria-label={`Notifications ${unreadCount > 0 ? `(${unreadCount} unread)` : ''}`}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                  <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
                {unreadCount > 0 && (
                  <span className={styles.badge}>
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Link>
              {user.college && (
                <Pill variant="neutral">{user.college.name}</Pill>
              )}
              <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--color-ink)' }}>
                {user.name.split(' ')[0]}
              </span>
              <Button variant="secondary" size="sm" onClick={handleLogout}>
                Sign out
              </Button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
              <Button as={Link} to="/login" variant="ghost">
                Sign in
              </Button>
              <Button as={Link} to="/register" variant="primary">
                Sign up
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
