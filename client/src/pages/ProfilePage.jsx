import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../lib/api';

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
        toast.success('Organizer Access Granted!', 'Your account has been upgraded to organizer.');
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
        // No SMTP configured — show link directly in UI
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
        toast.success('Email Verified!', 'Your email has been verified successfully.');
        // Reload user from server to get updated emailVerifiedAt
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
    <div style={{ maxWidth: '650px', margin: '2rem auto', padding: '0 1rem 4rem' }}>
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--color-text-primary, #0f172a)' }}>
          My Account & Profile
        </h1>
        <p style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary, #64748b)' }}>
          Manage your personal information, verified college affiliation, and security.
        </p>
      </div>

      {/* Profile Card */}
      <div
        style={{
          background: 'var(--color-surface, #ffffff)',
          borderRadius: 'var(--radius-md, 12px)',
          border: '1px solid var(--color-border, #e2e8f0)',
          padding: '1.75rem',
          boxShadow: 'var(--shadow-sm, 0 1px 2px rgba(0,0,0,0.05))',
          marginBottom: '1.5rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>Personal Details</h2>
          {!editing ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setEditing(true)}
              style={{ fontSize: '0.8rem', padding: '4px 10px' }}
            >
              ✏️ Edit
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setEditing(false)}
              style={{ fontSize: '0.8rem', padding: '4px 10px' }}
            >
              Cancel
            </button>
          )}
        </div>

        {!editing ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.9rem' }}>
            <div>
              <span style={{ color: '#64748b', fontSize: '0.8rem', display: 'block' }}>FULL NAME</span>
              <strong style={{ color: '#0f172a' }}>{user.name}</strong>
            </div>
            <div>
              <span style={{ color: '#64748b', fontSize: '0.8rem', display: 'block' }}>EMAIL ADDRESS</span>
              <span style={{ color: '#0f172a' }}>{user.email}</span>
            </div>
            <div>
              <span style={{ color: '#64748b', fontSize: '0.8rem', display: 'block' }}>PHONE NUMBER</span>
              <span style={{ color: '#0f172a' }}>{user.phone || 'Not provided'}</span>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '4px' }}>
                Full Name
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.9rem',
                }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '4px' }}>
                Phone Number
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98765 43210"
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.9rem',
                }}
              />
            </div>
            <div>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Email Verification Card */}
      <div
        style={{
          background: 'var(--color-surface, #ffffff)',
          borderRadius: 'var(--radius-md, 12px)',
          border: '1px solid var(--color-border, #e2e8f0)',
          padding: '1.75rem',
          boxShadow: 'var(--shadow-sm, 0 1px 2px rgba(0,0,0,0.05))',
          marginBottom: '1.5rem',
        }}
      >
        <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.75rem' }}>
          Email Verification Status
        </h2>

        {isVerified ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#15803d' }}>
            <span style={{ fontSize: '1.25rem' }}>✅</span>
            <div>
              <strong>Email Verified</strong>
              <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                Verified on {new Date(user.emailVerifiedAt).toLocaleDateString()}
              </div>
            </div>
          </div>
        ) : (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#b45309', marginBottom: '0.5rem' }}>
              <span style={{ fontSize: '1.25rem' }}>⚠️</span>
              <strong>Email Unverified</strong>
            </div>
            <p style={{ fontSize: '0.85rem', color: '#475569', lineHeight: 1.4, marginBottom: '1rem' }}>
              Verification is required before you can register for events or access college-restricted activities.
            </p>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleResend}
                disabled={resending}
              >
                {resending ? 'Sending...' : 'Resend Verification Link'}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleVerifyDirect}
                disabled={verifyingDirect}
                style={{ background: '#059669', borderColor: '#059669', fontSize: '0.8rem' }}
              >
                {verifyingDirect ? 'Verifying...' : '⚡ Verify Directly (Dev)'}
              </button>
            </div>

            {verifyLink && (
              <div style={{
                marginTop: '1rem',
                padding: '0.85rem 1rem',
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: '8px',
              }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#15803d', marginBottom: '0.4rem' }}>
                  🔗 Verification Link (SMTP not configured — use this link):
                </div>
                <a
                  href={verifyLink}
                  style={{
                    fontSize: '0.78rem',
                    color: '#1d4ed8',
                    wordBreak: 'break-all',
                    display: 'block',
                    marginBottom: '0.5rem',
                  }}
                >
                  {verifyLink}
                </a>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '0.75rem', padding: '3px 10px' }}
                  onClick={() => {
                    navigator.clipboard.writeText(verifyLink);
                    toast.success('Copied!', 'Verification link copied to clipboard.');
                  }}
                >
                  📋 Copy Link
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* College Affiliation Card */}
      <div
        style={{
          background: 'var(--color-surface, #ffffff)',
          borderRadius: 'var(--radius-md, 12px)',
          border: '1px solid var(--color-border, #e2e8f0)',
          padding: '1.75rem',
          boxShadow: 'var(--shadow-sm, 0 1px 2px rgba(0,0,0,0.05))',
          marginBottom: '2rem',
        }}
      >
        <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.75rem' }}>
          College Affiliation
        </h2>

        {user.college ? (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <span style={{ fontSize: '1.25rem' }}>🏛️</span>
              <strong style={{ fontSize: '1rem', color: '#0f172a' }}>
                {user.college.name}
              </strong>
            </div>
            <p style={{ fontSize: '0.85rem', color: '#64748b', lineHeight: 1.4 }}>
              Your account is affiliated with {user.college.name} via verified institutional email domain. You have full access to view, join, and register for events exclusive to this campus.
            </p>
          </div>
        ) : (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <span style={{ fontSize: '1.25rem' }}>🌐</span>
              <strong style={{ fontSize: '1rem', color: '#0f172a' }}>
                Independent / Public Access
              </strong>
            </div>
            <p style={{ fontSize: '0.85rem', color: '#64748b', lineHeight: 1.4 }}>
              Your email address is not affiliated with a recognized college domain. You have access to all public college fests and events.
            </p>
          </div>
        )}
      </div>

      {/* Become an Organizer Card */}
      {user.role === 'attendee' && (
        <div
          style={{
            background: 'linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%)',
            borderRadius: 'var(--radius-md, 12px)',
            border: '1px solid #c7d2fe',
            padding: '1.75rem',
            boxShadow: 'var(--shadow-sm, 0 1px 2px rgba(0,0,0,0.05))',
            marginBottom: '2rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
            <span style={{ fontSize: '1.75rem', lineHeight: 1 }}>🎯</span>
            <div style={{ flex: 1 }}>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#312e81', marginBottom: '0.35rem' }}>
                Organize Campus Events & Lead Operations
              </h2>
              <p style={{ fontSize: '0.85rem', color: '#4338ca', lineHeight: 1.4, marginBottom: '1rem' }}>
                Want to publish hackathons, coordinate volunteer teams, manage live incident command, and deploy offline packs for your college?
              </p>
              {isVerified ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ background: '#4f46e5', borderColor: '#4f46e5' }}
                  onClick={handleUpgradeToOrganizer}
                  disabled={upgrading}
                >
                  {upgrading ? 'Upgrading Account...' : '🚀 Upgrade to Organizer Account'}
                </button>
              ) : (
                <div style={{ fontSize: '0.8rem', color: '#b45309', fontWeight: 600 }}>
                  ⚠️ Verify your email address above to unlock organizer privileges.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Already Organizer Banner */}
      {['organizer', 'admin'].includes(user.role) && (
        <div
          style={{
            background: '#ecfdf5',
            borderRadius: 'var(--radius-md, 12px)',
            border: '1px solid #a7f3d0',
            padding: '1.25rem',
            marginBottom: '2rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div>
            <div style={{ fontWeight: 700, color: '#065f46', fontSize: '0.95rem' }}>
              🛡️ Organizer & Ops Privileges Active
            </div>
            <div style={{ fontSize: '0.8rem', color: '#047857' }}>
              You have access to the EventOS Operations Command center.
            </div>
          </div>
          <a
            href="/organizer/dashboard"
            className="btn btn-primary btn-sm"
            style={{ background: '#059669', borderColor: '#059669' }}
          >
            Open Ops Dashboard ↗
          </a>
        </div>
      )}

      {/* Logout */}
      <div style={{ textAlign: 'center' }}>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleLogout}
          style={{ minWidth: '150px' }}
        >
          Sign Out
        </button>
      </div>
    </div>
  );
}
