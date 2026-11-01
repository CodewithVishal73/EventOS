import React, { useState, useEffect, useCallback } from 'react';
import api from '../../../lib/api';
import { useToast } from '../../../context/ToastContext';
import FormField from '../../components/FormField';
import EmptyState from '../../components/EmptyState';
import SkeletonLoader from '../../components/SkeletonLoader';

export default function TabNotifications({ event, permissions = [], userRole = '', onRefreshEvent }) {
  const toast = useToast();
  const canSend = permissions.includes('notify:send') || userRole === 'admin';
  const canEmergency = permissions.includes('notify:emergency') || userRole === 'admin';

  const [activeSubTab, setActiveSubTab] = useState('compose'); // 'compose' | 'history' | 'scheduled'
  const [notifications, setNotifications] = useState([]);
  const [subEvents, setSubEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Audience live preview
  const [previewCount, setPreviewCount] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  // Compose form state
  const [form, setForm] = useState({
    title: '',
    body: '',
    kind: 'announcement',
    priority: 'normal',
    audienceType: 'all-registered',
    subEventId: '',
    linkType: '',
    linkId: '',
    isScheduled: false,
    scheduledAt: '',
  });

  // Emergency Modal state
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [emergencyStep, setEmergencyStep] = useState(1); // 1 = input, 2 = confirm
  const [emergencyForm, setEmergencyForm] = useState({ title: 'CAMPUS EMERGENCY BROADCAST', body: '' });
  const [emergencyConfirmToken, setEmergencyConfirmToken] = useState('');
  const [emergencyRecipientCount, setEmergencyRecipientCount] = useState(0);
  const [emergencySubmitting, setEmergencySubmitting] = useState(false);

  const TEMPLATES = [
    { label: '-- Select a pre-made template --', title: '', body: '', kind: 'announcement' },
    {
      label: 'Weather / Rain Advisory',
      title: 'Inclement Weather Advisory',
      body: 'Due to current weather conditions, outdoor events are relocating to covered campus concourses.',
      kind: 'announcement',
    },
    {
      label: 'Session Delay (15 Mins)',
      title: 'Session Schedule Shift',
      body: 'The upcoming session has been delayed by 15 minutes. Please check your agenda for updated start times.',
      kind: 'schedule-change',
    },
    {
      label: 'Room / Venue Relocation',
      title: 'Venue Change Alert',
      body: 'This session has relocated. Please open the campus map for updated directions to the new venue.',
      kind: 'venue-change',
    },
    {
      label: 'Registration Closing Soon',
      title: 'Registration Closing Soon',
      body: 'Event check-in and pass registration will close in 30 minutes at the main registration gate.',
      kind: 'reminder',
    },
  ];

  const fetchSubEvents = async () => {
    try {
      const res = await api.get(`/events/${event._id}/sub-events`);
      if (res.data?.success) {
        setSubEvents(res.data.data || []);
      }
    } catch {
      // Non-fatal
    }
  };

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/organizer/events/${event._id}/notifications`);
      if (res.data?.success) {
        setNotifications(res.data.data || []);
      }
    } catch {
      toast.error('Failed to load event notification history');
    } finally {
      setLoading(false);
    }
  }, [event._id, toast]);

  useEffect(() => {
    fetchNotifications();
    fetchSubEvents();
  }, [fetchNotifications]);

  // Live audience preview calculation
  useEffect(() => {
    let active = true;
    const fetchAudiencePreview = async () => {
      setLoadingPreview(true);
      try {
        const res = await api.post(`/organizer/events/${event._id}/notifications/preview-audience`, {
          audience: {
            type: form.audienceType,
            subEventId: form.audienceType === 'agenda-subscribers' ? form.subEventId : undefined,
          },
        });
        if (active && res.data?.success) {
          setPreviewCount(res.data.data.recipientCount);
        }
      } catch {
        if (active) setPreviewCount(null);
      } finally {
        if (active) setLoadingPreview(false);
      }
    };

    const timer = setTimeout(fetchAudiencePreview, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [event._id, form.audienceType, form.subEventId]);

  const handleApplyTemplate = (e) => {
    const sel = TEMPLATES.find((t) => t.label === e.target.value);
    if (sel && sel.title) {
      setForm((prev) => ({
        ...prev,
        title: sel.title,
        body: sel.body,
        kind: sel.kind,
      }));
    }
  };

  const handleSendNotification = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.body.trim()) {
      toast.error('Title and body are required.');
      return;
    }

    if (form.isScheduled && !form.scheduledAt) {
      toast.error('Please specify a scheduled time.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: form.title.trim(),
        body: form.body.trim(),
        kind: form.kind,
        priority: form.priority,
        audience: {
          type: form.audienceType,
          subEventId: form.audienceType === 'agenda-subscribers' ? form.subEventId : undefined,
        },
        link: form.linkType ? { type: form.linkType, id: form.linkId || undefined } : undefined,
        scheduledAt: form.isScheduled && form.scheduledAt ? new Date(form.scheduledAt).toISOString() : undefined,
      };

      const res = await api.post(`/organizer/events/${event._id}/notifications`, payload);
      if (res.data?.success) {
        toast.success(
          form.isScheduled ? 'Notification scheduled successfully!' : 'Notification dispatched to participants!'
        );
        // Reset form
        setForm({
          title: '',
          body: '',
          kind: 'announcement',
          priority: 'normal',
          audienceType: 'all-registered',
          subEventId: '',
          linkType: '',
          linkId: '',
          isScheduled: false,
          scheduledAt: '',
        });
        fetchNotifications();
        setActiveSubTab(form.isScheduled ? 'scheduled' : 'history');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send notification');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelScheduled = async (id) => {
    if (!window.confirm('Are you sure you want to cancel this scheduled notification?')) return;
    try {
      await api.patch(`/organizer/events/${event._id}/notifications/${id}/cancel`);
      toast.success('Scheduled notification cancelled');
      fetchNotifications();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to cancel notification');
    }
  };

  // Step 1 of Emergency Broadcast
  const handleEmergencyStep1 = async (e) => {
    e.preventDefault();
    if (!emergencyForm.body.trim()) {
      toast.error('Emergency message content is required.');
      return;
    }

    setEmergencySubmitting(true);
    try {
      const res = await api.post(`/organizer/events/${event._id}/notifications/emergency`, {
        title: emergencyForm.title.trim(),
        body: emergencyForm.body.trim(),
        confirm: false,
      });

      if (res.data?.success && res.data.confirmToken) {
        setEmergencyConfirmToken(res.data.confirmToken);
        setEmergencyRecipientCount(res.data.recipientCount || 0);
        setEmergencyStep(2);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to initialize emergency broadcast');
    } finally {
      setEmergencySubmitting(false);
    }
  };

  // Step 2 of Emergency Broadcast
  const handleEmergencyStep2 = async () => {
    setEmergencySubmitting(true);
    try {
      const res = await api.post(`/organizer/events/${event._id}/notifications/emergency`, {
        title: emergencyForm.title.trim(),
        body: emergencyForm.body.trim(),
        confirm: true,
        confirmToken: emergencyConfirmToken,
      });

      if (res.data?.success) {
        toast.success('🚨 Emergency broadcast dispatched to all campus participants!');
        setShowEmergencyModal(false);
        setEmergencyStep(1);
        setEmergencyForm({ title: 'CAMPUS EMERGENCY BROADCAST', body: '' });
        fetchNotifications();
        setActiveSubTab('history');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to execute emergency broadcast');
    } finally {
      setEmergencySubmitting(false);
    }
  };

  const scheduledItems = notifications.filter((n) => n.status === 'scheduled');
  const sentItems = notifications.filter((n) => n.status === 'sent' || n.status === 'sending');

  return (
    <div>
      {/* Top Header Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
            🔔 Event Notifications Pipeline
          </h2>
          <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
            Compose targeted participant updates, schedule announcements, and broadcast emergency safety alerts.
          </p>
        </div>

        {canEmergency && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setEmergencyStep(1);
              setShowEmergencyModal(true);
            }}
            style={{
              background: '#dc2626',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: '0.82rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              border: 'none',
              boxShadow: '0 2px 8px rgba(220, 38, 38, 0.25)',
            }}
          >
            <span>🚨</span>
            <span>Emergency Broadcast</span>
          </button>
        )}
      </div>

      {/* Sub-tabs */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          marginBottom: '1.25rem',
          borderBottom: '1px solid #e2e8f0',
          paddingBottom: '0.5rem',
        }}
      >
        <button
          type="button"
          onClick={() => setActiveSubTab('compose')}
          style={{
            padding: '8px 16px',
            borderRadius: '8px',
            border: 'none',
            fontSize: '0.85rem',
            fontWeight: activeSubTab === 'compose' ? 700 : 500,
            background: activeSubTab === 'compose' ? '#2563eb' : '#f1f5f9',
            color: activeSubTab === 'compose' ? '#ffffff' : '#475569',
            cursor: 'pointer',
          }}
        >
          ✍️ Compose & Target
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('history')}
          style={{
            padding: '8px 16px',
            borderRadius: '8px',
            border: 'none',
            fontSize: '0.85rem',
            fontWeight: activeSubTab === 'history' ? 700 : 500,
            background: activeSubTab === 'history' ? '#2563eb' : '#f1f5f9',
            color: activeSubTab === 'history' ? '#ffffff' : '#475569',
            cursor: 'pointer',
          }}
        >
          📜 Sent History ({sentItems.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('scheduled')}
          style={{
            padding: '8px 16px',
            borderRadius: '8px',
            border: 'none',
            fontSize: '0.85rem',
            fontWeight: activeSubTab === 'scheduled' ? 700 : 500,
            background: activeSubTab === 'scheduled' ? '#2563eb' : '#f1f5f9',
            color: activeSubTab === 'scheduled' ? '#ffffff' : '#475569',
            cursor: 'pointer',
          }}
        >
          ⏰ Scheduled Queue ({scheduledItems.length})
        </button>
      </div>

      {/* Tab: Compose & Schedule */}
      {activeSubTab === 'compose' && (
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '1.5rem',
            maxWidth: '780px',
          }}
        >
          {!canSend ? (
            <div style={{ color: '#b91c1c', fontSize: '0.9rem' }}>
              🔒 You have viewer access. The <code>notify:send</code> permission is required to broadcast notifications.
            </div>
          ) : (
            <form onSubmit={handleSendNotification} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Quick Template Picker */}
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Pre-made Quick Templates
                </label>
                <select className="form-control" onChange={handleApplyTemplate}>
                  {TEMPLATES.map((t, idx) => (
                    <option key={idx} value={t.label}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Title & Kind */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '1rem' }}>
                <FormField
                  label="Notification Title"
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. Keynote Starting in 15 Minutes"
                  maxLength={100}
                  required
                />

                <FormField
                  label="Notification Kind"
                  type="select"
                  value={form.kind}
                  onChange={(e) => setForm((prev) => ({ ...prev, kind: e.target.value }))}
                >
                  <option value="announcement">📢 Announcement</option>
                  <option value="schedule-change">🕒 Schedule Change</option>
                  <option value="venue-change">📍 Venue Move</option>
                  <option value="reminder">⏰ Reminder</option>
                  <option value="system">⚙️ Operational Notice</option>
                </FormField>
              </div>

              {/* Message Body */}
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Notification Body (Plain text only)
                </label>
                <textarea
                  className="form-control"
                  rows={4}
                  value={form.body}
                  onChange={(e) => setForm((prev) => ({ ...prev, body: e.target.value }))}
                  placeholder="Enter clear, concise message for attendees..."
                  maxLength={500}
                  required
                />
                <div style={{ fontSize: '0.72rem', color: '#94a3b8', textAlign: 'right', marginTop: '2px' }}>
                  {form.body.length}/500 characters
                </div>
              </div>

              {/* Audience Builder */}
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '1.25rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <h4 style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0f172a' }}>
                    🎯 Target Audience
                  </h4>
                  <span
                    style={{
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      background: '#e0f2fe',
                      color: '#0369a1',
                      padding: '2px 8px',
                      borderRadius: '4px',
                    }}
                  >
                    {loadingPreview
                      ? 'Counting...'
                      : `~${previewCount ?? 0} Recipient${previewCount === 1 ? '' : 's'}`}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <FormField
                    label="Audience Group"
                    type="select"
                    value={form.audienceType}
                    onChange={(e) => setForm((prev) => ({ ...prev, audienceType: e.target.value }))}
                  >
                    <option value="all-registered">🎟️ All Registered Attendees</option>
                    <option value="college">🏛️ College Affiliated Participants</option>
                    <option value="agenda-subscribers">⭐ Personal Agenda Subscribers</option>
                    <option value="volunteers">🤝 Assigned Event Volunteers</option>
                    <option value="staff">👥 All Event Staff Members</option>
                  </FormField>

                  {form.audienceType === 'agenda-subscribers' && (
                    <FormField
                      label="Specific Agenda Session"
                      type="select"
                      value={form.subEventId}
                      onChange={(e) => setForm((prev) => ({ ...prev, subEventId: e.target.value }))}
                    >
                      <option value="">-- Choose Session --</option>
                      {subEvents.map((sub) => (
                        <option key={sub._id} value={sub._id}>
                          {sub.title}
                        </option>
                      ))}
                    </FormField>
                  )}
                </div>
              </div>

              {/* Deep Link & Scheduling Row */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <FormField
                  label="In-App Link Action (Optional)"
                  type="select"
                  value={form.linkType}
                  onChange={(e) => setForm((prev) => ({ ...prev, linkType: e.target.value }))}
                >
                  <option value="">No Link Action</option>
                  <option value="schedule">📅 Event Schedule</option>
                  <option value="place">🗺️ Campus Map</option>
                  <option value="ticket">🎟️ Attendee Passes</option>
                </FormField>

                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginBottom: '8px' }}>
                    <input
                      type="checkbox"
                      checked={form.isScheduled}
                      onChange={(e) => setForm((prev) => ({ ...prev, isScheduled: e.target.checked }))}
                      style={{ width: '16px', height: '16px', accentColor: '#2563eb' }}
                    />
                    <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#0f172a' }}>
                      Schedule for Future Time
                    </span>
                  </label>

                  {form.isScheduled && (
                    <input
                      type="datetime-local"
                      className="form-control"
                      value={form.scheduledAt}
                      onChange={(e) => setForm((prev) => ({ ...prev, scheduledAt: e.target.value }))}
                      required={form.isScheduled}
                    />
                  )}
                </div>
              </div>

              {/* Submit Button */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting}
                  style={{ minWidth: '160px' }}
                >
                  {submitting
                    ? 'Processing...'
                    : form.isScheduled
                    ? '⏰ Schedule Notification'
                    : '🚀 Send Notification'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Tab: Sent History */}
      {activeSubTab === 'history' && (
        <div>
          {loading ? (
            <SkeletonLoader count={4} type="row" />
          ) : sentItems.length === 0 ? (
            <EmptyState
              icon="📢"
              title="No Notifications Sent Yet"
              description="Notifications broadcast to attendees and staff will be archived here with delivery and read metrics."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {sentItems.map((item) => (
                <div
                  key={item._id}
                  style={{
                    background: item.priority === 'urgent' ? '#fff1f2' : '#ffffff',
                    border: item.priority === 'urgent' ? '1px solid #fecdd3' : '1px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '1.25rem',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <strong>{item.title}</strong>
                      {item.priority === 'urgent' && (
                        <span style={{ fontSize: '0.7rem', fontWeight: 800, background: '#e11d48', color: '#ffffff', padding: '1px 6px', borderRadius: '4px' }}>
                          URGENT
                        </span>
                      )}
                      <span style={{ fontSize: '0.72rem', background: '#f1f5f9', color: '#475569', padding: '1px 6px', borderRadius: '4px', textTransform: 'capitalize' }}>
                        {item.kind}
                      </span>
                    </div>

                    <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                      {new Date(item.sentAt || item.createdAt).toLocaleString()}
                    </span>
                  </div>

                  <p style={{ fontSize: '0.86rem', color: '#475569', marginBottom: '10px' }}>
                    {item.body}
                  </p>

                  {/* Delivery & Read Metrics */}
                  <div
                    style={{
                      display: 'flex',
                      gap: '16px',
                      alignItems: 'center',
                      background: '#f8fafc',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      fontSize: '0.78rem',
                      color: '#475569',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span>🎯 Audience: <strong>{item.audience?.type}</strong></span>
                    <span>👥 Total Recipients: <strong>{item.stats?.totalRecipients ?? 0}</strong></span>
                    <span>📥 In-App Delivered: <strong>{item.stats?.inAppDelivered ?? 0}</strong></span>
                    <span>📱 Web Push Sent: <strong>{item.stats?.pushSent ?? 0}</strong></span>
                    <span>
                      📊 Read Rate:{' '}
                      <strong style={{ color: '#2563eb' }}>
                        {item.stats?.totalRecipients
                          ? `${Math.round(((item.stats?.readCount ?? 0) / item.stats.totalRecipients) * 100)}%`
                          : '0%'}
                      </strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: Scheduled Queue */}
      {activeSubTab === 'scheduled' && (
        <div>
          {loading ? (
            <SkeletonLoader count={3} type="row" />
          ) : scheduledItems.length === 0 ? (
            <EmptyState
              icon="⏰"
              title="No Scheduled Notifications"
              description="Notifications scheduled for future delivery will appear here. You can cancel them any time before dispatch."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {scheduledItems.map((item) => (
                <div
                  key={item._id}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '1.25rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '12px',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '4px' }}>
                      <span style={{ fontSize: '0.8rem', background: '#fef3c7', color: '#92400e', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                        Scheduled for: {new Date(item.scheduledAt).toLocaleString()}
                      </span>
                      <strong style={{ fontSize: '0.92rem' }}>{item.title}</strong>
                    </div>
                    <p style={{ fontSize: '0.84rem', color: '#64748b', margin: 0 }}>
                      {item.body}
                    </p>
                  </div>

                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleCancelScheduled(item._id)}
                    style={{ color: '#b91c1c' }}
                  >
                    Cancel Send
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Emergency Broadcast 2-Step Confirmation Modal */}
      {showEmergencyModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1200,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(15, 23, 42, 0.75)',
            backdropFilter: 'blur(4px)',
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              maxWidth: '520px',
              width: '100%',
              padding: '2rem',
              border: '2px solid #ef4444',
              boxShadow: '0 25px 50px -12px rgba(220, 38, 38, 0.25)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1rem' }}>
              <span style={{ fontSize: '2rem' }}>🚨</span>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#dc2626' }}>
                  {emergencyStep === 1 ? 'Emergency Campus Broadcast' : 'Confirm Critical Broadcast'}
                </h3>
                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  Max 3 per hour • Bypasses all mutes & quiet hours
                </span>
              </div>
            </div>

            {emergencyStep === 1 ? (
              <form onSubmit={handleEmergencyStep1} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', padding: '10px 14px', borderRadius: '8px', fontSize: '0.82rem', color: '#991b1b' }}>
                  ⚠️ This message will be sent with <strong>URGENT</strong> priority to <strong>ALL registered attendees, staff, and volunteers</strong>. It will display a full-screen alert requiring acknowledgment.
                </div>

                <FormField
                  label="Broadcast Title"
                  value={emergencyForm.title}
                  onChange={(e) => setEmergencyForm((prev) => ({ ...prev, title: e.target.value }))}
                  required
                />

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    Emergency Instructions
                  </label>
                  <textarea
                    className="form-control"
                    rows={4}
                    value={emergencyForm.body}
                    onChange={(e) => setEmergencyForm((prev) => ({ ...prev, body: e.target.value }))}
                    placeholder="Clear actionable instructions (e.g., Please remain in Main Auditorium due to lightning storm...)"
                    required
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setShowEmergencyModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-sm"
                    disabled={emergencySubmitting}
                    style={{ background: '#dc2626', color: '#ffffff', fontWeight: 700 }}
                  >
                    {emergencySubmitting ? 'Verifying...' : 'Next: Review Broadcast →'}
                  </button>
                </div>
              </form>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: '4px' }}>
                    Recipients to notify: <strong>{emergencyRecipientCount} users</strong>
                  </div>
                  <div style={{ fontWeight: 800, color: '#dc2626', fontSize: '0.95rem', marginBottom: '4px' }}>
                    {emergencyForm.title}
                  </div>
                  <div style={{ fontSize: '0.85rem', color: '#1e293b' }}>
                    {emergencyForm.body}
                  </div>
                </div>

                <div style={{ fontSize: '0.82rem', color: '#b91c1c', fontWeight: 600 }}>
                  Are you absolutely certain you want to broadcast this critical emergency notice right now?
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setEmergencyStep(1)}
                  >
                    ← Back
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={emergencySubmitting}
                    onClick={handleEmergencyStep2}
                    style={{ background: '#dc2626', color: '#ffffff', fontWeight: 800, padding: '8px 16px' }}
                  >
                    {emergencySubmitting ? 'Dispatching...' : 'CONFIRM & DISPATCH NOW'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

