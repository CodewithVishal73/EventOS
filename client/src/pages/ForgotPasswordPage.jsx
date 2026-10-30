import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import { useToast } from '../context/ToastContext';

export default function ForgotPasswordPage({ isOrganizer = false }) {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await api.post('/auth/forgot-password', { email });
      setSubmitted(true);
      toast.success('Instructions Sent', res.data.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send password reset instructions.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="el-auth-page animate-fade-in">
      <div className="el-auth-layout">
        <div className="el-auth-form-column">
          <div className="el-auth-form-inner" style={{ maxWidth: '420px' }}>
            <Link to="/" className="el-auth-logo">
              <span className="el-auth-logo-badge">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="10" fill="#eff6ff" stroke={isOrganizer ? '#4f46e5' : '#2563eb'} strokeWidth="2" />
                  <path d="M12 2L2 7L12 12L22 7L12 2Z" fill={isOrganizer ? '#4f46e5' : '#2563eb'} />
                </svg>
              </span>
              <span>
                Event<span style={{ color: isOrganizer ? '#4f46e5' : '#2563eb' }}>OS</span>
              </span>
            </Link>

            <h1 className="el-auth-title">Reset Your Password</h1>
            <p className="el-auth-subtitle">
              Enter the email associated with your account, and we will send you a secure link to reset your password.
            </p>

            {submitted ? (
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '1.25rem', textAlign: 'center' }}>
                <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>✉️</div>
                <h3 style={{ color: '#166534', fontWeight: 700, marginBottom: '0.5rem' }}>Check Your Email</h3>
                <p style={{ fontSize: '0.875rem', color: '#15803d', lineHeight: 1.5, marginBottom: '1.25rem' }}>
                  If an account matches <strong>{email}</strong>, we have dispatched secure password reset instructions.
                </p>
                <Link to={isOrganizer ? '/organizer/login' : '/login'} className="btn btn-primary btn-sm">
                  Back to Sign In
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
                    <label className="form-label" htmlFor="forgot-email">Email Address</label>
                    <input
                      id="forgot-email"
                      type="email"
                      className="form-control"
                      placeholder="user@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    className="btn btn-primary btn-full el-auth-submit-btn"
                    style={{ background: isOrganizer ? '#4f46e5' : '#2563eb' }}
                    disabled={loading}
                  >
                    {loading ? <><span className="spinner" /> Sending Link...</> : 'Send Reset Link'}
                  </button>
                </form>

                <div className="el-auth-footer">
                  <Link to={isOrganizer ? '/organizer/login' : '/login'} className="el-auth-link">
                    ← Back to Sign In
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right Art Banner */}
        <div
          className="el-auth-banner-column"
          style={{
            background: isOrganizer
              ? 'linear-gradient(135deg, #1e1b4b 0%, #312e81 45%, #4f46e5 100%)'
              : 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 50%, #2563eb 100%)',
          }}
        >
          <div className="el-auth-gradient-art" />
          <div className="el-auth-quote-card">
            <div className="el-quote-mark">“</div>
            <p className="el-quote-text">
              Zero-leak email enumeration protection and cryptographically hashed reset links keep campus credentials completely secure.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

