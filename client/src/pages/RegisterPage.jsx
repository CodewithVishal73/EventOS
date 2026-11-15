import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { loadGoogleScript, promptGoogleOAuth } from '../lib/googleAuth';
import AuthLayout from '../ui/AuthLayout';
import Button from '../ui/Button';
import FormField from '../ui/FormField';
import Divider from '../ui/Divider';
import ProviderButton from '../ui/ProviderButton';
import Banner from '../ui/Banner';

export default function RegisterPage() {
  const { register, googleLogin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '' });
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [registeredEmail, setRegisteredEmail] = useState(null);

  // Pre-load Google script on mount
  useEffect(() => {
    document.title = 'Create Account — EventOS';
    loadGoogleScript().catch(() => {});
  }, []);

  const handleGoogleSignup = useCallback(async () => {
    setError('');
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) {
      setError('Google Client ID is not configured. Please add VITE_GOOGLE_CLIENT_ID to client/.env');
      return;
    }

    setGoogleLoading(true);
    try {
      const tokenResponse = await promptGoogleOAuth(clientId);
      const user = await googleLogin(tokenResponse);
      toast.success('Account Created!', `Welcome ${user.name}! Signed in with Google.`);
      navigate('/events');
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Google sign-up failed. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  }, [googleLogin, navigate, toast]);

  const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      await register({
        name: form.name,
        email: form.email,
        password: form.password,
        phone: form.phone || undefined,
      });
      toast.success('Account Created!', 'Please verify your email address.');
      setRegisteredEmail(form.email);
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const altLinks = (
    <>
      <p>
        Already registered? <Link to="/login">Sign in</Link>
      </p>
      <p>
        Organizing events? <Link to="/organizer/signup">Create an organizer account</Link>
      </p>
    </>
  );

  if (registeredEmail) {
    return (
      <AuthLayout
        portal="attendee"
        title="Check your inbox"
        lead={`We sent a verification link to ${registeredEmail}. Click the link to verify your address.`}
        altLinks={
          <p>
            Ready to sign in? <Link to="/login">Sign in</Link>
          </p>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <Banner variant="info">
            If running locally without external SMTP, the verification link was printed directly to the server terminal.
          </Banner>

          <Button
            variant="primary"
            onClick={() => navigate('/login')}
            full
          >
            Sign in
          </Button>

          <Button
            variant="secondary"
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
      title="Create an account"
      lead="Register to get tickets and keep them on your phone."
      topLinkText="Sign in"
      topLinkHref="/login"
      errorSummary={error ? { title: error, items: [] } : null}
      altLinks={altLinks}
    >
      <form onSubmit={handleSubmit} noValidate>
        <FormField id="reg-name" label="Full name" required>
          <input
            id="reg-name"
            name="name"
            type="text"
            className="ctl"
            placeholder="Your full name"
            value={form.name}
            onChange={handleChange}
            required
          />
        </FormField>

        <FormField
          id="reg-email"
          label="Email"
          helpText="Use your institution domain if registering for organization events."
          required
        >
          <input
            id="reg-email"
            name="email"
            type="email"
            className="ctl"
            placeholder="name@example.com"
            value={form.email}
            onChange={handleChange}
            required
          />
        </FormField>

        <FormField id="reg-phone" label="Phone (optional)">
          <input
            id="reg-phone"
            name="phone"
            type="tel"
            className="ctl"
            placeholder="+91 98765 43210"
            value={form.phone}
            onChange={handleChange}
          />
        </FormField>

        <FormField
          id="reg-password"
          label="Password"
          helpText="Use at least 8 characters."
          required
        >
          <input
            id="reg-password"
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
            id="register-submit"
            type="submit"
            variant="primary"
            loading={loading}
            full
          >
            Create account
          </Button>
        </div>
      </form>

      <Divider>or</Divider>

      <ProviderButton
        id="google-signin-btn-register"
        provider="google"
        onClick={handleGoogleSignup}
        loading={googleLoading}
      />
    </AuthLayout>
  );
}
