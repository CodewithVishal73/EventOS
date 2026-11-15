import { useState, useEffect } from 'react';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import AuthLayout from '../ui/AuthLayout';
import Button from '../ui/Button';
import Pill from '../ui/Pill';
import Banner from '../ui/Banner';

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

  if (loading) {
    return (
      <AuthLayout
        portal="attendee"
        title="Verifying email"
        lead="Confirming your address with EventOS..."
      >
        <div style={{ padding: '24px 0' }}>
          <Banner variant="info">
            Verifying your security credentials. One moment...
          </Banner>
        </div>
      </AuthLayout>
    );
  }

  if (verified) {
    return (
      <AuthLayout
        portal="attendee"
        title="Email verified"
        lead="Your email address has been confirmed."
        altLinks={
          <p>
            Ready to explore? <Link to="/events">Discover events</Link>
          </p>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {affiliation ? (
            <Banner variant="success" title={`Affiliated with ${affiliation.collegeName}`}>
              Domain: {affiliation.domain}. You have access to restricted institution events.
            </Banner>
          ) : (
            <Banner variant="success">
              Account verified. You can now register for all events and workshops.
            </Banner>
          )}

          <Button
            variant="primary"
            onClick={() => navigate('/events')}
            full
          >
            Discover events
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      portal="attendee"
      title="Verification failed"
      lead={error || 'The email verification token is missing or invalid.'}
      altLinks={
        <p>
          Need help? <Link to="/login">Sign in</Link> or request a new code.
        </p>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <Link to="/login" style={{ textDecoration: 'none' }}>
          <Button variant="primary" full>
            Sign in
          </Button>
        </Link>
      </div>
    </AuthLayout>
  );
}
