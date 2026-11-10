import { useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle } from 'lucide-react';
import api from '../lib/api';
import { useToast } from '../context/ToastContext';
import LogoMark from '../ui/LogoMark';
import Button from '../ui/Button';
import styles from './AuthPage.module.css';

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
      <div className={styles.page}>
        <div className={styles.card}>
          <Link to="/" className={styles.brand} aria-label="EventOS home">
            <LogoMark size={28} />
            <span className={styles.brandWordmark}>
              Event<span className={styles.brandAccent}>OS</span>
            </span>
          </Link>
          <div className={styles.header}>
            <h1 className={styles.title}>Invalid reset link</h1>
            <p className={styles.subtitle}>
              No password reset token was provided. Request a new password reset link.
            </p>
          </div>
          <Link to="/forgot-password">
            <Button variant="primary" fullWidth>
              Request Password Reset
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <Link to="/" className={styles.brand} aria-label="EventOS home">
          <LogoMark size={28} />
          <span className={styles.brandWordmark}>
            Event<span className={styles.brandAccent}>OS</span>
          </span>
        </Link>

        <div className={styles.header}>
          <h1 className={styles.title}>Set new password</h1>
          <p className={styles.subtitle}>Choose a strong password with at least 8 characters</p>
        </div>

        {error && (
          <div className={styles.errorWell} role="alert">
            <AlertCircle size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className={styles.form}>
          <div className={styles.group}>
            <label className={styles.label} htmlFor="new-password">New Password</label>
            <div className={styles.inputWrapper}>
              <input
                id="new-password"
                type={showPassword ? 'text' : 'password'}
                className={styles.input}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
              />
              <button
                type="button"
                className={styles.eyeToggle}
                onClick={() => setShowPassword(!showPassword)}
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} strokeWidth={2} /> : <Eye size={16} strokeWidth={2} />}
              </button>
            </div>
          </div>

          <div className={styles.group}>
            <label className={styles.label} htmlFor="confirm-password">Confirm Password</label>
            <input
              id="confirm-password"
              type={showPassword ? 'text' : 'password'}
              className={styles.input}
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={8}
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            loading={loading}
            fullWidth
          >
            Update Password
          </Button>
        </form>

        <div className={styles.footer}>
          Remember your password?{' '}
          <Link to="/login" className={styles.footerLink}>
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
