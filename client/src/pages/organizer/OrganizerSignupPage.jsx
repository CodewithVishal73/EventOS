import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function OrganizerSignupPage() {
  const { setOrganizerFromInvite } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    collegeName: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pendingApproval, setPendingApproval] = useState(false);

  const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await api.post('/organizer/auth/register', form);

      if (res.data.pendingApproval) {
        setPendingApproval(true);
        toast.info('Application Submitted', res.data.message);
      } else if (res.data.token && res.data.user) {
        setOrganizerFromInvite(res.data.token, res.data.user);
        toast.success('Welcome to EventOS Ops!', `Account ready for ${res.data.user.name}`);
        navigate('/organizer/dashboard');
      } else {
        toast.success('Account Created', res.data.message);
        navigate('/organizer/login');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create organizer account. Please verify your details.');
    } finally {
      setLoading(false);
    }
  };

  const domain = (form.email.split('@')[1] || '').toLowerCase();
  const isFreeMail = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com'].includes(domain);
  const isInstitutional = domain.length > 3 && !isFreeMail;

  return (
    <div className="el-auth-page animate-fade-in">
      <div className="el-auth-layout">
        {/* Left Form Column */}
        <div className="el-auth-form-column">
          <div className="el-auth-form-inner" style={{ maxWidth: '440px' }}>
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
                Event<span style={{ color: '#4f46e5' }}>OS</span>{' '}
                <span style={{ fontSize: '0.8rem', fontWeight: 700, padding: '2px 8px', background: '#eef2ff', color: '#4338ca', borderRadius: '4px', marginLeft: '6px' }}>
                  OPS ONBOARDING
                </span>
              </span>
            </Link>

            <h1 className="el-auth-title" style={{ fontSize: '1.75rem' }}>Create Organizer Account</h1>
            <p className="el-auth-subtitle">Lead operations, manage incident command, and publish offline-ready events</p>

            {pendingApproval ? (
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '1.25rem', textAlign: 'center' }}>
                <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>⏳</div>
                <h3 style={{ color: '#166534', fontWeight: 700, marginBottom: '0.5rem' }}>Application Submitted</h3>
                <p style={{ fontSize: '0.875rem', color: '#15803d', lineHeight: 1.5, marginBottom: '1.25rem' }}>
                  Your organizer application has been sent to our campus review queue. You will be able to access the Ops Portal once an administrator approves your account.
                </p>
                <Link to="/organizer/login" className="btn btn-primary btn-sm" style={{ background: '#16a34a', borderColor: '#16a34a' }}>
                  Return to Organizer Login
                </Link>
              </div>
            ) : (
              <>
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
                    <label className="form-label" htmlFor="org-name">Full Name</label>
                    <input
                      id="org-name"
                      name="name"
                      type="text"
                      className="form-control"
                      placeholder="e.g. Dr. Jordan Lee or Alex Rivera"
                      value={form.name}
                      onChange={handleChange}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="org-email">
                      Institutional or Work Email
                    </label>
                    <input
                      id="org-email"
                      name="email"
                      type="email"
                      className="form-control"
                      placeholder="lead@university.edu"
                      value={form.email}
                      onChange={handleChange}
                      required
                    />
                    {isInstitutional && (
                      <div style={{ fontSize: '0.75rem', color: '#16a34a', marginTop: '4px' }}>
                        🏛️ Using institutional domain (@{domain}) — auto-affiliates with campus.
                      </div>
                    )}
                    {isFreeMail && (
                      <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
                        🌐 Personal domain — creates an independent organizer account (public events).
                      </div>
                    )}
                  </div>

                  {isInstitutional && (
                    <div className="form-group">
                      <label className="form-label" htmlFor="org-collegeName">
                        Institution / College Name (Optional)
                      </label>
                      <input
                        id="org-collegeName"
                        name="collegeName"
                        type="text"
                        className="form-control"
                        placeholder="e.g. Apex University or National Tech Institute"
                        value={form.collegeName}
                        onChange={handleChange}
                      />
                    </div>
                  )}

                  <div className="form-group">
                    <label className="form-label" htmlFor="org-phone">Emergency Ops Contact / Phone (Optional)</label>
                    <input
                      id="org-phone"
                      name="phone"
                      type="tel"
                      className="form-control"
                      placeholder="+1 (555) 019-2831"
                      value={form.phone}
                      onChange={handleChange}
                    />
                  </div>

                  <div className="form-group">
                    <div className="flex items-center justify-between">
                      <label className="form-label" htmlFor="org-password">Password (min 8 characters)</label>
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
                        minLength={8}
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
                    id="org-signup-submit"
                    type="submit"
                    className="btn btn-primary btn-full el-auth-submit-btn"
                    style={{ background: '#4f46e5' }}
                    disabled={loading}
                  >
                    {loading ? <><span className="spinner" /> Creating Ops Account...</> : 'Register as Organizer'}
                  </button>
                </form>

                <div className="el-auth-footer">
                  <div>
                    Already registered?{' '}
                    <Link to="/organizer/login" className="el-auth-link">
                      Sign in to Ops Command
                    </Link>
                  </div>
                  <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid #f1f5f9' }}>
                    <Link to="/login" className="el-auth-link" style={{ fontSize: '0.85rem' }}>
                      ← Attendee Portal
                    </Link>
                  </div>
                </div>

                {/* Dev Quick Fill */}
                {import.meta.env.DEV && (
                  <div className="el-demo-box">
                    <div className="el-demo-heading">⚡ Dev Pre-fill:</div>
                    <div className="el-demo-pills">
                      <button
                        type="button"
                        className="el-demo-btn"
                        onClick={() =>
                          setForm({
                            name: 'Apex Faculty Lead',
                            email: 'faculty@apex.example',
                            password: 'password123',
                            phone: '+1 555 123 4567',
                            collegeName: 'Apex University',
                          })
                        }
                      >
                        🏛️ Apex Campus (@apex.example)
                      </button>
                      <button
                        type="button"
                        className="el-demo-btn"
                        onClick={() =>
                          setForm({
                            name: 'Community Hackathon Host',
                            email: 'host@gmail.example',
                            password: 'password123',
                            phone: '+1 555 987 6543',
                            collegeName: '',
                          })
                        }
                      >
                        🌐 Independent Host
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right Banner */}
        <div className="el-auth-banner-column" style={{ background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 45%, #4f46e5 100%)' }}>
          <div className="el-auth-gradient-art" />
          <div className="el-auth-quote-card">
            <div className="el-quote-mark">“</div>
            <p className="el-quote-text">
              From cryptographic offline packs to volunteer dispatch, EventOS gives festival directors and campus committees tools previously restricted to major conference platforms.
            </p>
            <div className="el-quote-author">
              <div className="el-author-name">Campus Operations Suite</div>
              <div className="el-author-title">Reliability First, Always Scoped</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

