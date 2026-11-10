import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { loadGoogleScript, promptGoogleOAuth } from '../lib/googleAuth';
import LogoMark from '../ui/LogoMark';
import Button from '../ui/Button';
import styles from './AuthPage.module.css';

export default function LoginPage() {
  const { login, googleLogin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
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
      if (user.role === 'admin') navigate('/admin/settings');
      else navigate('/events');
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Google sign-in failed. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  }, [googleLogin, navigate, toast]);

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
      if (user.role === 'admin') {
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

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <Link to="/" className={styles.brand} aria-label="EventOS home">
          <LogoMark size={28} />
          <span className={styles.brandWordmark}>
            Event<span className={styles.brandAccent}>OS</span>
          </span>
        </Link>

        <div className={styles.header}>
          <h1 className={styles.title}>Attendee Sign In</h1>
          <p className={styles.subtitle}>
            Sign in to view your tickets, schedules, and college event passes
          </p>
        </div>

        {error && (
          <div className={styles.errorWell} role="alert">
            <AlertCircle size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className={styles.form} autoComplete="off">
          {/* Autofill traps to prevent browser credential managers from pre-filling fields automatically */}
          <div style={{ position: 'absolute', opacity: 0, height: 0, width: 0, pointerEvents: 'none', overflow: 'hidden' }} aria-hidden="true">
            <input type="text" name="username_decoy" tabIndex={-1} autoComplete="username" />
            <input type="password" name="password_decoy" tabIndex={-1} autoComplete="current-password" />
          </div>

          <div className={styles.group}>
            <label className={styles.label} htmlFor="login-email">Attendee Email Address</label>
            <input
              id="login-email"
              name="auth_user_identity"
              data-field="email"
              type="text"
              className={styles.input}
              placeholder="name@institution.edu"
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

          <div className={styles.group}>
            <div className={styles.labelRow}>
              <label className={styles.label} htmlFor="login-password">Password</label>
              <Link to="/forgot-password" className={styles.forgotLink}>Forgot password?</Link>
            </div>
            <div className={styles.inputWrapper}>
              <input
                id="login-password"
                name="auth_user_secret"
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
                className={styles.eyeToggle}
                onClick={() => setShowPassword(!showPassword)}
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} strokeWidth={2} /> : <Eye size={16} strokeWidth={2} />}
              </button>
            </div>
          </div>

          <Button
            id="login-submit"
            type="submit"
            variant="primary"
            loading={loading}
            fullWidth
          >
            Sign In as Attendee
          </Button>
        </form>

        <div className={styles.divider}>
          <div className={styles.dividerLine} />
          <span>or continue with</span>
          <div className={styles.dividerLine} />
        </div>

        <button
          id="google-signin-btn-login"
          type="button"
          onClick={handleGoogleLogin}
          disabled={googleLoading}
          className={styles.googleBtn}
        >
          {googleLoading ? (
            'Connecting to Google...'
          ) : (
            <>
              <svg width="18" height="18" viewBox="0 0 48 48" fill="none">
                <path d="M47.532 24.552c0-1.636-.146-3.2-.418-4.698H24.48v8.883h12.964c-.558 2.908-2.254 5.374-4.806 7.026v5.84h7.78c4.552-4.192 7.114-10.36 7.114-17.05z" fill="#4285F4"/>
                <path d="M24.48 48c6.48 0 11.916-2.148 15.888-5.826l-7.78-5.84c-2.148 1.44-4.896 2.292-8.108 2.292-6.228 0-11.502-4.206-13.388-9.864H2.956v6.03C6.914 42.68 15.112 48 24.48 48z" fill="#34A853"/>
                <path d="M11.092 28.762A14.49 14.49 0 0 1 10.36 24c0-1.656.286-3.264.732-4.762v-6.03H2.956A23.964 23.964 0 0 0 .48 24c0 3.864.924 7.524 2.476 10.792l8.136-6.03z" fill="#FBBC05"/>
                <path d="M24.48 9.374c3.51 0 6.654 1.206 9.13 3.576l6.846-6.846C36.388 2.388 30.96 0 24.48 0 15.112 0 6.914 5.32 2.956 13.208l8.136 6.03C12.978 13.58 18.252 9.374 24.48 9.374z" fill="#EA4335"/>
              </svg>
              <span>Continue with Google</span>
            </>
          )}
        </button>

        <div className={styles.footer}>
          Don't have an account? <Link to="/register" className={styles.footerLink}>Sign Up</Link>
          <div className={styles.organizerSection}>
            <span>Are you an event staff or college organizer? </span>
            <Link to="/organizer/login" className={styles.footerLink}>
              Organizer Portal Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
