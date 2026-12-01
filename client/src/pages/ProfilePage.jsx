import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../lib/api';
import { promptGoogleOAuth } from '../lib/googleAuth';
import Container from '../ui/Container';
import SettingsSection from '../ui/SettingsSection';
import FormField from '../ui/FormField';
import Button from '../ui/Button';
import Pill from '../ui/Pill';
import Banner from '../ui/Banner';

export default function ProfilePage() {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [resending, setResending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [verifyLink, setVerifyLink] = useState(null);
  const [verifyingDirect, setVerifyingDirect] = useState(false);
  const [form, setForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
  });

  const handleUpgradeToOrganizer = async () => {
    setUpgrading(true);
    try {
      const res = await api.post('/auth/become-organizer');
      if (res.data.pendingApproval) {
        toast.info('Upgrade Submitted', res.data.message);
      } else if (res.data.token) {
        localStorage.setItem('eventos_organizer_token', res.data.token);
        localStorage.setItem('eventos_organizer_user', JSON.stringify(res.data.user));
        toast.success('Organizer Access Granted', 'Your account has been upgraded to organizer.');
        navigate('/organizer/dashboard');
      }
    } catch (err) {
      toast.error('Upgrade Failed', err.response?.data?.message || 'Could not upgrade account.');
    } finally {
      setUpgrading(false);
    }
  };

  if (!user) return null;

  const isVerified = Boolean(user.emailVerifiedAt);

  const handleResend = async () => {
    setResending(true);
    setVerifyLink(null);
    try {
      const res = await api.post('/auth/resend-verification', { email: user.email });
      if (res.data.smtpConfigured === false && res.data.verifyUrl) {
        setVerifyLink(res.data.verifyUrl);
        toast.info('Verification Link Ready', 'SMTP not configured. Use the link below to verify your email.');
      } else {
        toast.success('Verification Email Sent', res.data.message || 'Check your inbox for the link.');
      }
    } catch (err) {
      toast.error('Error', err.response?.data?.message || 'Could not send verification email.');
    } finally {
      setResending(false);
    }
  };

  const handleVerifyDirect = async () => {
    setVerifyingDirect(true);
    try {
      const credentials = user.demoDirectVerification
        ? {}
        : await promptGoogleOAuth(import.meta.env.VITE_GOOGLE_CLIENT_ID);
      const res = await api.post('/auth/verify-direct', { access_token: credentials.access_token });
      if (res.data.user?.emailVerifiedAt) {
        localStorage.setItem('eventos_user', JSON.stringify(res.data.user));
        setUser(res.data.user);
        toast.success('Email Verified', 'You can now register for eligible events.');
      } else {
        toast.error('Verification Pending', 'Your account has not been verified yet.');
      }
    } catch (err) {
      toast.error('Verification Failed', err.response?.data?.message || err.message || 'Could not verify email directly.');
    } finally {
      setVerifyingDirect(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put('/auth/me', form);
      if (res.data.success) {
        toast.success('Profile Updated', 'Your profile details have been saved.');
      }
    } catch (err) {
      toast.error('Update Failed', err.response?.data?.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div style={{ padding: '40px 0 64px' }}>
      <Container size="settings">
        <h1 style={{ fontSize: '34px', fontWeight: 700, margin: '0 0 24px', letterSpacing: '-0.02em', color: 'var(--color-ink, #0D0D0D)' }}>
          Profile
        </h1>

        {/* 1. Personal Details Section */}
        <SettingsSection
          title="Personal details"
          description="Shown on your tickets and registrations."
        >
          <form onSubmit={handleSaveProfile} noValidate>
            <FormField id="profile-name" label="Full name" required>
              <input
                id="profile-name"
                type="text"
                className="ctl"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </FormField>

            <FormField id="profile-email" label="Email" helpText="Email cannot be changed directly.">
              <input
                id="profile-email"
                type="email"
                className="ctl dis"
                value={user.email}
                disabled
              />
            </FormField>

            <FormField id="profile-phone" label="Phone" helpText="Used only for event updates.">
              <input
                id="profile-phone"
                type="tel"
                className="ctl"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98765 43210"
              />
            </FormField>

            <div style={{ marginTop: '8px' }}>
              <Button type="submit" variant="primary" loading={saving}>
                Save changes
              </Button>
            </div>
          </form>
        </SettingsSection>

        {/* 2. Email Verification Section */}
        <SettingsSection
          title="Email verification"
          description="Required before registering for events."
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <Pill variant={isVerified ? 'in' : 'danger'}>
                {isVerified ? 'Verified' : 'Unverified'}
              </Pill>
              <span style={{ fontSize: '14px', color: 'var(--color-ink-2, #292929)' }}>
                {isVerified
                  ? `Confirmed on ${new Date(user.emailVerifiedAt).toLocaleDateString()}`
                  : 'Verification required to access event tickets.'}
              </span>
            </div>

            {!isVerified && (
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleResend}
                  loading={resending}
                >
                  Resend verification email
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleVerifyDirect}
                  loading={verifyingDirect}
                >
                  Verify directly
                </Button>
              </div>
            )}

            {verifyLink && (
              <Banner variant="info" title="Verification link generated">
                <p style={{ wordBreak: 'break-all', fontFamily: 'var(--font-mono)', fontSize: '13px', margin: '4px 0 8px' }}>
                  {verifyLink}
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    navigator.clipboard.writeText(verifyLink);
                    toast.success('Copied', 'Verification link copied to clipboard.');
                  }}
                >
                  Copy link
                </Button>
              </Banner>
            )}
          </div>
        </SettingsSection>

        {/* 3. Institution Affiliation Section */}
        <SettingsSection
          title="Institution affiliation"
          description="Access organization-restricted events and activities."
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <Pill variant={user.college ? 'in' : 'neutral'}>
                {user.college ? 'Affiliated' : 'Independent'}
              </Pill>
              <span style={{ fontSize: '15px', fontWeight: 600, color: 'var(--color-ink, #0D0D0D)' }}>
                {user.college ? user.college.name : 'Independent participant'}
              </span>
            </div>
            <p style={{ fontSize: '14px', color: 'var(--color-muted, #525252)', margin: 0, lineHeight: 1.5 }}>
              {user.college
                ? `Affiliated with ${user.college.name} via verified institution email domain.`
                : 'Your email address is not linked to an organization domain. You can access all public events.'}
            </p>
          </div>
        </SettingsSection>

        {/* 4. Organizer Role Section */}
        <SettingsSection
          title="Organizer access"
          description="Create events, publish schedules, and check attendees in."
        >
          {['organizer', 'admin'].includes(user.role) ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <Pill variant="in">Active organizer</Pill>
                <span style={{ fontSize: '14px', color: 'var(--color-ink-2)' }}>
                  You have access to manage events and check people in.
                </span>
              </div>
              <div>
                <a href="/organizer/dashboard" style={{ textDecoration: 'none' }}>
                  <Button variant="primary">
                    Open organizer dashboard
                  </Button>
                </a>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <p style={{ fontSize: '14px', color: 'var(--color-ink-2)', margin: 0, lineHeight: 1.5 }}>
                Publish events, manage registration rosters, and check attendees in at the door.
              </p>
              {isVerified ? (
                <div>
                  <Button
                    type="button"
                    variant="primary"
                    onClick={handleUpgradeToOrganizer}
                    loading={upgrading}
                  >
                    Upgrade to organizer
                  </Button>
                </div>
              ) : (
                <Banner variant="info">
                  Verify your email address above to enable organizer privileges.
                </Banner>
              )}
            </div>
          )}
        </SettingsSection>

        {/* 5. Session / Sign Out Section */}
        <SettingsSection
          title="Sign out"
          description="End your current session on this device."
          danger
        >
          <div>
            <Button
              type="button"
              variant="secondary"
              onClick={handleLogout}
            >
              Sign out
            </Button>
          </div>
        </SettingsSection>
      </Container>
    </div>
  );
}
