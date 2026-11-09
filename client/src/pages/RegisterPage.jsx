import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { loadGoogleScript, promptGoogleOAuth } from '../lib/googleAuth';

export default function RegisterPage() {
  const { register, googleLogin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '' });
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [registeredEmail, setRegisteredEmail] = useState(null);

  // Pre-load Google script on mount
  useEffect(() => {
    loadGoogleScript().catch(() => {});
  }, []);

  const handleGoogleSignup = useCallback(async () => {
    setError('');
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) {
      setError('Google Client ID is not configured. Please add VITE_GOOGLE_CLIENT_ID to client/.env');
      return;
    }

    setGoogleLoading(true);
    try {
      const tokenResponse = await promptGoogleOAuth(clientId);
      const user = await googleLogin(tokenResponse);
      toast.success('Account Created!', `Welcome ${user.name}! Signed in with Google.`);
      navigate('/events');
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Google sign-up failed. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  }, [googleLogin, navigate, toast]);

  const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      await register({
        name: form.name,
        email: form.email,
        password: form.password,
        phone: form.phone || undefined,
      });
      toast.success('Account Created!', 'Please verify your email address.');
      setRegisteredEmail(form.email);
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed.');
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
                  <circle cx="12" cy="12" r="10" fill="#eff6ff" stroke="#2563eb" strokeWidth="2" />
                  <path d="M13 3L6 14H12L11 21L18 10H12L13 3Z" fill="#2563eb" />
                </svg>
              </span>
              <span>
                Event<span className="el-auth-logo-accent">OS</span>
              </span>
            </Link>

            {registeredEmail ? (
              <div className="animate-scale-in" style={{ textAlign: 'center', padding: '1.5rem 0' }}>
                <div style={{ fontSize: '3.5rem', marginBottom: '1rem' }}>📬</div>
                <h1 className="el-auth-title" style={{ fontSize: '1.6rem' }}>Check your inbox</h1>
                <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.95rem', lineHeight: 1.5, marginBottom: '1.5rem' }}>
                  We’ve sent a verification link to <strong>{registeredEmail}</strong>.<br />
                  Click the link in the email to verify your address and automatically affiliate with your college.
                </p>
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px 16px', fontSize: '0.85rem', color: '#475569', marginBottom: '1.5rem', textAlign: 'left' }}>
                  💡 <strong>Development mode notice:</strong> If you are running locally without SMTP configured, the verification link was printed directly to the server terminal.
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <button className="btn btn-primary btn-full" onClick={() => navigate('/events')}>
                    Browse Public Events →
                  </button>
                  <Link to="/login" className="btn btn-secondary btn-full">
                    Proceed to Login
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <h1 className="el-auth-title">Create your account</h1>
                <p className="el-auth-subtitle">Join student fests, hackathons, and campus conferences</p>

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
                    <label className="form-label" htmlFor="reg-name">Full Name</label>
                    <input
                      id="reg-name"
                      name="name"
                      type="text"
                      className="form-control"
                      placeholder="Aanya Sharma"
                      value={form.name}
                      onChange={handleChange}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="reg-email">Email Address</label>
                    <input
                      id="reg-email"
                      name="email"
                      type="email"
                      className="form-control"
                      placeholder="student@college.edu"
                      value={form.email}
                      onChange={handleChange}
                      required
                    />
                    <small style={{ display: 'block', marginTop: '6px', fontSize: '0.75rem', color: '#64748b', lineHeight: 1.4 }}>
                      💡 <strong>Affiliation Tip:</strong> Use your college domain (e.g. <code>@a.edu.example</code>) to automatically access restricted college fests once verified. Personal emails (Gmail, etc.) access public events only.
                    </small>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="reg-phone">Phone Number (optional)</label>
                    <input
                      id="reg-phone"
                      name="phone"
                      type="tel"
                      className="form-control"
                      placeholder="+91 98765 43210"
                      value={form.phone}
                      onChange={handleChange}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="reg-password">Password (min 8 characters)</label>
                    <input
                      id="reg-password"
                      name="password"
                      type="password"
                      className="form-control"
                      placeholder="••••••••"
                      value={form.password}
                      onChange={handleChange}
                      required
                      minLength={8}
                    />
                  </div>

                  <button
                    id="register-submit"
                    type="submit"
                    className="btn btn-primary btn-full el-auth-submit-btn"
                    disabled={loading}
                  >
                    {loading ? <><span className="spinner" /> Creating account...</> : 'Create Attendee Account'}
                  </button>
                </form>

                {/* Google OAuth */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', margin: '1.25rem 0' }}>
                  <div style={{ flex: 1, height: '1px', background: '#e2e8f0' }} />
                  <span style={{ fontSize: '0.8rem', color: '#94a3b8', whiteSpace: 'nowrap' }}>or sign up with</span>
                  <div style={{ flex: 1, height: '1px', background: '#e2e8f0' }} />
                </div>

                <button
                  id="google-signin-btn-register"
                  type="button"
                  onClick={handleGoogleSignup}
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
                  {googleLoading ? 'Signing up...' : 'Continue with Google'}
                </button>

                <div className="el-auth-footer">
                  Already have an account? <Link to="/login" className="el-auth-link">Sign in</Link>
                  <div style={{ marginTop: '0.75rem', fontSize: '0.8rem', color: '#94a3b8' }}>
                    Are you an event organizer? <Link to="/organizer/login" className="el-auth-link">Organizer Portal →</Link>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right Art Banner Column */}
        <div className="el-auth-banner-column">
          <div className="el-auth-gradient-art" />
          <div className="el-auth-quote-card">
            <div className="el-quote-mark">“</div>
            <p className="el-quote-text">
              We eliminated 400-person entry queues and paper spreadsheets within 10 minutes of deploying EventOS across 6 campus gates.
            </p>
            <div className="el-quote-author">
              <div className="el-author-name">Kavya Krishnan</div>
              <div className="el-author-title">Chief Student Convenor, National Cultural Fest</div>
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
          max-width: 440px;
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
          background: linear-gradient(135deg, #2563eb 0%, #4f46e5 45%, #9333ea 100%);
          display: flex;
          align-items: flex-end;
          padding: 4rem;
          overflow: hidden;
        }
        .el-auth-gradient-art {
          position: absolute;
          inset: 0;
          background: radial-gradient(circle at 75% 25%, rgba(255,255,255,0.2) 0%, transparent 60%),
                      radial-gradient(circle at 25% 75%, rgba(6,182,212,0.3) 0%, transparent 70%);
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
