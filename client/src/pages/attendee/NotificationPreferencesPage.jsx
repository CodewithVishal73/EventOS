import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, Bell, ArrowLeft } from 'lucide-react';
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
import Button from '../../ui/Button';
import Pill from '../../ui/Pill';
import styles from '../ProfilePage.module.css';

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
      <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
        <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-muted)' }}>Loading preferences...</span>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div style={{ marginBottom: 'var(--space-4)' }}>
        <Link to="/notifications" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)', textDecoration: 'none' }}>
          <ArrowLeft size={14} /> Back to Notifications Inbox
        </Link>
        <h1 className={styles.title} style={{ marginTop: 'var(--space-2)' }}>
          Notification Preferences
        </h1>
        <p className={styles.subtitle}>
          Choose what alerts you receive and silence non-urgent notifications during quiet hours.
        </p>
      </div>

      {/* Safety Guarantee Callout */}
      <div
        style={{
          background: 'var(--color-danger-soft)',
          border: '1px solid var(--color-danger)',
          borderRadius: 'var(--radius-sm)',
          padding: 'var(--space-3) var(--space-4)',
          marginBottom: 'var(--space-6)',
          display: 'flex',
          gap: 'var(--space-3)',
          alignItems: 'flex-start',
        }}
      >
        <ShieldAlert size={20} style={{ color: 'var(--color-danger)', flexShrink: 0, marginTop: '2px' }} />
        <div>
          <strong style={{ display: 'block', fontSize: 'var(--text-sm)', color: 'var(--color-danger-soft-ink)' }}>
            Emergency & Safety Alerts Are Always Delivered
          </strong>
          <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--color-danger-soft-ink)', marginTop: '2px', lineHeight: 'var(--leading-normal)' }}>
            Urgent safety broadcasts and campus evacuation notices bypass all category mutes and quiet hours for participant safety.
          </span>
        </div>
      </div>

      <form onSubmit={handleSavePreferences} className={styles.form}>
        {/* Browser Web Push */}
        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h2 className={styles.cardTitle}>Browser Web Push</h2>
              <span className={styles.subtitle}>Receive alerts even when the browser tab is closed.</span>
            </div>
            <Button
              type="button"
              variant={pushStatus ? 'secondary' : 'primary'}
              size="sm"
              onClick={handlePushToggle}
              loading={pushActionLoading}
              disabled={!isPushSupported()}
            >
              {pushStatus ? 'Disable Push' : 'Enable Push'}
            </Button>
          </div>

          {!isPushSupported() && (
            <div className={styles.infoBanner} style={{ color: 'var(--color-danger)' }}>
              Web Push notifications are not supported in this browser environment.
            </div>
          )}

          {showIosTip && (
            <div className={styles.infoBanner}>
              <strong>iOS Notice:</strong> On iPhone/iPad, add EventOS to your Home Screen to receive Web Push alerts.
            </div>
          )}
        </section>

        {/* Categories Section */}
        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h2 className={styles.cardTitle}>Notification Categories</h2>
              <span className={styles.subtitle}>Toggle categories you do not wish to be alerted about.</span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            {[
              { key: 'announcements', label: 'General Announcements', desc: 'Event news, updates, and organizer notices.' },
              { key: 'schedule_changes', label: 'Schedule Delays & Timing', desc: 'Session time shifts, postpone alerts, or extensions.' },
              { key: 'venue_changes', label: 'Room & Venue Relocations', desc: 'Location changes for registered sessions.' },
              { key: 'reminders', label: 'Session Reminders', desc: 'Departure prompts for your personal agenda items.' },
              { key: 'incidents', label: 'Incident Updates', desc: 'Status progress for campus safety reports you submitted.' },
            ].map((cat) => (
              <label
                key={cat.key}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 'var(--space-3)',
                  cursor: 'pointer',
                  padding: 'var(--space-2) 0',
                  borderBottom: '1px solid var(--color-border)',
                }}
              >
                <input
                  type="checkbox"
                  checked={Boolean(categories[cat.key])}
                  onChange={() => handleToggleCategory(cat.key)}
                  style={{ marginTop: '3px' }}
                />
                <div>
                  <strong style={{ display: 'block', fontSize: 'var(--text-sm)', color: 'var(--color-ink)' }}>
                    {cat.label}
                  </strong>
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)' }}>
                    {cat.desc}
                  </span>
                </div>
              </label>
            ))}
          </div>
        </section>

        {/* Quiet Hours Section */}
        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h2 className={styles.cardTitle}>Quiet Hours</h2>
              <span className={styles.subtitle}>Mute non-urgent notifications during specific hours.</span>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: 'var(--text-xs)' }}>
              <input
                type="checkbox"
                checked={quietHoursEnabled}
                onChange={(e) => setQuietHoursEnabled(e.target.checked)}
              />
              <span>Enabled</span>
            </label>
          </div>

          {quietHoursEnabled && (
            <div style={{ display: 'flex', gap: 'var(--space-4)', flexWrap: 'wrap', marginTop: 'var(--space-2)' }}>
              <div className={styles.inputGroup} style={{ flex: 1, minWidth: '120px' }}>
                <label className={styles.label}>From</label>
                <input
                  type="time"
                  value={quietHours.from}
                  onChange={(e) => setQuietHours({ ...quietHours, from: e.target.value })}
                  className={styles.input}
                />
              </div>
              <div className={styles.inputGroup} style={{ flex: 1, minWidth: '120px' }}>
                <label className={styles.label}>To</label>
                <input
                  type="time"
                  value={quietHours.to}
                  onChange={(e) => setQuietHours({ ...quietHours, to: e.target.value })}
                  className={styles.input}
                />
              </div>
            </div>
          )}
        </section>

        <div>
          <Button
            type="submit"
            variant="primary"
            loading={saving}
          >
            Save Preferences
          </Button>
        </div>
      </form>
    </div>
  );
}
