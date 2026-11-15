import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { loadGoogleScript, promptGoogleOAuth } from '../../lib/googleAuth';
import AuthLayout from '../../ui/AuthLayout';
import Button from '../../ui/Button';
import FormField from '../../ui/FormField';
import Divider from '../../ui/Divider';
import ProviderButton from '../../ui/ProviderButton';

export default function OrganizerLoginPage() {
  const { organizerLogin, organizerGoogleLogin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  // Keep fields clean on mount and prevent aggressive browser autofill
  useEffect(() => {
    document.title = 'Organizer Sign In — EventOS';
    setForm({ email: '', password: '' });
  }, []);

  // Pre-load Google script on mount
  useEffect(() => {
    loadGoogleScript().catch(() => {});
  }, []);

  const handleGoogleOrgLogin = useCallback(async () => {
    setError('');
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) {
      setError('Google Client ID is not configured. Please add VITE_GOOGLE_CLIENT_ID to client/.env');
      return;
    }

    setGoogleLoading(true);
    try {
      const tokenResponse = await promptGoogleOAuth(clientId);
      const org = await organizerGoogleLogin(tokenResponse);
      toast.success('Welcome!', `Signed in as ${org.name}`);
      const searchParams = new URLSearchParams(location.search);
      const returnTo = searchParams.get('returnTo');
      if (returnTo) navigate(returnTo);
      else if (org.role === 'admin') navigate('/admin/settings');
      else navigate('/organizer/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Google sign-in failed. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  }, [organizerGoogleLogin, navigate, location.search, toast]);

  const handleChange = (e) => {
    const field = e.target.dataset.field || e.target.name;
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const org = await organizerLogin(form.email.trim(), form.password);
      toast.success('Welcome!', `Signed in as ${org.name}`);
      const searchParams = new URLSearchParams(location.search);
      const returnTo = searchParams.get('returnTo');
      if (returnTo) {
        navigate(returnTo);
      } else if (org.role === 'admin') {
        navigate('/admin/settings');
      } else {
        navigate('/organizer/dashboard');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid credentials or unauthorized account.');
    } finally {
      setLoading(false);
    }
  };

  const altLinks = (
    <>
      <p>
        New organizer? <Link to="/organizer/signup">Create an organizer account</Link>
      </p>
      <p>
        Looking for events? <Link to="/login">Attendee sign in</Link>
      </p>
    </>
  );

  return (
    <AuthLayout
      portal="organizer"
      title="Organizer sign in"
      lead="Manage your events, registrations and check-in."
      topLinkText="Create account"
      topLinkHref="/organizer/signup"
      errorSummary={error ? { title: error, items: [] } : null}
      altLinks={altLinks}
    >
      <form onSubmit={handleSubmit} autoComplete="off" noValidate>
        {/* Decoy credential inputs to absorb browser autofill managers on initial render */}
        <div style={{ position: 'absolute', opacity: 0, height: 0, width: 0, pointerEvents: 'none', overflow: 'hidden' }} aria-hidden="true">
          <input type="text" name="username_decoy" aria-label="Username decoy" tabIndex={-1} autoComplete="username" />
          <input type="password" name="password_decoy" aria-label="Password decoy" tabIndex={-1} autoComplete="current-password" />
        </div>

        <FormField id="org-email" label="Email" required>
          <input
            id="org-email"
            name="auth_org_identity"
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
          id="org-password"
          label="Password"
          labelRight={<Link to="/organizer/forgot-password">Forgot password?</Link>}
          required
        >
          <div style={{ position: 'relative', width: '100%' }}>
            <input
              id="org-password"
              name="auth_org_secret"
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
            id="org-login-submit"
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
        id="google-signin-btn-org"
        provider="google"
        onClick={handleGoogleOrgLogin}
        loading={googleLoading}
      />
    </AuthLayout>
  );
}
