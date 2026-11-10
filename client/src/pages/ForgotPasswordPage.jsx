import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Mail } from 'lucide-react';
import api from '../lib/api';
import { useToast } from '../context/ToastContext';
import LogoMark from '../ui/LogoMark';
import Button from '../ui/Button';
import styles from './AuthPage.module.css';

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
    <div className={styles.page}>
      <div className={styles.card}>
        <Link to="/" className={styles.brand} aria-label="EventOS home">
          <LogoMark size={28} />
          <span className={styles.brandWordmark}>
            Event<span className={styles.brandAccent}>OS</span>
          </span>
        </Link>

        <div className={styles.header}>
          <h1 className={styles.title}>Reset your password</h1>
          <p className={styles.subtitle}>
            Enter the email address associated with your account to receive password reset instructions.
          </p>
        </div>

        {error && (
          <div className={styles.errorWell} role="alert">
            <AlertCircle size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{error}</span>
          </div>
        )}

        {submitted ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <span style={{ width: '48px', height: '48px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-accent-soft)', color: 'var(--color-accent)', borderRadius: 'var(--radius-sm)' }}>
                <Mail size={24} strokeWidth={2} />
              </span>
            </div>
            <div className={styles.successWell}>
              <strong>Instructions dispatched</strong>
              <div style={{ marginTop: '4px', fontSize: 'var(--text-xs)' }}>
                If an account matches <strong>{email}</strong>, password reset steps have been sent.
              </div>
            </div>
            <Link to={isOrganizer ? '/organizer/login' : '/login'}>
              <Button variant="primary" fullWidth>
                Back to Sign In
              </Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className={styles.form}>
            <div className={styles.group}>
              <label className={styles.label} htmlFor="forgot-email">Account Email Address</label>
              <input
                id="forgot-email"
                type="email"
                className={styles.input}
                placeholder="name@institution.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              loading={loading}
              fullWidth
            >
              Send Reset Link
            </Button>
          </form>
        )}

        <div className={styles.footer}>
          Remember your password?{' '}
          <Link to={isOrganizer ? '/organizer/login' : '/login'} className={styles.footerLink}>
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
