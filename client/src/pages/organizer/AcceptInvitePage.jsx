import { useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import AuthLayout from '../../ui/AuthLayout';
import Button from '../../ui/Button';
import FormField from '../../ui/FormField';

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
    <AuthLayout
      portal="organizer"
      title="Accept invitation"
      lead="Complete your profile to join the event organizer team."
      errorSummary={error ? { title: error, items: [] } : null}
      altLinks={
        <p>
          Already have an account? <Link to="/organizer/login">Sign in</Link>
        </p>
      }
    >
      {!token ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <p style={{ color: 'var(--color-danger, #A52A26)', fontSize: '14px', margin: 0 }}>
            No invitation token provided. Please open the link sent to your email.
          </p>
          <Link to="/organizer/login" style={{ textDecoration: 'none' }}>
            <Button variant="primary" full>
              Sign in
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          <FormField id="invite-name" label="Full name" required>
            <input
              id="invite-name"
              name="name"
              type="text"
              className="ctl"
              placeholder="Full name"
              value={form.name}
              onChange={handleChange}
              required
            />
          </FormField>

          <FormField
            id="invite-password"
            label="Password"
            helpText="Use at least 8 characters."
            required
          >
            <input
              id="invite-password"
              name="password"
              type="password"
              className="ctl"
              placeholder="••••••••"
              value={form.password}
              onChange={handleChange}
              required
              minLength={8}
            />
          </FormField>

          <div style={{ marginTop: '24px' }}>
            <Button
              type="submit"
              variant="primary"
              loading={loading}
              full
            >
              Accept invitation
            </Button>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
