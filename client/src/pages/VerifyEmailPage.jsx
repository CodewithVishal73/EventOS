import { useState, useEffect } from 'react';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, AlertCircle, Building } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import LogoMark from '../ui/LogoMark';
import Button from '../ui/Button';
import Pill from '../ui/Pill';
import styles from './AuthPage.module.css';

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const toast = useToast();
  const navigate = useNavigate();
  const { setUser } = useAuth();

  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState('');
  const [affiliation, setAffiliation] = useState(null);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    if (!token) return;
    verifyToken(token);
  }, [token]);

  const verifyToken = async (verificationToken) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/auth/verify-email', { token: verificationToken });
      if (res.data.success) {
        setVerified(true);
        setAffiliation(res.data.affiliation);
        if (res.data.user) {
          setUser(res.data.user);
          localStorage.setItem('eventos_user', JSON.stringify(res.data.user));
        }
        toast.success('Email Verified!', res.data.message);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Verification link is invalid, expired, or already used.');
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

        {loading ? (
          <div style={{ textAlign: 'center', padding: 'var(--space-6) 0' }}>
            <h1 className={styles.title}>Verifying email address</h1>
            <p className={styles.subtitle} style={{ marginTop: 'var(--space-2)' }}>
              Resolving institutional domain affiliation with EventOS...
            </p>
          </div>
        ) : verified ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <span style={{ width: '48px', height: '48px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-accent-soft)', color: 'var(--color-accent)', borderRadius: 'var(--radius-sm)' }}>
                <CheckCircle2 size={24} strokeWidth={2} />
              </span>
            </div>
            <div className={styles.header}>
              <h1 className={styles.title}>Email verified</h1>
              <p className={styles.subtitle}>
                Your email address has been confirmed.
              </p>
            </div>

            {affiliation ? (
              <div className={styles.infoWell} style={{ textAlign: 'left' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <Building size={16} />
                  <strong>Affiliation: {affiliation.collegeName}</strong>
                </div>
                <div>Status: <Pill variant="in">Affiliated</Pill></div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', marginTop: '4px' }}>
                  Domain: {affiliation.domain}
                </div>
              </div>
            ) : (
              <div className={styles.infoWell}>
                Account verified. You can now register for all open campus events and workshops.
              </div>
            )}

            <Button
              variant="primary"
              onClick={() => navigate('/events')}
              fullWidth
            >
              Browse Events
            </Button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', textAlign: 'center' }}>
            <div className={styles.header}>
              <h1 className={styles.title}>Verification failed</h1>
              <p className={styles.subtitle}>
                {error || 'The email verification token is missing or invalid.'}
              </p>
            </div>
            <Link to="/login">
              <Button variant="secondary" fullWidth>
                Back to Sign In
              </Button>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
