import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import { useToast } from '../context/ToastContext';
import AuthLayout from '../ui/AuthLayout';
import Button from '../ui/Button';
import FormField from '../ui/FormField';
import Banner from '../ui/Banner';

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

  const signInPath = isOrganizer ? '/organizer/login' : '/login';

  return (
    <AuthLayout
      portal={isOrganizer ? 'organizer' : 'attendee'}
      title="Reset password"
      lead="Enter the email address associated with your account."
      errorSummary={error ? { title: error, items: [] } : null}
      altLinks={
        <p>
          Remember your password? <Link to={signInPath}>Sign in</Link>
        </p>
      }
    >
      {submitted ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <Banner variant="success" title="Instructions sent">
            If an account matches <strong>{email}</strong>, password reset steps have been sent.
          </Banner>
          <Link to={signInPath} style={{ textDecoration: 'none' }}>
            <Button variant="primary" full>
              Sign in
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          <FormField id="forgot-email" label="Email" required>
            <input
              id="forgot-email"
              type="email"
              className="ctl"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </FormField>

          <div style={{ marginTop: '24px' }}>
            <Button
              type="submit"
              variant="primary"
              loading={loading}
              full
            >
              Send reset link
            </Button>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
