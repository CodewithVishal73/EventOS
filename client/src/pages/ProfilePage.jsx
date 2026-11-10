import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  AlertCircle,
  Building,
  Globe,
  Shield,
  Edit2,
  Copy,
  LogOut,
  ArrowUpRight
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../lib/api';
import Button from '../ui/Button';
import Pill from '../ui/Pill';
import styles from './ProfilePage.module.css';

export default function ProfilePage() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [resending, setResending] = useState(false);
  const [editing, setEditing] = useState(false);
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
      const res = await api.post('/auth/verify-direct');
      if (res.data.success) {
        toast.success('Email Verified', 'Your email has been verified successfully.');
        window.location.reload();
      }
    } catch (err) {
      toast.error('Verification Failed', err.response?.data?.message || 'Could not verify email directly.');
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
        setEditing(false);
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
    <div className={styles.container}>
      <header className={styles.header}>
        <h1 className={styles.title}>My Account & Profile</h1>
        <p className={styles.subtitle}>
          Manage your personal information, verified college affiliation, and security.
        </p>
      </header>

      {/* Personal Details */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Personal Details</h2>
          {!editing ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setEditing(true)}
            >
              <Edit2 size={14} style={{ marginRight: '4px' }} />
              Edit
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
          )}
        </div>

        {!editing ? (
          <div className={styles.rowList}>
            <div className={styles.rowItem}>
              <span className={styles.label}>FULL NAME</span>
              <strong className={styles.value}>{user.name}</strong>
            </div>
            <div className={styles.rowItem}>
              <span className={styles.label}>EMAIL ADDRESS</span>
              <span className={styles.value}>{user.email}</span>
            </div>
            <div className={styles.rowItem}>
              <span className={styles.label}>PHONE NUMBER</span>
              <span className={styles.value}>{user.phone || 'Not provided'}</span>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSaveProfile} className={styles.form}>
            <div className={styles.inputGroup}>
              <label className={styles.label}>Full Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                className={styles.input}
              />
            </div>
            <div className={styles.inputGroup}>
              <label className={styles.label}>Phone Number</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98765 43210"
                className={styles.input}
              />
            </div>
            <div>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={saving}
              >
                Save Profile
              </Button>
            </div>
          </form>
        )}
      </section>

      {/* Email Verification Status */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Email Verification Status</h2>
          <Pill variant={isVerified ? 'in' : 'danger'}>
            {isVerified ? 'Verified' : 'Unverified'}
          </Pill>
        </div>

        {isVerified ? (
          <div className={styles.statusRow}>
            <CheckCircle2 size={20} style={{ color: 'var(--color-accent)' }} />
            <div>
              <strong style={{ display: 'block', fontSize: 'var(--text-sm)', color: 'var(--color-ink)' }}>
                Email Verified
              </strong>
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)' }}>
                Verified on {new Date(user.emailVerifiedAt).toLocaleDateString()}
              </span>
            </div>
          </div>
        ) : (
          <div>
            <div className={styles.statusRow} style={{ marginBottom: 'var(--space-2)' }}>
              <AlertCircle size={20} style={{ color: 'var(--color-danger)' }} />
              <div>
                <strong style={{ display: 'block', fontSize: 'var(--text-sm)', color: 'var(--color-ink)' }}>
                  Email Unverified
                </strong>
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)' }}>
                  Verification is required before registering for events or campus activities.
                </span>
              </div>
            </div>

            <div className={styles.actions}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleResend}
                loading={resending}
              >
                Resend Verification Link
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleVerifyDirect}
                loading={verifyingDirect}
              >
                Verify Directly (Dev)
              </Button>
            </div>

            {verifyLink && (
              <div className={styles.infoBanner}>
                <div style={{ fontWeight: 600, color: 'var(--color-ink)', marginBottom: '4px' }}>
                  Verification Link (SMTP not configured):
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)', wordBreak: 'break-all', marginBottom: '8px' }}>
                  {verifyLink}
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard.writeText(verifyLink);
                    toast.success('Copied', 'Verification link copied to clipboard.');
                  }}
                >
                  <Copy size={12} style={{ marginRight: '4px' }} />
                  Copy Link
                </Button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* College Affiliation */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>College Affiliation</h2>
          <Pill variant={user.college ? 'in' : 'neutral'}>
            {user.college ? 'Affiliated' : 'Independent'}
          </Pill>
        </div>

        {user.college ? (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <Building size={18} style={{ color: 'var(--color-accent)' }} />
              <strong style={{ fontSize: 'var(--text-base)', color: 'var(--color-ink)' }}>
                {user.college.name}
              </strong>
            </div>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)', lineHeight: 'var(--leading-normal)', margin: '4px 0 0' }}>
              Your account is affiliated with {user.college.name} via verified institutional email domain.
            </p>
          </div>
        ) : (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <Globe size={18} style={{ color: 'var(--color-muted)' }} />
              <strong style={{ fontSize: 'var(--text-base)', color: 'var(--color-ink)' }}>
                Independent / Public Access
              </strong>
            </div>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)', lineHeight: 'var(--leading-normal)', margin: '4px 0 0' }}>
              Your email address is not affiliated with a recognized college domain. You have access to all public college fests and events.
            </p>
          </div>
        )}
      </section>

      {/* Organizer Privileges / Upgrade */}
      {user.role === 'attendee' && (
        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Organize Events</h2>
            <Pill variant="quiet">Role: Attendee</Pill>
          </div>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink-2)', lineHeight: 'var(--leading-normal)', margin: '0 0 var(--space-4)' }}>
            Publish hackathons, coordinate volunteer teams, manage live incident command, and deploy offline packs for your campus.
          </p>
          {isVerified ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleUpgradeToOrganizer}
              loading={upgrading}
            >
              Upgrade to Organizer Account
            </Button>
          ) : (
            <div className={styles.infoBanner}>
              Verify your email address above to unlock organizer privileges.
            </div>
          )}
        </section>
      )}

      {['organizer', 'admin'].includes(user.role) && (
        <section className={styles.card} style={{ borderColor: 'var(--color-border-strong)' }}>
          <div className={styles.cardHeader}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Shield size={18} style={{ color: 'var(--color-accent)' }} />
              <h2 className={styles.cardTitle}>Organizer Privileges Active</h2>
            </div>
            <Pill variant="in">Staff</Pill>
          </div>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)', margin: '0 0 var(--space-4)' }}>
            You have active operations access to manage events, registrations, and campus incidents.
          </p>
          <a href="/organizer/dashboard" style={{ textDecoration: 'none' }}>
            <Button variant="primary" size="sm">
              Open Ops Dashboard
              <ArrowUpRight size={14} style={{ marginLeft: '4px' }} />
            </Button>
          </a>
        </section>
      )}

      {/* Logout */}
      <div style={{ textAlign: 'center', marginTop: 'var(--space-8)' }}>
        <Button
          type="button"
          variant="secondary"
          onClick={handleLogout}
        >
          <LogOut size={16} style={{ marginRight: '6px' }} />
          Sign Out
        </Button>
      </div>
    </div>
  );
}
