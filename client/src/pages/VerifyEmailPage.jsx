import { useState, useEffect } from 'react';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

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
    <div className="container" style={{ maxWidth: 540, padding: '4rem 1rem 5rem', textAlign: 'center' }}>
      <div className="card" style={{ padding: '2.5rem 2rem' }}>
        {loading ? (
          <div>
            <div className="spinner spinner-lg" style={{ margin: '0 auto 1.5rem' }} />
            <h1 style={{ fontSize: '1.4rem', fontWeight: 800, margin: '0 0 0.5rem' }}>Verifying your email...</h1>
            <p style={{ color: 'var(--color-text-secondary)', margin: 0, fontSize: '0.9rem' }}>
              Resolving institutional domain affiliation with EventOS.
            </p>
          </div>
        ) : verified ? (
          <div className="animate-scale-in">
            <div style={{ fontSize: '3.5rem', marginBottom: '1rem' }}>🎉</div>
            <h1 style={{ fontSize: '1.6rem', fontWeight: 800, margin: '0 0 0.5rem' }}>Email Verified Successfully!</h1>
            {affiliation ? (
              <div style={{ margin: '1rem 0 1.5rem', padding: '1rem', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '8px' }}>
                <div style={{ fontSize: '0.8rem', textTransform: 'uppercase', color: '#1e40af', fontWeight: 700, letterSpacing: '0.04em' }}>
                  Affiliated Institution
                </div>
                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#1e3a8a', marginTop: '0.25rem' }}>
                  🏛️ {affiliation.name}
                </div>
                <p style={{ margin: '0.5rem 0 0', fontSize: '0.8rem', color: '#3b82f6' }}>
                  You can now register for all private and campus-exclusive events hosted by {affiliation.name}!
                </p>
              </div>
            ) : (
              <div style={{ margin: '1rem 0 1.5rem', padding: '1rem', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                <div style={{ fontSize: '0.9rem', color: '#475569' }}>
                  Your personal email is verified. You have full access to explore and attend all public events across the network!
                </div>
              </div>
            )}
            <button className="btn btn-primary btn-full" onClick={() => navigate('/events')}>
              Explore Events Now →
            </button>
          </div>
        ) : error ? (
          <div className="animate-scale-in">
            <div style={{ fontSize: '3.5rem', marginBottom: '1rem' }}>⚠️</div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 0.5rem', color: '#b91c1c' }}>Verification Failed</h1>
            <p style={{ color: '#475569', fontSize: '0.9rem', marginBottom: '1.5rem' }}>{error}</p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
              <Link to="/login" className="btn btn-secondary">
                Go to Login
              </Link>
              <Link to="/register" className="btn btn-primary">
                Create Account
              </Link>
            </div>
          </div>
        ) : (
          <div>
            <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>✉️</div>
            <h1 style={{ fontSize: '1.4rem', fontWeight: 800, margin: '0 0 0.5rem' }}>Verify Email Address</h1>
            <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
              No verification token was supplied. Please click the verification link sent to your email inbox.
            </p>
            <Link to="/login" className="btn btn-secondary">
              Back to Login
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

