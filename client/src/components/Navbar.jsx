import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../lib/api';
import SyncStatus from './SyncStatus';

let lastUnreadFetchTime = 0;
const UNREAD_FETCH_COOLDOWN = 15000;

export default function Navbar() {
  const { user, organizerUser, logout } = useAuth();
  const socket = useSocket();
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

  // Real-time unread counter update & reconnect catch-up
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
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/" className="navbar-logo">
          <span className="navbar-logo-badge">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <circle cx="12" cy="12" r="10" fill="#eff6ff" stroke="#2563eb" strokeWidth="2" />
              <path d="M13 3L6 14H12L11 21L18 10H12L13 3Z" fill="#2563eb" />
            </svg>
          </span>
          <span className="navbar-logo-text">
            Event<span className="navbar-logo-accent">OS</span>
          </span>
        </Link>

        <nav className="navbar-links">
          <Link to="/events" className="navbar-link">
            Discover
          </Link>
          {user && (
            <>
              <Link to="/my-tickets" className="navbar-link">
                My Passes
              </Link>
              <Link to="/my-reports" className="navbar-link">
                My Reports
              </Link>
              <Link to="/profile" className="navbar-link">
                Profile
              </Link>
              <Link to="/volunteer" className="navbar-link" style={{ color: '#059669', fontWeight: 600 }}>
                🤝 Volunteer Tools
              </Link>
            </>
          )}
          {(organizerUser || user?.role === 'organizer' || user?.role === 'admin') && (
            <Link to="/organizer/dashboard" className="navbar-link" style={{ color: '#4f46e5', fontWeight: 700 }}>
              ⚡ Ops Portal ↗
            </Link>
          )}
          {(organizerUser?.role === 'admin' || user?.role === 'admin') && (
            <Link to="/admin/settings" className="navbar-link" style={{ color: '#db2777', fontWeight: 700 }}>
              ⚙️ Admin Panel
            </Link>
          )}
        </nav>

        <div className="navbar-right flex items-center gap-3">
          <SyncStatus />
          {user ? (
            <div className="navbar-user">
              <Link
                to="/notifications"
                className="navbar-bell-btn"
                title="Notifications"
                aria-label={`Notifications ${unreadCount > 0 ? `(${unreadCount} unread)` : ''}`}
                style={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '6px 8px',
                  borderRadius: '8px',
                  fontSize: '1.15rem',
                  color: '#475569',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  textDecoration: 'none',
                }}
              >
                <span>🔔</span>
                {unreadCount > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: '-4px',
                      right: '-4px',
                      background: '#ef4444',
                      color: '#ffffff',
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      minWidth: '18px',
                      height: '18px',
                      borderRadius: '999px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '0 4px',
                      boxShadow: '0 0 0 2px #ffffff',
                    }}
                  >
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Link>
              {user.college && (
                <span className="navbar-college-pill" title={`Affiliated with ${user.college.name}`}>
                  🏛️ {user.college.name}
                </span>
              )}
              <span className="navbar-role-pill">
                <span className="navbar-role-dot" style={{ background: '#2563eb' }} />
                <span className="navbar-username">{user.name.split(' ')[0]}</span>
              </span>
              <button className="btn btn-secondary btn-sm" onClick={handleLogout}>
                Sign Out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <Link to="/login" className="navbar-login-link">
                Login
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm">
                Get Started
              </Link>
            </div>
          )}
        </div>
      </div>

      <style>{`
        .navbar {
          position: sticky;
          top: 0;
          z-index: var(--z-header);
          background: rgba(255, 255, 255, 0.9);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          border-bottom: 1px solid var(--color-border);
        }
        .navbar-inner {
          max-width: 1200px;
          margin: 0 auto;
          padding: 0 var(--sp-4);
          height: 68px;
          display: flex;
          align-items: center;
          gap: var(--sp-6);
        }
        .navbar-logo {
          display: flex;
          align-items: center;
          gap: var(--sp-2);
          font-weight: 800;
          font-size: 1.3rem;
          color: #0f172a;
          letter-spacing: -0.03em;
          flex-shrink: 0;
        }
        .navbar-logo-badge {
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .navbar-logo-accent {
          color: var(--color-primary);
        }
        .navbar-links {
          display: flex;
          align-items: center;
          gap: var(--sp-2);
          flex: 1;
        }
        .navbar-link {
          padding: 6px 14px;
          border-radius: var(--radius-full);
          font-size: 0.875rem;
          font-weight: 500;
          color: var(--color-text-secondary);
          transition: all var(--transition-fast);
        }
        .navbar-link:hover {
          color: var(--color-text-primary);
          background: var(--color-surface-2);
        }
        .navbar-right {
          margin-left: auto;
          flex-shrink: 0;
        }
        .navbar-login-link {
          font-size: 0.875rem;
          font-weight: 600;
          color: var(--color-text-secondary);
          padding: 6px 12px;
          transition: color var(--transition-fast);
        }
        .navbar-login-link:hover {
          color: var(--color-text-primary);
        }
        .navbar-user {
          display: flex;
          align-items: center;
          gap: var(--sp-3);
        }
        .navbar-college-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          background: #eff6ff;
          border: 1px solid #bfdbfe;
          color: #1d4ed8;
          font-size: 0.75rem;
          font-weight: 700;
          padding: 3px 10px;
          border-radius: var(--radius-full);
        }
        .navbar-role-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: var(--color-surface-2);
          border: 1px solid var(--color-border);
          padding: 4px 12px;
          border-radius: var(--radius-full);
          font-size: 0.825rem;
          font-weight: 600;
          color: var(--color-text-primary);
        }
        .navbar-role-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
        }
        @media (max-width: 640px) {
          .navbar-links { display: none; }
          .navbar-college-pill { display: none; }
        }
      `}</style>
    </header>
  );
}
