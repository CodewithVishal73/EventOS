import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Mail, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { loadGoogleScript, promptGoogleOAuth } from '../lib/googleAuth';
import LogoMark from '../ui/LogoMark';
import Button from '../ui/Button';
import styles from './AuthPage.module.css';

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

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <Link to="/" className={styles.brand} aria-label="EventOS home">
          <LogoMark size={28} />
          <span className={styles.brandWordmark}>
            Event<span className={styles.brandAccent}>OS</span>
          </span>
        </Link>

        {registeredEmail ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <span className={styles.iconCircle} style={{ width: '48px', height: '48px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-accent-soft)', color: 'var(--color-accent)', borderRadius: 'var(--radius-sm)' }}>
                <Mail size={24} strokeWidth={2} />
              </span>
            </div>
            <div className={styles.header}>
              <h1 className={styles.title}>Check your inbox</h1>
              <p className={styles.subtitle}>
                We sent a verification link to <strong>{registeredEmail}</strong>. Click the link to verify your address and affiliate with your college.
              </p>
            </div>
            <div className={styles.infoWell}>
              <strong>Development mode notice:</strong> If running locally without SMTP configured, the verification link was printed directly to the server terminal.
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              <Button
                variant="primary"
                onClick={() => navigate('/events')}
                fullWidth
              >
                Browse Public Events
              </Button>
              <Button
                variant="secondary"
                onClick={() => navigate('/login')}
                fullWidth
              >
                Proceed to Sign In
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className={styles.header}>
              <h1 className={styles.title}>Create your account</h1>
              <p className={styles.subtitle}>Join campus conferences, hackathons, and student fests</p>
            </div>

            {error && (
              <div className={styles.errorWell} role="alert">
                <AlertCircle size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className={styles.form}>
              <div className={styles.group}>
                <label className={styles.label} htmlFor="reg-name">Full Name</label>
                <input
                  id="reg-name"
                  name="name"
                  type="text"
                  className={styles.input}
                  placeholder="Aanya Sharma"
                  value={form.name}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className={styles.group}>
                <label className={styles.label} htmlFor="reg-email">Email Address</label>
                <input
                  id="reg-email"
                  name="email"
                  type="email"
                  className={styles.input}
                  placeholder="student@college.edu"
                  value={form.email}
                  onChange={handleChange}
                  required
                />
                <span className={styles.hint}>
                  Use your college domain to automatically access restricted college events once verified.
                </span>
              </div>

              <div className={styles.group}>
                <label className={styles.label} htmlFor="reg-phone">Phone Number (optional)</label>
                <input
                  id="reg-phone"
                  name="phone"
                  type="tel"
                  className={styles.input}
                  placeholder="+91 98765 43210"
                  value={form.phone}
                  onChange={handleChange}
                />
              </div>

              <div className={styles.group}>
                <label className={styles.label} htmlFor="reg-password">Password (min 8 characters)</label>
                <input
                  id="reg-password"
                  name="password"
                  type="password"
                  className={styles.input}
                  placeholder="••••••••"
                  value={form.password}
                  onChange={handleChange}
                  required
                  minLength={8}
                />
              </div>

              <Button
                id="register-submit"
                type="submit"
                variant="primary"
                loading={loading}
                fullWidth
              >
                Create Attendee Account
              </Button>
            </form>

            <div className={styles.divider}>
              <div className={styles.dividerLine} />
              <span>or sign up with</span>
              <div className={styles.dividerLine} />
            </div>

            <button
              id="google-signin-btn-register"
              type="button"
              onClick={handleGoogleSignup}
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
              Already have an account? <Link to="/login" className={styles.footerLink}>Sign in</Link>
              <div className={styles.organizerSection}>
                <span>Are you an event organizer? </span>
                <Link to="/organizer/login" className={styles.footerLink}>
                  Organizer Portal
                </Link>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
