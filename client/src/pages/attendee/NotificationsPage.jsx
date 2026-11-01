import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../../lib/api';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { isPushSupported, subscribeUserToPush } from '../../lib/push';

const KIND_ICONS = {
  announcement: '📢',
  'schedule-change': '🕒',
  'venue-change': '📍',
  cancellation: '❌',
  reminder: '⏰',
  urgent: '🚨',
  'incident-update': '🛡️',
  assignment: '📋',
  registration: '🎟️',
  system: '⚙️',
};

export default function NotificationsPage() {
  const socket = useSocket();
  const toast = useToast();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [enablingPush, setEnablingPush] = useState(false);

  // Check if push is already enabled
  useEffect(() => {
    if (isPushSupported() && typeof Notification !== 'undefined') {
      setPushSubscribed(Notification.permission === 'granted');
    }
  }, []);

  const fetchNotifications = useCallback(
    async (cursor = null, append = false) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('limit', '15');
        if (unreadOnly) params.set('unreadOnly', 'true');
        if (selectedEventId) params.set('eventId', selectedEventId);
        if (cursor) params.set('cursor', cursor);

        const res = await api.get(`/me/notifications?${params.toString()}`);
        if (res.data?.success) {
          const items = res.data.data || [];
          setNotifications((prev) => (append ? [...prev, ...items] : items));
          setNextCursor(res.data.pagination?.nextCursor || null);
          setHasMore(Boolean(res.data.pagination?.hasMore));
        }
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to load notifications');
      } finally {
        setLoading(false);
      }
    },
    [unreadOnly, selectedEventId, toast]
  );

  useEffect(() => {
    fetchNotifications(null, false);
  }, [fetchNotifications]);

  // Real-time notification receiver via Socket.IO room user:{id}
  useEffect(() => {
    if (!socket) return;

    const handleNew = (newItem) => {
      setNotifications((prev) => {
        // Avoid duplicate by dedupeKey or _id
        if (prev.some((n) => n._id === newItem._id)) return prev;
        return [newItem, ...prev];
      });
      if (newItem.priority === 'urgent') {
        toast.warning(`🚨 URGENT: ${newItem.title}`, newItem.body);
      } else {
        toast.info(newItem.title, newItem.body);
      }
    };

    socket.on('notification:new', handleNew);
    return () => {
      socket.off('notification:new', handleNew);
    };
  }, [socket, toast]);

  const handleMarkAsRead = async (id) => {
    try {
      await api.post(`/me/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, readAt: new Date().toISOString() } : n))
      );
    } catch {
      toast.error('Failed to mark notification as read');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.post('/me/notifications/read-all', {
        eventId: selectedEventId || undefined,
      });
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() }))
      );
      toast.success('All marked as read');
    } catch {
      toast.error('Failed to mark all as read');
    }
  };

  const handleEnablePush = async () => {
    setEnablingPush(true);
    try {
      const res = await subscribeUserToPush(api);
      if (res.ok) {
        setPushSubscribed(true);
        toast.success('Push Notifications Enabled!');
      } else {
        toast.error(res.error || 'Failed to enable push');
      }
    } catch (err) {
      toast.error(err.message || 'Push permission error');
    } finally {
      setEnablingPush(false);
    }
  };

  const navigateToLink = (link) => {
    if (!link?.type) return;
    if (link.type === 'schedule') {
      navigate(link.id ? `/events/${link.id}/schedule` : '/events');
    } else if (link.type === 'place') {
      navigate(link.id ? `/events/${link.id}/map` : '/events');
    } else if (link.type === 'incident') {
      navigate(link.id ? `/incidents/${link.id}` : '/my-reports');
    } else if (link.type === 'event') {
      navigate(link.id ? `/events/${link.id}` : '/events');
    } else if (link.type === 'ticket') {
      navigate('/my-tickets');
    }
  };

  // Distinct list of events in notifications for the filter dropdown
  const uniqueEvents = Array.from(
    new Map(
      notifications
        .filter((n) => n.event && typeof n.event === 'object')
        .map((n) => [n.event._id, n.event])
    ).values()
  );

  return (
    <div style={{ maxWidth: '860px', margin: '0 auto', padding: '1.5rem 1rem 4rem' }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0f172a' }}>
            Notifications Inbox
          </h1>
          <p style={{ fontSize: '0.88rem', color: '#64748b', marginTop: '2px' }}>
            Real-time schedule changes, venue moves, reminders, and campus announcements.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {!pushSubscribed && isPushSupported() && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleEnablePush}
              disabled={enablingPush}
              style={{ fontSize: '0.8rem', padding: '6px 12px' }}
            >
              {enablingPush ? 'Enabling...' : '🔔 Enable Web Push'}
            </button>
          )}

          <Link
            to="/notifications/preferences"
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '0.8rem', padding: '6px 12px' }}
          >
            ⚙️ Preferences
          </Link>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleMarkAllRead}
            disabled={loading || notifications.every((n) => n.readAt)}
            style={{ fontSize: '0.8rem', padding: '6px 12px' }}
          >
            ✓ Mark All Read
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div
        style={{
          display: 'flex',
          gap: '10px',
          alignItems: 'center',
          flexWrap: 'wrap',
          marginBottom: '1.25rem',
          padding: '0.75rem 1rem',
          background: '#ffffff',
          borderRadius: '10px',
          border: '1px solid #e2e8f0',
        }}
      >
        <button
          type="button"
          onClick={() => setUnreadOnly(false)}
          style={{
            padding: '5px 12px',
            borderRadius: '6px',
            border: 'none',
            fontSize: '0.82rem',
            fontWeight: !unreadOnly ? 700 : 500,
            background: !unreadOnly ? '#2563eb' : '#f1f5f9',
            color: !unreadOnly ? '#ffffff' : '#475569',
            cursor: 'pointer',
          }}
        >
          All
        </button>

        <button
          type="button"
          onClick={() => setUnreadOnly(true)}
          style={{
            padding: '5px 12px',
            borderRadius: '6px',
            border: 'none',
            fontSize: '0.82rem',
            fontWeight: unreadOnly ? 700 : 500,
            background: unreadOnly ? '#2563eb' : '#f1f5f9',
            color: unreadOnly ? '#ffffff' : '#475569',
            cursor: 'pointer',
          }}
        >
          Unread Only
        </button>

        {uniqueEvents.length > 1 && (
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            style={{
              padding: '5px 10px',
              fontSize: '0.82rem',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              marginLeft: 'auto',
            }}
          >
            <option value="">All Events</option>
            {uniqueEvents.map((ev) => (
              <option key={ev._id} value={ev._id}>
                {ev.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Notification Items List */}
      {loading && notifications.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3rem' }}>
          <div className="spinner spinner-lg" />
        </div>
      ) : notifications.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '3.5rem 1.5rem',
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px dashed #cbd5e1',
          }}
        >
          <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>📭</div>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
            {unreadOnly ? 'No unread notifications' : 'Inbox is completely clean'}
          </h3>
          <p style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '4px' }}>
            When organizers publish announcements, delay schedules, or change rooms, updates will appear here.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {notifications.map((item) => {
            const isUnread = !item.readAt;
            const isUrgent = item.priority === 'urgent';
            const icon = KIND_ICONS[item.kind] || '🔔';
            const hasChange = item.body?.includes('->') || item.body?.toLowerCase().includes('moved');

            return (
              <div
                key={item._id}
                style={{
                  background: isUrgent ? '#fff1f2' : isUnread ? '#ffffff' : '#f8fafc',
                  border: isUrgent
                    ? '1.5px solid #fda4af'
                    : isUnread
                    ? '1px solid #cbd5e1'
                    : '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '1.15rem 1.25rem',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '14px',
                  boxShadow: isUnread ? '0 2px 6px rgba(15, 23, 42, 0.05)' : 'none',
                  transition: 'all 0.15s ease',
                }}
              >
                <div
                  style={{
                    fontSize: '1.5rem',
                    lineHeight: 1,
                    background: isUrgent ? '#fecdd3' : '#f1f5f9',
                    padding: '8px',
                    borderRadius: '10px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {icon}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '6px',
                      marginBottom: '4px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: '0.92rem',
                          fontWeight: isUnread ? 800 : 700,
                          color: isUrgent ? '#9f1239' : '#0f172a',
                        }}
                      >
                        {item.title}
                      </span>

                      {isUrgent && (
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            background: '#e11d48',
                            color: '#ffffff',
                            padding: '1px 6px',
                            borderRadius: '4px',
                            textTransform: 'uppercase',
                          }}
                        >
                          Urgent
                        </span>
                      )}

                      {hasChange && (
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            background: '#fef3c7',
                            color: '#92400e',
                            padding: '1px 6px',
                            borderRadius: '4px',
                          }}
                        >
                          Changed
                        </span>
                      )}
                    </div>

                    <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                      {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })},{' '}
                      {new Date(item.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                    </span>
                  </div>

                  <p
                    style={{
                      fontSize: '0.86rem',
                      color: isUrgent ? '#881337' : '#475569',
                      lineHeight: 1.5,
                      marginBottom: '8px',
                    }}
                  >
                    {item.body}
                  </p>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '8px',
                      marginTop: '6px',
                    }}
                  >
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      {item.event?.name && (
                        <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>
                          📍 {item.event.name}
                        </span>
                      )}

                      {item.link?.type && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => navigateToLink(item.link)}
                          style={{ fontSize: '0.75rem', padding: '2px 8px' }}
                        >
                          View Details →
                        </button>
                      )}
                    </div>

                    {isUnread && (
                      <button
                        type="button"
                        onClick={() => handleMarkAsRead(item._id)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#2563eb',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      >
                        Mark as read
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {hasMore && (
            <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fetchNotifications(nextCursor, true)}
                disabled={loading}
              >
                {loading ? 'Loading...' : 'Load Older Notifications'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

