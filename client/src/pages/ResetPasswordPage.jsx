import { useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { useToast } from '../context/ToastContext';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const toast = useToast();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/auth/reset-password', { token, password });
      toast.success('Password Updated', res.data.message);
      navigate('/login');
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired password reset link.');
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div style={{ padding: '4rem 1rem', textAlign: 'center', maxWidth: '500px', margin: '0 auto' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '1rem' }}>Invalid Reset Link</h2>
        <p style={{ color: '#64748b', marginBottom: '1.5rem' }}>
          No password reset token was provided in the link. Please request a new link from the forgot password page.
        </p>
        <Link to="/forgot-password" className="btn btn-primary">
          Request Password Reset
        </Link>
      </div>
    );
  }

  return (
    <div className="el-auth-page animate-fade-in">
      <div className="el-auth-layout">
        <div className="el-auth-form-column">
          <div className="el-auth-form-inner" style={{ maxWidth: '420px' }}>
            <Link to="/" className="el-auth-logo">
              <span className="el-auth-logo-badge">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="10" fill="#eff6ff" stroke="#2563eb" strokeWidth="2" />
                  <path d="M12 2L2 7L12 12L22 7L12 2Z" fill="#2563eb" />
                </svg>
              </span>
              <span>
                Event<span style={{ color: '#2563eb' }}>OS</span>
              </span>
            </Link>

            <h1 className="el-auth-title">Set New Password</h1>
            <p className="el-auth-subtitle">Please create a strong new password with at least 8 characters</p>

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
                <label className="form-label" htmlFor="reset-password">New Password</label>
                <div className="el-password-input-wrapper">
                  <input
                    id="reset-password"
                    type={showPassword ? 'text' : 'password'}
                    className="form-control"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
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

              <div className="form-group">
                <label className="form-label" htmlFor="reset-confirm">Confirm New Password</label>
                <input
                  id="reset-confirm"
                  type={showPassword ? 'text' : 'password'}
                  className="form-control"
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={8}
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-full el-auth-submit-btn"
                disabled={loading}
              >
                {loading ? <><span className="spinner" /> Updating Password...</> : 'Save New Password'}
              </button>
            </form>

            <div className="el-auth-footer">
              <Link to="/login" className="el-auth-link">
                ← Back to Sign In
              </Link>
            </div>
          </div>
        </div>

        <div className="el-auth-banner-column" style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 50%, #2563eb 100%)' }}>
          <div className="el-auth-gradient-art" />
          <div className="el-auth-quote-card">
            <div className="el-quote-mark">“</div>
            <p className="el-quote-text">
              All active user sessions are safely revoked immediately when passwords are reset, ensuring total account containment.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

