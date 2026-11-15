import { useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import api from '../lib/api';
import { useToast } from '../context/ToastContext';
import AuthLayout from '../ui/AuthLayout';
import Button from '../ui/Button';
import FormField from '../ui/FormField';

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
      <AuthLayout
        portal="attendee"
        title="Invalid reset link"
        lead="No password reset token was provided. Request a new password reset link."
        altLinks={
          <p>
            Remember your password? <Link to="/login">Sign in</Link>
          </p>
        }
      >
        <Button as={Link} to="/forgot-password" variant="primary" full>
          Request password reset
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      portal="attendee"
      title="Set new password"
      lead="Choose a secure password with at least 8 characters."
      errorSummary={error ? { title: error, items: [] } : null}
      altLinks={
        <p>
          Remember your password? <Link to="/login">Sign in</Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} noValidate>
        <FormField id="new-password" label="New password" required>
          <div style={{ position: 'relative', width: '100%' }}>
            <input
              id="new-password"
              type={showPassword ? 'text' : 'password'}
              className="ctl"
              style={{ paddingRight: '48px' }}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              style={{
                position: 'absolute',
                right: 0,
                top: 0,
                width: '44px',
                height: '44px',
                minWidth: '44px',
                minHeight: '44px',
                border: 0,
                background: 'none',
                display: 'grid',
                placeItems: 'center',
                color: 'var(--color-ink-2, #292929)',
                cursor: 'pointer',
                padding: 0,
              }}
            >
              {showPassword ? <EyeOff size={18} strokeWidth={1.5} /> : <Eye size={18} strokeWidth={1.5} />}
            </button>
          </div>
        </FormField>

        <FormField id="confirm-password" label="Confirm password" required>
          <input
            id="confirm-password"
            type={showPassword ? 'text' : 'password'}
            className="ctl"
            placeholder="••••••••"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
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
            Save password
          </Button>
        </div>
      </form>
    </AuthLayout>
  );
}
