import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import api from '../../lib/api';
import { loadGoogleScript, promptGoogleOAuth } from '../../lib/googleAuth';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import AuthLayout from '../../ui/AuthLayout';
import Button from '../../ui/Button';
import FormField from '../../ui/FormField';
import Divider from '../../ui/Divider';
import ProviderButton from '../../ui/ProviderButton';
import Banner from '../../ui/Banner';

export default function OrganizerSignupPage() {
  const { setOrganizerFromInvite, organizerGoogleLogin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    collegeName: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [pendingApproval, setPendingApproval] = useState(false);

  useEffect(() => {
    document.title = 'Create Organizer Account — EventOS';
    loadGoogleScript().catch(() => {});
  }, []);

  const handleGoogleOrgSignup = useCallback(async () => {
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
      if (org.role === 'admin') navigate('/admin/settings');
      else navigate('/organizer/dashboard');
    } catch (err) {
      if (err.response?.data?.pendingApproval) {
        setPendingApproval(true);
        toast.info('Application Submitted', err.response.data.message);
      } else {
        setError(err.response?.data?.message || err.message || 'Google sign-up failed. Please try again.');
      }
    } finally {
      setGoogleLoading(false);
    }
  }, [organizerGoogleLogin, navigate, toast]);

  const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await api.post('/organizer/auth/register', form);

      if (res.data.pendingApproval) {
        setPendingApproval(true);
        toast.info('Application Submitted', res.data.message);
      } else if (res.data.token && res.data.user) {
        setOrganizerFromInvite(res.data.token, res.data.user);
        toast.success('Welcome!', `Account ready for ${res.data.user.name}`);
        navigate('/organizer/dashboard');
      } else {
        toast.success('Account Created', res.data.message);
        navigate('/organizer/login');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create organizer account. Please verify your details.');
    } finally {
      setLoading(false);
    }
  };

  const domain = (form.email.split('@')[1] || '').toLowerCase();
  const isFreeMail = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com'].includes(domain);
  const isInstitutional = domain.length > 3 && !isFreeMail;

  const altLinks = (
    <>
      <p>
        Already registered? <Link to="/organizer/login">Sign in</Link>
      </p>
      <p>
        Looking for events? <Link to="/register">Attendee sign up</Link>
      </p>
    </>
  );

  if (pendingApproval) {
    return (
      <AuthLayout
        portal="organizer"
        title="Application submitted"
        lead="Your organizer application has been sent for review."
        altLinks={
          <p>
            Ready to sign in? <Link to="/organizer/login">Sign in</Link>
          </p>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <Banner variant="info" title="Review in progress">
            You will be able to access the organizer portal once an administrator approves your account.
          </Banner>
          <Link to="/organizer/login" style={{ textDecoration: 'none' }}>
            <Button variant="primary" full>
              Sign in
            </Button>
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      portal="organizer"
      title="Create organizer account"
      lead="Publish events, manage registrations and check people in."
      topLinkText="Sign in"
      topLinkHref="/organizer/login"
      errorSummary={error ? { title: error, items: [] } : null}
      altLinks={altLinks}
    >
      <form onSubmit={handleSubmit} noValidate>
        <FormField id="org-name" label="Full name" required>
          <input
            id="org-name"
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
          id="org-email"
          label="Email"
          helpText={
            isInstitutional
              ? `Using organization domain (@${domain}) — auto-affiliates with your organization.`
              : isFreeMail
              ? 'Personal email (Gmail, Outlook, etc.) — creates an independent organizer account.'
              : undefined
          }
          required
        >
          <input
            id="org-email"
            name="email"
            type="email"
            className="ctl"
            placeholder="name@example.com"
            value={form.email}
            onChange={handleChange}
            required
          />
        </FormField>

        {isInstitutional && (
          <FormField id="org-collegeName" label="Institution or organization (optional)">
            <input
              id="org-collegeName"
              name="collegeName"
              type="text"
              className="ctl"
              placeholder="e.g. Apex University or Systems Institute"
              value={form.collegeName}
              onChange={handleChange}
            />
          </FormField>
        )}

        <FormField id="org-phone" label="Phone (optional)">
          <input
            id="org-phone"
            name="phone"
            type="tel"
            className="ctl"
            placeholder="+91 98765 43210"
            value={form.phone}
            onChange={handleChange}
          />
        </FormField>

        <FormField
          id="org-password"
          label="Password"
          helpText="Use at least 8 characters."
          required
        >
          <div style={{ position: 'relative', width: '100%' }}>
            <input
              id="org-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              className="ctl"
              style={{ paddingRight: '48px' }}
              placeholder="••••••••"
              value={form.password}
              onChange={handleChange}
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

        <div style={{ marginTop: '24px' }}>
          <Button
            id="org-signup-submit"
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
        id="google-signup-btn-org"
        provider="google"
        onClick={handleGoogleOrgSignup}
        loading={googleLoading}
      />
    </AuthLayout>
  );
}
