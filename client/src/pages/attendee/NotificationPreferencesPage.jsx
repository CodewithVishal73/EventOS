import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import {
  isPushSupported,
  isIOS,
  isStandalone,
  getExistingPushSubscription,
  subscribeUserToPush,
  unsubscribeUserFromPush,
} from '../../lib/push';

export default function NotificationPreferencesPage() {
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pushStatus, setPushStatus] = useState(false);
  const [pushActionLoading, setPushActionLoading] = useState(false);

  const [categories, setCategories] = useState({
    announcements: true,
    schedule_changes: true,
    venue_changes: true,
    reminders: true,
    incidents: true,
  });

  const [quietHoursEnabled, setQuietHoursEnabled] = useState(false);
  const [quietHours, setQuietHours] = useState({
    from: '22:00',
    to: '08:00',
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  });

  useEffect(() => {
    const fetchPrefs = async () => {
      setLoading(true);
      try {
        const [prefRes, sub] = await Promise.all([
          api.get('/me/notifications/preferences'),
          getExistingPushSubscription(),
        ]);

        if (prefRes.data?.success && prefRes.data.data) {
          const data = prefRes.data.data;
          if (data.categories) {
            setCategories((prev) => ({ ...prev, ...data.categories }));
          }
          if (data.quietHours) {
            setQuietHoursEnabled(Boolean(data.quietHours.from && data.quietHours.to));
            setQuietHours({
              from: data.quietHours.from || '22:00',
              to: data.quietHours.to || '08:00',
              tz: data.quietHours.tz || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
            });
          }
        }
        setPushStatus(Boolean(sub));
      } catch {
        toast.error('Failed to load notification preferences');
      } finally {
        setLoading(false);
      }
    };

    fetchPrefs();
  }, [toast]);

  const handleToggleCategory = (cat) => {
    setCategories((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const handlePushToggle = async () => {
    setPushActionLoading(true);
    try {
      if (pushStatus) {
        const res = await unsubscribeUserFromPush(api);
        if (res.ok) {
          setPushStatus(false);
          toast.success('Push Notifications Disabled');
        } else {
          toast.error(res.error || 'Failed to disable push');
        }
      } else {
        const res = await subscribeUserToPush(api);
        if (res.ok) {
          setPushStatus(true);
          toast.success('Push Notifications Enabled!');
        } else {
          toast.error(res.error || 'Failed to enable push');
        }
      }
    } catch (err) {
      toast.error(err.message || 'Push configuration error');
    } finally {
      setPushActionLoading(false);
    }
  };

  const handleSavePreferences = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/me/notifications/preferences', {
        categories,
        quietHours: quietHoursEnabled ? quietHours : { from: '', to: '', tz: quietHours.tz },
        pushEnabled: pushStatus,
      });
      toast.success('Preferences saved successfully!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save preferences');
    } finally {
      setSaving(false);
    }
  };

  const showIosTip = isIOS() && !isStandalone();

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '4rem' }}>
        <div className="spinner spinner-lg" />
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '680px', margin: '0 auto', padding: '1.5rem 1rem 4rem' }}>
      <div style={{ marginBottom: '1.5rem' }}>
        <Link to="/notifications" style={{ fontSize: '0.82rem', color: '#64748b', textDecoration: 'none' }}>
          ← Back to Notifications Inbox
        </Link>
        <h1 style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0f172a', marginTop: '0.5rem' }}>
          Notification Preferences
        </h1>
        <p style={{ fontSize: '0.88rem', color: '#64748b', marginTop: '2px' }}>
          Choose what alerts you receive and silence non-urgent notifications during quiet hours.
        </p>
      </div>

      {/* Safety Guarantee Callout */}
      <div
        style={{
          background: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: '12px',
          padding: '1rem 1.25rem',
          marginBottom: '1.75rem',
          display: 'flex',
          gap: '12px',
          alignItems: 'flex-start',
        }}
      >
        <span style={{ fontSize: '1.4rem', lineHeight: 1 }}>🛡️</span>
        <div>
          <div style={{ fontWeight: 800, color: '#991b1b', fontSize: '0.9rem' }}>
            Emergency & Safety Alerts Are Always Delivered
          </div>
          <div style={{ fontSize: '0.82rem', color: '#7f1d1d', marginTop: '2px', lineHeight: 1.4 }}>
            Urgent safety broadcasts and campus evacuation notices bypass all category mutes and quiet hours for participant safety.
          </div>
        </div>
      </div>

      <form onSubmit={handleSavePreferences} style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
        {/* Web Push Toggle Section */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '1.25rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                🔔 Browser Web Push
              </h3>
              <p style={{ fontSize: '0.82rem', color: '#64748b', marginTop: '2px' }}>
                Receive notifications on this device even when the browser tab is closed.
              </p>
            </div>

            <button
              type="button"
              className={pushStatus ? 'btn btn-secondary btn-sm' : 'btn btn-primary btn-sm'}
              onClick={handlePushToggle}
              disabled={pushActionLoading || !isPushSupported()}
            >
              {pushActionLoading ? 'Updating...' : pushStatus ? 'Disable Push' : 'Enable Push'}
            </button>
          </div>

          {!isPushSupported() && (
            <div style={{ marginTop: '0.75rem', fontSize: '0.8rem', color: '#b91c1c' }}>
              ⚠️ Web Push notifications are not supported in this browser.
            </div>
          )}

          {showIosTip && (
            <div style={{ marginTop: '0.75rem', fontSize: '0.8rem', color: '#0369a1', background: '#f0f9ff', padding: '8px 12px', borderRadius: '6px' }}>
              📱 <strong>iOS Notice:</strong> On iPhone/iPad, add EventOS to your Home Screen to receive Web Push alerts.
            </div>
          )}
        </div>

        {/* Categories Section */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '1.25rem',
          }}
        >
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.35rem' }}>
            Notification Categories
          </h3>
          <p style={{ fontSize: '0.82rem', color: '#64748b', marginBottom: '1rem' }}>
            Toggle off categories you do not wish to be notified about.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {[
              { key: 'announcements', label: '📢 General Announcements', desc: 'Event news, updates, and organizer notices.' },
              { key: 'schedule_changes', label: '🕒 Schedule Delays & Timing', desc: 'Session time shifts, postpone alerts, or extensions.' },
              { key: 'venue_changes', label: '📍 Room & Venue Relocations', desc: 'Location changes for bookmarked or registered sessions.' },
              { key: 'reminders', label: '⏰ Session Reminders', desc: 'Leave-by departure prompts for your personal agenda items.' },
              { key: 'incidents', label: '🛡️ Incident Updates', desc: 'Status progress for campus safety reports you submitted.' },
            ].map((cat) => (
              <label
                key={cat.key}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '12px',
                  cursor: 'pointer',
                  padding: '8px 10px',
                  borderRadius: '8px',
                  background: categories[cat.key] ? 'transparent' : '#f8fafc',
                }}
              >
                <input
                  type="checkbox"
                  checked={categories[cat.key]}
                  onChange={() => handleToggleCategory(cat.key)}
                  style={{ marginTop: '3px', width: '16px', height: '16px', accentColor: '#2563eb' }}
                />
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0f172a' }}>
                    {cat.label}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '1px' }}>
                    {cat.desc}
                  </div>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Quiet Hours Section */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '1.25rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                🌙 Quiet Hours
              </h3>
              <p style={{ fontSize: '0.82rem', color: '#64748b', marginTop: '2px' }}>
                Mute non-urgent notifications during nighttime hours.
              </p>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={quietHoursEnabled}
                onChange={(e) => setQuietHoursEnabled(e.target.checked)}
                style={{ width: '16px', height: '16px', accentColor: '#2563eb' }}
              />
              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#0f172a' }}>Enable</span>
            </label>
          </div>

          {quietHoursEnabled && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid #f1f5f9' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Quiet From
                </label>
                <input
                  type="time"
                  className="form-control"
                  value={quietHours.from}
                  onChange={(e) => setQuietHours((prev) => ({ ...prev, from: e.target.value }))}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Until
                </label>
                <input
                  type="time"
                  className="form-control"
                  value={quietHours.to}
                  onChange={(e) => setQuietHours((prev) => ({ ...prev, to: e.target.value }))}
                />
              </div>
            </div>
          )}
        </div>

        {/* Save Button */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving}
            style={{ minWidth: '140px' }}
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>
    </div>
  );
}

