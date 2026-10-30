import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function OrganizerLoginPage() {
  const { organizerLogin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const org = await organizerLogin(form.email, form.password);
      toast.success('Welcome to Ops Command!', `Signed in as ${org.name}`);
      navigate('/organizer/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid credentials or unauthorized account.');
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
            <Link to="/" className="el-auth-logo">
              <span className="el-auth-logo-badge">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="10" fill="#eff6ff" stroke="#4f46e5" strokeWidth="2" />
                  <path d="M12 2L2 7L12 12L22 7L12 2Z" fill="#4f46e5" />
                  <path d="M2 17L12 22L22 17" stroke="#4f46e5" strokeWidth="2" strokeLinecap="round" />
                  <path d="M2 12L12 17L22 12" stroke="#4f46e5" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </span>
              <span>
                Event<span style={{ color: '#4f46e5' }}>OS</span> <span style={{ fontSize: '0.8rem', fontWeight: 700, padding: '2px 8px', background: '#eef2ff', color: '#4338ca', borderRadius: '4px', marginLeft: '6px' }}>OPS PORTAL</span>
              </span>
            </Link>

            <h1 className="el-auth-title" style={{ fontSize: '1.8rem' }}>Organizer Sign In</h1>
            <p className="el-auth-subtitle">Command center access for verified organizers and campus leads</p>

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

            <form onSubmit={handleSubmit} className="el-auth-form">
              <div className="form-group">
                <label className="form-label" htmlFor="org-email">Organizer / Admin Email</label>
                <input
                  id="org-email"
                  name="email"
                  type="email"
                  className="form-control"
                  placeholder="organizer@college.edu"
                  value={form.email}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="form-group">
                <div className="flex items-center justify-between">
                  <label className="form-label" htmlFor="org-password">Password</label>
                  <Link to="/organizer/forgot-password" className="el-auth-forgot">Forgot password?</Link>
                </div>
                <div className="el-password-input-wrapper">
                  <input
                    id="org-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    className="form-control"
                    placeholder="••••••••"
                    value={form.password}
                    onChange={handleChange}
                    required
                  />
                  <button
                    type="button"
                    className="el-password-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                    tabIndex={-1}
                  >
                    {showPassword ? '👁️' : '👁️‍🗨️'}
                  </button>
                </div>
              </div>

              <button
                id="org-login-submit"
                type="submit"
                className="btn btn-primary btn-full el-auth-submit-btn"
                style={{ background: '#4f46e5' }}
                disabled={loading}
              >
                {loading ? <><span className="spinner" /> Authenticating...</> : 'Enter Command Center'}
              </button>
            </form>

            <div className="el-auth-footer">
              <div>
                New event organizer?{' '}
                <Link to="/organizer/signup" className="el-auth-link">
                  Create Organizer Account
                </Link>
              </div>
              <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid #f1f5f9' }}>
                <Link to="/login" className="el-auth-link" style={{ fontSize: '0.85rem' }}>
                  ← Attendee Portal
                </Link>
              </div>
            </div>

            {/* Demo Organizer Pills - DEV only */}
            {import.meta.env.DEV && (
              <div className="el-demo-box">
                <div className="el-demo-heading">⚡ Demo Staff Credentials:</div>
                <div className="el-demo-pills">
                  <button
                    type="button"
                    className="el-demo-btn"
                    onClick={() => setForm({ email: 'admin@apex.example', password: 'password123' })}
                  >
                    👑 Platform Admin
                  </button>
                  <button
                    type="button"
                    className="el-demo-btn"
                    onClick={() => setForm({ email: 'organizer@apex.example', password: 'password123' })}
                  >
                    🎯 Apex Organizer
                  </button>
                  <button
                    type="button"
                    className="el-demo-btn"
                    onClick={() => setForm({ email: 'organizer@b.example', password: 'password123' })}
                  >
                    🎯 Beacon Organizer
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Art Banner Column */}
        <div className="el-auth-banner-column" style={{ background: 'linear-gradient(135deg, #312e81 0%, #4338ca 45%, #6366f1 100%)' }}>
          <div className="el-auth-gradient-art" />
          <div className="el-auth-quote-card">
            <div className="el-quote-mark">“</div>
            <p className="el-quote-text">
              Real-time incident dispatching and offline queue synchronization gave our lead ops team complete visibility over 10,000 festival participants.
            </p>
            <div className="el-quote-author">
              <div className="el-author-name">Event Operations Command</div>
              <div className="el-author-title">Resilience-First Incident Management</div>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        .el-auth-page { min-height: 100dvh; background: #ffffff; display: flex; }
        .el-auth-layout { display: grid; grid-template-columns: 1fr 1.15fr; width: 100%; min-height: 100dvh; }
        @media (max-width: 900px) {
          .el-auth-layout { grid-template-columns: 1fr; }
          .el-auth-banner-column { display: none !important; }
        }
        .el-auth-form-column { display: flex; align-items: center; justify-content: center; padding: 3rem 2rem; background: #ffffff; }
        .el-auth-form-inner { width: 100%; max-width: 420px; }
        .el-auth-logo { display: inline-flex; align-items: center; gap: 8px; font-size: 1.35rem; font-weight: 800; color: #0f172a; margin-bottom: 2rem; letter-spacing: -0.03em; }
        .el-auth-logo-badge { display: flex; }
        .el-auth-title { font-size: 1.85rem; font-weight: 900; color: #0f172a; letter-spacing: -0.03em; margin-bottom: 0.5rem; }
        .el-auth-subtitle { font-size: 0.95rem; color: #64748b; margin-bottom: 2rem; }
        .el-auth-error { display: flex; align-items: center; gap: 8px; background: #fef2f2; border: 1px solid #fecaca; color: #b91c1c; padding: 10px 14px; border-radius: var(--radius-md); font-size: 0.85rem; margin-bottom: 1.5rem; }
        .el-password-input-wrapper { position: relative; }
        .el-password-toggle { position: absolute; right: 12px; top: 50%; transform: translateY(-50%); background: none; border: none; cursor: pointer; font-size: 1rem; opacity: 0.6; }
        .el-password-toggle:hover { opacity: 1; }
        .el-auth-forgot { font-size: 0.8rem; color: #4f46e5; cursor: pointer; font-weight: 500; }
        .el-auth-submit-btn { margin-top: 1rem; padding: 0.85rem; font-size: 0.95rem; font-weight: 700; border-radius: var(--radius-md); }
        .el-auth-footer { text-align: center; font-size: 0.9rem; color: #64748b; margin-top: 1.75rem; }
        .el-auth-link { color: #4f46e5; font-weight: 600; }
        .el-auth-link:hover { text-decoration: underline; }
        .el-demo-box { margin-top: 1.5rem; padding: 14px; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: var(--radius-md); }
        .el-demo-heading { font-size: 0.75rem; font-weight: 700; color: #475569; margin-bottom: 8px; }
        .el-demo-pills { display: flex; gap: 6px; flex-wrap: wrap; }
        .el-demo-btn { background: #ffffff; border: 1px solid #cbd5e1; border-radius: var(--radius-full); padding: 4px 12px; font-size: 0.75rem; font-weight: 600; color: #334155; cursor: pointer; transition: all var(--transition-fast); }
        .el-demo-btn:hover { background: #eef2ff; border-color: #a5b4fc; color: #4338ca; }
        .el-auth-banner-column { position: relative; display: flex; align-items: flex-end; padding: 4rem; overflow: hidden; }
        .el-auth-gradient-art { position: absolute; inset: 0; background: radial-gradient(circle at 80% 20%, rgba(255,255,255,0.15) 0%, transparent 60%); filter: blur(40px); }
        .el-auth-quote-card { position: relative; z-index: 2; background: rgba(15, 23, 42, 0.55); backdrop-filter: blur(24px); -webkit-backdrop-filter: blur(24px); border: 1px solid rgba(255, 255, 255, 0.2); border-radius: 20px; padding: 2.25rem; color: #ffffff; max-width: 520px; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.35); }
        .el-quote-mark { font-size: 3rem; font-family: Georgia, serif; line-height: 1; color: #a5b4fc; margin-bottom: 0.5rem; }
        .el-quote-text { font-size: 1.15rem; line-height: 1.6; font-weight: 500; margin-bottom: 1.5rem; color: #f8fafc; }
        .el-author-name { font-size: 0.95rem; font-weight: 700; color: #ffffff; }
        .el-author-title { font-size: 0.8rem; color: #cbd5e1; margin-top: 2px; }
      `}</style>
    </div>
  );
}

