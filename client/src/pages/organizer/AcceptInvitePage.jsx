import { useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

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
    <div className="container" style={{ maxWidth: 460, padding: '4rem 1rem 5rem' }}>
      <div className="card" style={{ padding: '2.5rem 2rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>🎯</div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 0.5rem' }}>Accept Organizer Invitation</h1>
          <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.9rem', margin: 0 }}>
            Complete your profile to access the EventOS Ops Command Center
          </p>
        </div>

        {error && (
          <div style={{ padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', color: '#b91c1c', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
            {error}
          </div>
        )}

        {!token ? (
          <div style={{ textAlign: 'center', padding: '1rem 0' }}>
            <p style={{ color: '#64748b', fontSize: '0.9rem' }}>
              No invitation token provided. Please open the link sent in your organizer invite email.
            </p>
            <Link to="/organizer/login" className="btn btn-secondary">
              Go to Organizer Login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="accept-name">Full Name</label>
              <input
                id="accept-name"
                name="name"
                type="text"
                className="form-control"
                placeholder="Sarah Chen"
                value={form.name}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="accept-password">Set Password (min 8 characters)</label>
              <input
                id="accept-password"
                name="password"
                type="password"
                className="form-control"
                placeholder="••••••••"
                value={form.password}
                onChange={handleChange}
                required
                minLength={8}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-full btn-lg"
              style={{ background: '#4f46e5', marginTop: '0.5rem' }}
              disabled={loading}
            >
              {loading ? <><span className="spinner" /> Activating account...</> : 'Accept Invite & Join Ops'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

