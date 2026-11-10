import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { loadGoogleScript, promptGoogleOAuth } from '../../lib/googleAuth';
import LogoMark from '../../ui/LogoMark';
import Button from '../../ui/Button';
import Pill from '../../ui/Pill';
import styles from '../AuthPage.module.css';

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
      toast.success('Welcome to Ops Command!', `Signed in as ${org.name}`);
      const searchParams = new URLSearchParams(location.search);
      const returnTo = searchParams.get('returnTo');
      if (returnTo) navigate(returnTo);
      else if (org.role === 'admin') navigate('/admin/settings');
      else navigate('/organizer/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Google sign-in failed for organizer portal. Please try again.');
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
      toast.success('Welcome to Ops Command!', `Signed in as ${org.name}`);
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

  return (
    <div className={styles.authContainer}>
      <div className={styles.authCard}>
        <div className={styles.brandRow}>
          <LogoMark size={28} />
          <span className={styles.brandName}>EventOS</span>
          <Pill variant="quiet" style={{ marginLeft: '4px' }}>Ops Portal</Pill>
        </div>

        <h1 className={styles.title}>Organizer Sign In</h1>
        <p className={styles.subtitle}>Operations command for verified coordinators and administrators</p>

        {error && (
          <div className={styles.errorBanner} role="alert">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className={styles.form} autoComplete="off">
          {/* Decoy credential inputs to absorb browser autofill managers on initial render */}
          <div style={{ position: 'absolute', opacity: 0, height: 0, width: 0, pointerEvents: 'none', overflow: 'hidden' }} aria-hidden="true">
            <input type="text" name="username_decoy" tabIndex={-1} autoComplete="username" />
            <input type="password" name="password_decoy" tabIndex={-1} autoComplete="current-password" />
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.label} htmlFor="org-email">
              Organizer / Admin Email
            </label>
            <input
              id="org-email"
              name="auth_org_identity"
              data-field="email"
              type="text"
              className={styles.input}
              placeholder="organizer@institution.edu"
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
          </div>

          <div className={styles.fieldGroup}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className={styles.label} htmlFor="org-password">
                Password
              </label>
              <Link to="/organizer/forgot-password" className={styles.link} style={{ fontSize: 'var(--text-xs)' }}>
                Forgot password?
              </Link>
            </div>
            <div className={styles.passwordWrapper}>
              <input
                id="org-password"
                name="auth_org_secret"
                data-field="password"
                type="text"
                style={{
                  WebkitTextSecurity: showPassword ? 'none' : 'disc',
                  textSecurity: showPassword ? 'none' : 'disc',
                }}
                className={styles.input}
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
                className={styles.passwordToggle}
                onClick={() => setShowPassword(!showPassword)}
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <Button
            id="org-login-submit"
            type="submit"
            variant="primary"
            size="md"
            disabled={loading}
            style={{ width: '100%', marginTop: 'var(--space-2)' }}
          >
            {loading ? 'Authenticating...' : 'Enter Command Center'}
          </Button>
        </form>

        {/* Google OAuth Divider */}
        <div className={styles.divider}>
          <span className={styles.dividerText}>or continue with</span>
        </div>

        {/* Google Sign-In Button */}
        <button
          id="google-signin-btn-org"
          type="button"
          onClick={handleGoogleOrgLogin}
          disabled={googleLoading}
          className={styles.googleBtn}
        >
          <svg width="18" height="18" viewBox="0 0 48 48" fill="none">
            <path d="M47.532 24.552c0-1.636-.146-3.2-.418-4.698H24.48v8.883h12.964c-.558 2.908-2.254 5.374-4.806 7.026v5.84h7.78c4.552-4.192 7.114-10.36 7.114-17.05z" fill="#4285F4"/>
            <path d="M24.48 48c6.48 0 11.916-2.148 15.888-5.826l-7.78-5.84c-2.148 1.44-4.896 2.292-8.108 2.292-6.228 0-11.502-4.206-13.388-9.864H2.956v6.03C6.914 42.68 15.112 48 24.48 48z" fill="#34A853"/>
            <path d="M11.092 28.762A14.49 14.49 0 0 1 10.36 24c0-1.656.286-3.264.732-4.762v-6.03H2.956A23.964 23.964 0 0 0 .48 24c0 3.864.924 7.524 2.476 10.792l8.136-6.03z" fill="#FBBC05"/>
            <path d="M24.48 9.374c3.51 0 6.654 1.206 9.13 3.576l6.846-6.846C36.388 2.388 30.96 0 24.48 0 15.112 0 6.914 5.32 2.956 13.208l8.136 6.03C12.978 13.58 18.252 9.374 24.48 9.374z" fill="#EA4335"/>
          </svg>
          <span>{googleLoading ? 'Signing in with Google...' : 'Continue with Google'}</span>
        </button>

        <div className={styles.footerLinks}>
          <div>
            New event organizer?{' '}
            <Link to="/organizer/signup" className={styles.link}>
              Create Organizer Account
            </Link>
          </div>
          <div style={{ marginTop: 'var(--space-3)', paddingTop: 'var(--space-3)', borderTop: '1px solid var(--color-border)' }}>
            <Link to="/login" className={styles.link} style={{ fontSize: 'var(--text-xs)' }}>
              Attendee Portal
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
