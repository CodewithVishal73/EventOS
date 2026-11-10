import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle, CheckCircle } from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import LogoMark from '../../ui/LogoMark';
import Button from '../../ui/Button';
import Pill from '../../ui/Pill';
import styles from '../AuthPage.module.css';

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
    <div className={styles.authContainer}>
      <div className={styles.authCard}>
        <div className={styles.brandRow}>
          <LogoMark size={28} />
          <span className={styles.brandName}>EventOS</span>
          <Pill variant="quiet" style={{ marginLeft: '4px' }}>Onboarding</Pill>
        </div>

        <h1 className={styles.title}>Create Organizer Account</h1>
        <p className={styles.subtitle}>Lead operations, publish offline-ready events, and manage incident command</p>

        {pendingApproval ? (
          <div style={{ background: 'var(--color-paper-2)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', padding: 'var(--space-6)', textAlign: 'center', marginTop: 'var(--space-4)' }}>
            <div style={{ color: 'var(--color-accent)', marginBottom: 'var(--space-2)' }}>
              <CheckCircle size={36} />
            </div>
            <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 700, margin: '0 0 var(--space-2)' }}>Application Submitted</h2>
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink-2)', lineHeight: 1.5, marginBottom: 'var(--space-4)' }}>
              Your organizer application has been sent to our campus review queue. You will be able to access the Ops Portal once an administrator approves your account.
            </p>
            <Link to="/organizer/login" style={{ textDecoration: 'none' }}>
              <Button variant="primary" size="sm">
                Return to Organizer Login
              </Button>
            </Link>
          </div>
        ) : (
          <>
            {error && (
              <div className={styles.errorBanner} role="alert">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className={styles.form}>
              <div className={styles.fieldGroup}>
                <label className={styles.label} htmlFor="org-name">Full Name</label>
                <input
                  id="org-name"
                  name="name"
                  type="text"
                  className={styles.input}
                  placeholder="e.g. Dr. Jordan Lee or Alex Rivera"
                  value={form.name}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label} htmlFor="org-email">
                  Institutional or Work Email
                </label>
                <input
                  id="org-email"
                  name="email"
                  type="email"
                  className={styles.input}
                  placeholder="lead@university.edu"
                  value={form.email}
                  onChange={handleChange}
                  required
                />
                {isInstitutional && (
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-accent)', marginTop: '4px' }}>
                    Using institutional domain (@{domain}) — auto-affiliates with campus.
                  </div>
                )}
                {isFreeMail && (
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', marginTop: '4px' }}>
                    Personal domain — creates an independent organizer account (public events).
                  </div>
                )}
              </div>

              {isInstitutional && (
                <div className={styles.fieldGroup}>
                  <label className={styles.label} htmlFor="org-collegeName">
                    Institution / College Name (Optional)
                  </label>
                  <input
                    id="org-collegeName"
                    name="collegeName"
                    type="text"
                    className={styles.input}
                    placeholder="e.g. Apex University or National Tech Institute"
                    value={form.collegeName}
                    onChange={handleChange}
                  />
                </div>
              )}

              <div className={styles.fieldGroup}>
                <label className={styles.label} htmlFor="org-phone">Emergency Ops Contact / Phone (Optional)</label>
                <input
                  id="org-phone"
                  name="phone"
                  type="tel"
                  className={styles.input}
                  placeholder="+1 (555) 019-2831"
                  value={form.phone}
                  onChange={handleChange}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label} htmlFor="org-password">Password (min 8 characters)</label>
                <div className={styles.passwordWrapper}>
                  <input
                    id="org-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    className={styles.input}
                    placeholder="••••••••"
                    value={form.password}
                    onChange={handleChange}
                    required
                    minLength={8}
                  />
                  <button
                    type="button"
                    className={styles.passwordToggle}
                    onClick={() => setShowPassword(!showPassword)}
                    tabIndex={-1}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <Button
                id="org-signup-submit"
                type="submit"
                variant="primary"
                size="md"
                disabled={loading}
                style={{ width: '100%', marginTop: 'var(--space-2)' }}
              >
                {loading ? 'Creating Ops Account...' : 'Register as Organizer'}
              </Button>
            </form>

            <div className={styles.footerLinks}>
              <div>
                Already registered?{' '}
                <Link to="/organizer/login" className={styles.link}>
                  Sign in to Ops Command
                </Link>
              </div>
              <div style={{ marginTop: 'var(--space-3)', paddingTop: 'var(--space-3)', borderTop: '1px solid var(--color-border)' }}>
                <Link to="/login" className={styles.link} style={{ fontSize: 'var(--text-xs)' }}>
                  Attendee Portal
                </Link>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
