import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { loadGoogleScript, promptGoogleOAuth } from '../lib/googleAuth';
import AuthLayout from '../ui/AuthLayout';
import Button from '../ui/Button';
import Divider from '../ui/Divider';
import ProviderButton from '../ui/ProviderButton';
import FormField from '../ui/FormField';

export default function LoginPage() {
  const { login, googleLogin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'Sign In — EventOS';
  }, []);

  // Keep fields clean on mount and prevent aggressive browser autofill
  useEffect(() => {
    setForm({ email: '', password: '' });
  }, []);

  // Pre-load Google script on mount
  useEffect(() => {
    loadGoogleScript().catch(() => {});
  }, []);

  const handleGoogleLogin = useCallback(async () => {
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
      toast.success('Welcome!', `Signed in as ${user.name}`);
      const searchParams = new URLSearchParams(location.search);
      const returnTo = searchParams.get('returnTo');
      if (returnTo) navigate(returnTo);
      else if (user.role === 'admin') navigate('/admin/settings');
      else navigate('/events');
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Google sign-in failed. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  }, [googleLogin, navigate, location.search, toast]);

  const handleChange = (e) => {
    const field = e.target.dataset.field || e.target.name;
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(form.email.trim(), form.password);
      toast.success('Welcome back!', `Logged in as ${user.name}`);
      const searchParams = new URLSearchParams(location.search);
      const returnTo = searchParams.get('returnTo');
      if (returnTo) {
        navigate(returnTo);
      } else if (user.role === 'admin') {
        navigate('/admin/settings');
      } else {
        navigate('/events');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const altLinks = (
    <>
      <p>
        New here? <Link to="/register">Create an account</Link>
      </p>
      <p>
        Organizing events? <Link to="/organizer/login">Organizer sign in</Link>
      </p>
    </>
  );

  return (
    <AuthLayout
      portal="attendee"
      title="Sign in"
      lead="Use your account to see your tickets and registrations."
      errorSummary={error ? { title: error, items: [] } : null}
      altLinks={altLinks}
    >
      <form onSubmit={handleSubmit} autoComplete="off" noValidate>
        {/* Autofill traps to prevent browser credential managers from pre-filling fields automatically */}
        <div style={{ position: 'absolute', opacity: 0, height: 0, width: 0, pointerEvents: 'none', overflow: 'hidden' }} aria-hidden="true">
          <input type="text" name="username_decoy" aria-label="Username decoy" tabIndex={-1} autoComplete="username" />
          <input type="password" name="password_decoy" aria-label="Password decoy" tabIndex={-1} autoComplete="current-password" />
        </div>

        <FormField id="login-email" label="Email" required>
          <input
            id="login-email"
            name="auth_user_identity"
            data-field="email"
            type="text"
            className="ctl"
            placeholder="name@example.com"
            value={form.email}
            onChange={handleChange}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck="false"
            data-lpignore="true"
            data-1p-ignore="true"
            data-form-type="other"
            required
          />
        </FormField>

        <FormField
          id="login-password"
          label="Password"
          labelRight={<Link to="/forgot-password">Forgot password?</Link>}
          required
        >
          <div style={{ position: 'relative', width: '100%' }}>
            <input
              id="login-password"
              name="auth_user_secret"
              data-field="password"
              type="text"
              style={{
                WebkitTextSecurity: showPassword ? 'none' : 'disc',
                textSecurity: showPassword ? 'none' : 'disc',
                paddingRight: '48px',
              }}
              className="ctl"
              placeholder="••••••••"
              value={form.password}
              onChange={handleChange}
              autoComplete="new-password"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck="false"
              data-lpignore="true"
              data-1p-ignore="true"
              data-form-type="other"
              required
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

        <div style={{ marginTop: '24px' }}>
          <Button
            id="login-submit"
            type="submit"
            variant="primary"
            loading={loading}
            full
          >
            Sign in
          </Button>
        </div>
      </form>

      <Divider>or</Divider>

      <ProviderButton
        id="google-signin-btn-login"
        provider="google"
        onClick={handleGoogleLogin}
        loading={googleLoading}
      />
    </AuthLayout>
  );
}
