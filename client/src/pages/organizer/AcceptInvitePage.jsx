import { useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { AlertCircle, CheckCircle, Lock, User } from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import LogoMark from '../../ui/LogoMark';
import Button from '../../ui/Button';
import Pill from '../../ui/Pill';
import styles from '../AuthPage.module.css';

export default function AcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();
  const toast = useToast();
  const { setOrganizerFromInvite } = useAuth();

  const [form, setForm] = useState({ name: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!token) {
      setError('Missing invite token in URL.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await api.post('/organizer/auth/accept-invite', {
        token,
        name: form.name,
        password: form.password,
      });

      if (res.data.success) {
        setOrganizerFromInvite(res.data.token, res.data.user);
        toast.success('Welcome!', 'Organizer invite accepted successfully.');
        navigate('/organizer/dashboard');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to accept invitation. Link may be expired or already used.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.authContainer}>
      <div className={styles.authCard}>
        <div className={styles.brandRow}>
          <LogoMark size={28} />
          <span className={styles.brandName}>EventOS</span>
          <Pill variant="quiet" style={{ marginLeft: '4px' }}>Invitation</Pill>
        </div>

        <h1 className={styles.title}>Accept Organizer Invitation</h1>
        <p className={styles.subtitle}>
          Complete your profile to access the EventOS Ops Command Center
        </p>

        {error && (
          <div className={styles.errorBanner} role="alert">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {!token ? (
          <div style={{ textAlign: 'center', padding: 'var(--space-6) 0' }}>
            <p style={{ color: 'var(--color-danger)', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-4)' }}>
              No invitation token provided. Please open the link sent to your email.
            </p>
            <Link to="/organizer/login" style={{ textDecoration: 'none' }}>
              <Button variant="secondary" size="sm">Go to Organizer Login</Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className={styles.form}>
            <div className={styles.fieldGroup}>
              <label className={styles.label} htmlFor="invite-name">Full Name</label>
              <input
                id="invite-name"
                name="name"
                type="text"
                className={styles.input}
                placeholder="Your full legal or professional name"
                value={form.name}
                onChange={handleChange}
                required
              />
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.label} htmlFor="invite-password">Create Password (min 8 characters)</label>
              <input
                id="invite-password"
                name="password"
                type="password"
                className={styles.input}
                placeholder="••••••••"
                value={form.password}
                onChange={handleChange}
                required
                minLength={8}
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={loading}
              style={{ width: '100%', marginTop: 'var(--space-2)' }}
            >
              {loading ? 'Activating Account...' : 'Accept Invite & Join Team'}
            </Button>
          </form>
        )}

        <div className={styles.footerLinks}>
          <Link to="/organizer/login" className={styles.link}>
            Back to Organizer Login
          </Link>
        </div>
      </div>
    </div>
  );
}
