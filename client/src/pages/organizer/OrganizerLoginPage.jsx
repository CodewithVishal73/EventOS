import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { loadGoogleScript, promptGoogleOAuth } from '../../lib/googleAuth';

export default function OrganizerLoginPage() {
  const { organizerLogin, organizerGoogleLogin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  // Keep fields clean on mount and prevent aggressive browser autofill
  useEffect(() => {
    setForm({ email: '', password: '' });
  }, []);

  // Pre-load Google script on mount
  useEffect(() => {
    loadGoogleScript().catch(() => {});
  }, []);

  const handleGoogleOrgLogin = useCallback(async () => {
    setError('');
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) {
      setError('Google Client ID is not configured. Please add VITE_GOOGLE_CLIENT_ID to client/.env');
      return;
    }

    setGoogleLoading(true);
    try {
      const tokenResponse = await promptGoogleOAuth(clientId);
      const org = await organizerGoogleLogin(tokenResponse);
      toast.success('Welcome to Ops Command!', `Signed in as ${org.name}`);
      const searchParams = new URLSearchParams(location.search);
      const returnTo = searchParams.get('returnTo');
      if (returnTo) navigate(returnTo);
      else if (org.role === 'admin') navigate('/admin/settings');
      else navigate('/organizer/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Google sign-in failed for organizer portal. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  }, [organizerGoogleLogin, navigate, location.search, toast]);

  const handleChange = (e) => {
    const field = e.target.dataset.field || e.target.name;
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const org = await organizerLogin(form.email.trim(), form.password);
      toast.success('Welcome to Ops Command!', `Signed in as ${org.name}`);
      const searchParams = new URLSearchParams(location.search);
      const returnTo = searchParams.get('returnTo');
      if (returnTo) {
        navigate(returnTo);
      } else if (org.role === 'admin') {
        navigate('/admin/settings');
      } else {
        navigate('/organizer/dashboard');
      }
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

            <form onSubmit={handleSubmit} className="el-auth-form" autoComplete="off">
              {/* Decoy credential inputs to absorb browser autofill managers on initial render */}
              <div style={{ position: 'absolute', opacity: 0, height: 0, width: 0, pointerEvents: 'none', overflow: 'hidden' }} aria-hidden="true">
                <input type="text" name="username_decoy" tabIndex={-1} autoComplete="username" />
                <input type="password" name="password_decoy" tabIndex={-1} autoComplete="current-password" />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="org-email">Organizer / Admin Email</label>
                <input
                  id="org-email"
                  name="auth_org_identity"
                  data-field="email"
                  type="text"
                  className="form-control"
                  placeholder="organizer@institution.edu"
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
                  <label className="form-label" htmlFor="org-password">Password</label>
                  <Link to="/organizer/forgot-password" className="el-auth-forgot">Forgot password?</Link>
                </div>
                <div className="el-password-input-wrapper">
                  <input
                    id="org-password"
                    name="auth_org_secret"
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
                id="org-login-submit"
                type="submit"
                className="btn btn-primary btn-full el-auth-submit-btn"
                style={{ background: '#4f46e5' }}
                disabled={loading}
              >
                {loading ? <><span className="spinner" /> Authenticating...</> : 'Enter Command Center'}
              </button>
            </form>

            {/* Google OAuth Divider */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', margin: '1.25rem 0' }}>
              <div style={{ flex: 1, height: '1px', background: '#e2e8f0' }} />
              <span style={{ fontSize: '0.8rem', color: '#94a3b8', whiteSpace: 'nowrap' }}>or continue with</span>
              <div style={{ flex: 1, height: '1px', background: '#e2e8f0' }} />
            </div>

            {/* Google Sign-In Button */}
            <button
              id="google-signin-btn-org"
              type="button"
              onClick={handleGoogleOrgLogin}
              disabled={googleLoading}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
                padding: '0.75rem 1rem',
                background: '#ffffff',
                border: '1.5px solid #d1d5db',
                borderRadius: 'var(--radius-md, 8px)',
                cursor: googleLoading ? 'not-allowed' : 'pointer',
                fontSize: '0.9rem',
                fontWeight: 600,
                color: '#374151',
                boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                opacity: googleLoading ? 0.7 : 1,
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = '#9ca3af'; e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.12)'; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = '#d1d5db'; e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.08)'; }}
            >
              {googleLoading ? (
                <span className="spinner" style={{ borderTopColor: '#4285F4' }} />
              ) : (
                <svg width="18" height="18" viewBox="0 0 48 48" fill="none">
                  <path d="M47.532 24.552c0-1.636-.146-3.2-.418-4.698H24.48v8.883h12.964c-.558 2.908-2.254 5.374-4.806 7.026v5.84h7.78c4.552-4.192 7.114-10.36 7.114-17.05z" fill="#4285F4"/>
                  <path d="M24.48 48c6.48 0 11.916-2.148 15.888-5.826l-7.78-5.84c-2.148 1.44-4.896 2.292-8.108 2.292-6.228 0-11.502-4.206-13.388-9.864H2.956v6.03C6.914 42.68 15.112 48 24.48 48z" fill="#34A853"/>
                  <path d="M11.092 28.762A14.49 14.49 0 0 1 10.36 24c0-1.656.286-3.264.732-4.762v-6.03H2.956A23.964 23.964 0 0 0 .48 24c0 3.864.924 7.524 2.476 10.792l8.136-6.03z" fill="#FBBC05"/>
                  <path d="M24.48 9.374c3.51 0 6.654 1.206 9.13 3.576l6.846-6.846C36.388 2.388 30.96 0 24.48 0 15.112 0 6.914 5.32 2.956 13.208l8.136 6.03C12.978 13.58 18.252 9.374 24.48 9.374z" fill="#EA4335"/>
                </svg>
              )}
              {googleLoading ? 'Signing in with Google...' : 'Continue with Google'}
            </button>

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

