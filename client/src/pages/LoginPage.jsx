import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Keep fields clean on mount and prevent aggressive browser autofill
  useEffect(() => {
    setForm({ email: '', password: '' });
  }, []);

  const handleChange = (e) => {
    const field = e.target.dataset.field || e.target.name;
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(form.email.trim(), form.password);
      toast.success('Welcome back!', `Logged in as ${user.name}`);
      if (user.role === 'admin') {
        navigate('/admin/settings');
      } else {
        navigate('/events');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="el-auth-page animate-fade-in">
      <div className="el-auth-layout">
        {/* Left Form Column */}
        <div className="el-auth-form-column">
          <div className="el-auth-form-inner">
            {/* Logo */}
            <Link to="/" className="el-auth-logo">
              <span className="el-auth-logo-badge">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="10" fill="#eff6ff" stroke="#2563eb" strokeWidth="2" />
                  <path d="M13 3L6 14H12L11 21L18 10H12L13 3Z" fill="#2563eb" />
                </svg>
              </span>
              <span>
                Event<span className="el-auth-logo-accent">OS</span>
              </span>
            </Link>

            <h1 className="el-auth-title">Attendee Sign In</h1>
            <p className="el-auth-subtitle">Sign in to view your tickets, schedules, and college event passes</p>

            {error && (
              <div className="el-auth-error">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="el-auth-form" autoComplete="off">
              {/* Autofill traps to prevent browser credential managers from pre-filling fields automatically */}
              {/* Decoy credential inputs to absorb browser autofill managers on initial render */}
              <div style={{ position: 'absolute', opacity: 0, height: 0, width: 0, pointerEvents: 'none', overflow: 'hidden' }} aria-hidden="true">
                <input type="text" name="username_decoy" tabIndex={-1} autoComplete="username" />
                <input type="password" name="password_decoy" tabIndex={-1} autoComplete="current-password" />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="login-email">Attendee Email Address</label>
                <input
                  id="login-email"
                  name="auth_user_identity"
                  data-field="email"
                  type="text"
                  className="form-control"
                  placeholder="name@institution.edu"
                  value={form.email}
                  onChange={handleChange}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck="false"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  required
                />
              </div>

              <div className="form-group">
                <div className="flex items-center justify-between">
                  <label className="form-label" htmlFor="login-password">Password</label>
                  <Link to="/forgot-password" className="el-auth-forgot">Forgot password?</Link>
                </div>
                <div className="el-password-input-wrapper">
                  <input
                    id="login-password"
                    name="auth_user_secret"
                    data-field="password"
                    type="text"
                    style={{
                      WebkitTextSecurity: showPassword ? 'none' : 'disc',
                      textSecurity: showPassword ? 'none' : 'disc',
                    }}
                    className="form-control"
                    placeholder="••••••••"
                    value={form.password}
                    onChange={handleChange}
                    autoComplete="new-password"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck="false"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-form-type="other"
                    required
                  />
                  <button
                    type="button"
                    className="el-password-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                    tabIndex={-1}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? '👁️' : '👁️‍🗨️'}
                  </button>
                </div>
              </div>

              <button
                id="login-submit"
                type="submit"
                className="btn btn-primary btn-full el-auth-submit-btn"
                disabled={loading}
              >
                {loading ? <><span className="spinner" /> Signing In...</> : 'Sign In as Attendee'}
              </button>
            </form>

            <div className="el-auth-footer">
              Don't have an account? <Link to="/register" className="el-auth-link">Sign Up</Link>
              <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid #f1f5f9' }}>
                <span style={{ color: '#64748b', fontSize: '0.85rem' }}>Are you an event staff or college organizer? </span>
                <Link to="/organizer/login" className="el-auth-link" style={{ fontWeight: 700 }}>
                  Organizer Portal Sign In →
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Right Art Banner Column */}
        <div className="el-auth-banner-column">
          <div className="el-auth-gradient-art" />
          <div className="el-auth-quote-card">
            <div className="el-quote-mark">“</div>
            <p className="el-quote-text">
              The most resilient event management and gate operations platform we’ve ever used. Offline packs saved our entire hackathon when cell towers dropped.
            </p>
            <div className="el-quote-author">
              <div className="el-author-name">Dr. Rajeshwari Sengupta</div>
              <div className="el-author-title">Dean of Student Affairs, Premier Technical Institute</div>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        .el-auth-page {
          min-height: 100dvh;
          background: #ffffff;
          display: flex;
        }
        .el-auth-layout {
          display: grid;
          grid-template-columns: 1fr 1.15fr;
          width: 100%;
          min-height: 100dvh;
        }
        @media (max-width: 900px) {
          .el-auth-layout {
            grid-template-columns: 1fr;
          }
          .el-auth-banner-column {
            display: none !important;
          }
        }
        .el-auth-form-column {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 3rem 2rem;
          background: #ffffff;
        }
        .el-auth-form-inner {
          width: 100%;
          max-width: 420px;
        }
        .el-auth-logo {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-size: 1.35rem;
          font-weight: 800;
          color: #0f172a;
          margin-bottom: 2rem;
          letter-spacing: -0.03em;
        }
        .el-auth-logo-badge {
          display: flex;
        }
        .el-auth-logo-accent {
          color: #2563eb;
        }
        .el-auth-title {
          font-size: 1.85rem;
          font-weight: 900;
          color: #0f172a;
          letter-spacing: -0.03em;
          margin-bottom: 0.5rem;
        }
        .el-auth-subtitle {
          font-size: 0.95rem;
          color: #64748b;
          margin-bottom: 2rem;
        }
        .el-auth-error {
          display: flex;
          align-items: center;
          gap: 8px;
          background: #fef2f2;
          border: 1px solid #fecaca;
          color: #b91c1c;
          padding: 10px 14px;
          border-radius: var(--radius-md);
          font-size: 0.85rem;
          margin-bottom: 1.5rem;
        }
        .el-password-input-wrapper {
          position: relative;
        }
        .el-password-toggle {
          position: absolute;
          right: 12px;
          top: 50%;
          transform: translateY(-50%);
          background: none;
          border: none;
          cursor: pointer;
          font-size: 1rem;
          opacity: 0.6;
        }
        .el-password-toggle:hover { opacity: 1; }
        .el-auth-forgot {
          font-size: 0.8rem;
          color: #2563eb;
          cursor: pointer;
          font-weight: 500;
        }
        .el-auth-forgot:hover { text-decoration: underline; }
        .el-auth-submit-btn {
          margin-top: 1rem;
          padding: 0.85rem;
          font-size: 0.95rem;
          font-weight: 700;
          border-radius: var(--radius-md);
        }
        .el-auth-footer {
          text-align: center;
          font-size: 0.9rem;
          color: #64748b;
          margin-top: 1.75rem;
        }
        .el-auth-link {
          color: #2563eb;
          font-weight: 600;
        }
        .el-auth-link:hover { text-decoration: underline; }
        
        
        
        
        
        .el-auth-banner-column {
          position: relative;
          background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 40%, #06b6d4 100%);
          display: flex;
          align-items: flex-end;
          padding: 4rem;
          overflow: hidden;
        }
        .el-auth-gradient-art {
          position: absolute;
          inset: 0;
          background: radial-gradient(circle at 80% 20%, rgba(255,255,255,0.2) 0%, transparent 60%),
                      radial-gradient(circle at 20% 80%, rgba(37,99,235,0.4) 0%, transparent 70%);
          filter: blur(40px);
        }
        .el-auth-quote-card {
          position: relative;
          z-index: 2;
          background: rgba(15, 23, 42, 0.45);
          backdrop-filter: blur(24px);
          -webkit-backdrop-filter: blur(24px);
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: 20px;
          padding: 2.25rem;
          color: #ffffff;
          max-width: 520px;
          box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.35);
        }
        .el-quote-mark {
          font-size: 3rem;
          font-family: Georgia, serif;
          line-height: 1;
          color: #93c5fd;
          margin-bottom: 0.5rem;
        }
        .el-quote-text {
          font-size: 1.15rem;
          line-height: 1.6;
          font-weight: 500;
          margin-bottom: 1.5rem;
          color: #f8fafc;
        }
        .el-author-name {
          font-size: 0.95rem;
          font-weight: 700;
          color: #ffffff;
        }
        .el-author-title {
          font-size: 0.8rem;
          color: #cbd5e1;
          margin-top: 2px;
        }
      `}</style>
    </div>
  );
}
