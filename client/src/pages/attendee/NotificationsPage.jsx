import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  Clock,
  MapPin,
  AlertTriangle,
  Calendar,
  Ticket,
  ClipboardList,
  Settings,
  XCircle,
  Shield
} from 'lucide-react';
import api from '../../lib/api';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { isPushSupported, subscribeUserToPush } from '../../lib/push';
import Button from '../../ui/Button';
import Pill from '../../ui/Pill';
import EmptyState from '../../ui/EmptyState';
import styles from './NotificationsPage.module.css';

const KIND_ICONS = {
  announcement: Bell,
  'schedule-change': Clock,
  'venue-change': MapPin,
  cancellation: XCircle,
  reminder: Calendar,
  urgent: AlertTriangle,
  'incident-update': Shield,
  assignment: ClipboardList,
  registration: Ticket,
  system: Settings,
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

  useEffect(() => {
    if (!socket) return;

    const handleNew = (newItem) => {
      setNotifications((prev) => {
        if (prev.some((n) => n._id === newItem._id)) return prev;
        return [newItem, ...prev];
      });
      if (newItem.priority === 'urgent') {
        toast.warning(`Emergency notice: ${newItem.title}`, newItem.body);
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
        toast.success('Push Notifications Enabled');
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

  const uniqueEvents = Array.from(
    new Map(
      notifications
        .filter((n) => n.event && typeof n.event === 'object')
        .map((n) => [n.event._id, n.event])
    ).values()
  );

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Notifications Inbox</h1>
          <p className={styles.subtitle}>
            Real-time schedule changes, venue moves, reminders, and campus announcements.
          </p>
        </div>

        <div className={styles.headerActions}>
          {!pushSubscribed && isPushSupported() && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleEnablePush}
              loading={enablingPush}
            >
              Enable Web Push
            </Button>
          )}

          <Link to="/notifications/preferences">
            <Button variant="secondary" size="sm">
              Preferences
            </Button>
          </Link>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleMarkAllRead}
            disabled={loading || notifications.every((n) => n.readAt)}
          >
            ✓ Mark All Read
          </Button>
        </div>
      </header>

      {/* Filter Toolbar */}
      <div className={styles.filterRow}>
        <Button
          type="button"
          variant={!unreadOnly ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => setUnreadOnly(false)}
        >
          All
        </Button>

        <Button
          type="button"
          variant={unreadOnly ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => setUnreadOnly(true)}
        >
          Unread Only
        </Button>

        {uniqueEvents.length > 1 && (
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className={styles.filterSelect}
            aria-label="Filter by Event"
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

      {/* Notifications List */}
      {loading && notifications.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
          <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-muted)' }}>Loading notifications...</span>
        </div>
      ) : notifications.length === 0 ? (
        <div className={styles.emptyArea}>
          <EmptyState
            title={unreadOnly ? 'No unread notifications' : 'Inbox is clean'}
            description="When organizers publish announcements, change schedules, or relocate rooms, updates will appear here."
          />
        </div>
      ) : (
        <div className={styles.list}>
          {notifications.map((item) => {
            const isUnread = !item.readAt;
            const isUrgent = item.priority === 'urgent';
            const IconComponent = KIND_ICONS[item.kind] || Bell;
            const hasChange = item.body?.includes('->') || item.body?.toLowerCase().includes('moved');

            return (
              <article
                key={item._id}
                className={`${styles.item}${isUnread ? ` ${styles.itemUnread}` : ''}${
                  isUrgent ? ` ${styles.itemUrgent}` : ''
                }`}
              >
                <div className={`${styles.kindIcon}${isUrgent ? ` ${styles.kindIconUrgent}` : ''}`}>
                  <IconComponent size={18} strokeWidth={2} />
                </div>

                <div className={styles.content}>
                  <div className={styles.topRow}>
                    <div className={styles.titleArea}>
                      <span className={styles.itemTitle}>{item.title}</span>
                      {isUrgent && <Pill variant="danger">Urgent</Pill>}
                      {hasChange && <Pill variant="neutral">Changed</Pill>}
                    </div>

                    <span className={styles.time}>
                      {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })},{' '}
                      {new Date(item.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                    </span>
                  </div>

                  <p className={styles.itemBody}>{item.body}</p>

                  <div className={styles.bottomRow}>
                    <div className={styles.bottomMeta}>
                      {item.event?.name && (
                        <span className={styles.eventName}>{item.event.name}</span>
                      )}

                      {item.link?.type && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => navigateToLink(item.link)}
                        >
                          View Details →
                        </Button>
                      )}
                    </div>

                    {isUnread && (
                      <button
                        type="button"
                        onClick={() => handleMarkAsRead(item._id)}
                        className={styles.markReadBtn}
                      >
                        Mark as read
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}

          {hasMore && (
            <div style={{ textAlign: 'center', marginTop: 'var(--space-6)' }}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => fetchNotifications(nextCursor, true)}
                loading={loading}
              >
                Load Older Notifications
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
