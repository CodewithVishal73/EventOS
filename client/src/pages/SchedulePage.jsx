import { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, MapPin, Calendar, Bookmark, Star } from 'lucide-react';
import api from '../lib/api';
import {
  getEventPack,
  saveLocalAgendaItem,
  removeLocalAgendaItem,
  getLocalAgendaItems,
} from '../lib/db';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import Button from '../ui/Button';
import Pill from '../ui/Pill';
import Skeleton from '../ui/Skeleton';
import EmptyState from '../ui/EmptyState';
import styles from './SchedulePage.module.css';

export default function SchedulePage() {
  const { id } = useParams();
  const isOnline = useOnlineStatus();

  const [subEvents, setSubEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [filterType, setFilterType] = useState('all');
  const [onlyMyAgenda, setOnlyMyAgenda] = useState(false);

  const [agendaIds, setAgendaIds] = useState(() => {
    try {
      const stored = localStorage.getItem(`eventos_agenda_${id}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    let active = true;
    const fetchAgenda = async () => {
      try {
        const local = await getLocalAgendaItems(id);
        if (active && local?.length > 0) {
          const ids = local.map((item) => item.subEventId);
          setAgendaIds((prev) => Array.from(new Set([...prev, ...ids])));
        }
      } catch {
        // IDB offline fallback
      }

      if (isOnline) {
        try {
          const res = await api.get(`/me/events/${id}/agenda`);
          if (active && res.data?.success && Array.isArray(res.data.data)) {
            const serverIds = res.data.data.map((item) => item.subEvent?._id || item.subEvent);
            setAgendaIds(serverIds);
            try {
              localStorage.setItem(`eventos_agenda_${id}`, JSON.stringify(serverIds));
            } catch {}
          }
        } catch {
          // Unauthenticated or offline
        }
      }
    };
    fetchAgenda();
    return () => {
      active = false;
    };
  }, [id, isOnline]);

  const toggleAgenda = async (sub) => {
    const subId = typeof sub === 'object' ? sub._id : sub;
    const subObj = typeof sub === 'object' ? sub : subEvents.find((s) => s._id === subId);
    const inAgenda = agendaIds.includes(subId);

    setAgendaIds((prev) => {
      const next = inAgenda ? prev.filter((i) => i !== subId) : [...prev, subId];
      try {
        localStorage.setItem(`eventos_agenda_${id}`, JSON.stringify(next));
      } catch {}
      return next;
    });

    if (inAgenda) {
      await removeLocalAgendaItem(id, subId);
      if (isOnline) {
        api.delete(`/me/events/${id}/agenda/${subId}`).catch(() => {});
      }
    } else {
      await saveLocalAgendaItem(id, subId, subObj);
      if (isOnline) {
        api.post(`/me/events/${id}/agenda`, { subEventId: subId }).catch(() => {});
      }
    }
  };

  useEffect(() => {
    let mounted = true;

    const loadSchedule = async () => {
      setLoading(true);
      setNotFound(false);
      let items = [];

      try {
        const cached = await getEventPack(id);
        if (mounted && cached) {
          if (cached.subEvents && cached.subEvents.length > 0) {
            items = cached.subEvents;
          } else if (cached.event?.schedule) {
            items = cached.event.schedule;
          }
        }
      } catch {
        // IDB fallback
      }

      if (isOnline) {
        try {
          const res = await api.get(`/events/${id}/sub-events`);
          if (mounted && res.data.success) {
            items = res.data.data;
          }
        } catch (err) {
          if (mounted && err.response?.status === 404 && items.length === 0) {
            setNotFound(true);
          }
        }
      } else if (items.length === 0 && mounted) {
        setNotFound(true);
      }

      if (mounted) {
        setSubEvents(items);
        setLoading(false);
      }
    };

    loadSchedule();
    return () => {
      mounted = false;
    };
  }, [id, isOnline]);

  const now = new Date().getTime();

  const activeOrUpcoming = useMemo(() => {
    if (!Array.isArray(subEvents)) return [];
    return subEvents
      .filter((s) => s.status !== 'cancelled')
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [subEvents]);

  const happeningNowIds = useMemo(() => {
    if (!Array.isArray(subEvents)) return [];
    return subEvents
      .filter((s) => {
        if (s.status === 'cancelled') return false;
        const start = new Date(s.startTime).getTime();
        const end = new Date(s.endTime).getTime();
        return start <= now && now <= end;
      })
      .map((s) => s._id);
  }, [subEvents, now]);

  const nextUpId = useMemo(() => {
    const nextItem = activeOrUpcoming.find(
      (s) => new Date(s.startTime).getTime() > now
    );
    return nextItem ? nextItem._id : null;
  }, [activeOrUpcoming, now]);

  const filteredItems = useMemo(() => {
    if (!Array.isArray(subEvents)) return [];
    return subEvents.filter((item) => {
      if (filterType !== 'all' && item.type !== filterType) return false;
      if (onlyMyAgenda && !agendaIds.includes(item._id)) return false;
      return true;
    });
  }, [subEvents, filterType, onlyMyAgenda, agendaIds]);

  const groupedByDay = useMemo(() => {
    const groups = {};
    for (const item of filteredItems) {
      const dateKey = item.startTime
        ? new Date(item.startTime).toISOString().slice(0, 10)
        : 'Undated';
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(item);
    }
    return groups;
  }, [filteredItems]);

  if (loading) {
    return (
      <div className={styles.container}>
        <Skeleton height="32px" width="220px" style={{ marginBottom: '16px' }} />
        <Skeleton height="60px" style={{ marginBottom: '12px' }} />
        <Skeleton height="60px" style={{ marginBottom: '12px' }} />
        <Skeleton height="60px" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className={styles.container} style={{ maxWidth: '600px', textAlign: 'center', margin: '4rem auto' }}>
        <EmptyState
          title="Schedule Not Available"
          description="The agenda for this event cannot be accessed or does not exist."
          action={
            <Link to="/events">
              <Button variant="primary" size="sm">
                Discover Other Events
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <Link to={`/events/${id}`} className={styles.backLink}>
        <ArrowLeft size={14} /> Back to Event Details
      </Link>

      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Event Schedule & Agenda</h1>
          <p className={styles.subtitle}>
            Explore keynotes, competition tracks, and workshops. Save sessions to build your personal itinerary.
          </p>
        </div>
        <Link to={`/events/${id}/my-day`} style={{ textDecoration: 'none' }}>
          <Button variant="primary" size="sm">
            <Calendar size={14} style={{ marginRight: '6px' }} />
            View My Day ({agendaIds.length})
          </Button>
        </Link>
      </header>

      {!isOnline && (
        <div style={{ background: 'var(--color-paper-2)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', padding: 'var(--space-2) var(--space-3)', marginBottom: 'var(--space-4)', fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)' }}>
          Offline Pack Schedule. Viewing cached sessions saved to your device.
        </div>
      )}

      {/* Filter Toolbar */}
      <div className={styles.filterToolbar}>
        <div className={styles.typeFilterList}>
          <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-muted)', marginRight: '4px' }}>
            Type:
          </span>
          {['all', 'session', 'workshop', 'competition', 'talk', 'break', 'ceremony'].map((t) => (
            <Button
              key={t}
              type="button"
              variant={filterType === t ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => setFilterType(t)}
              style={{ textTransform: 'capitalize', minHeight: '32px' }}
            >
              {t}
            </Button>
          ))}
        </div>

        <Button
          type="button"
          variant={onlyMyAgenda ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => setOnlyMyAgenda(!onlyMyAgenda)}
        >
          <Star size={14} style={{ marginRight: '4px' }} />
          My Agenda ({agendaIds.length})
        </Button>
      </div>

      {filteredItems.length === 0 ? (
        <EmptyState
          title={onlyMyAgenda ? 'Your agenda is empty' : 'No sessions match this filter'}
          description={
            onlyMyAgenda
              ? 'Click the bookmark button on any session to save it to your personal agenda.'
              : 'Try selecting "All" to view the full agenda.'
          }
          action={
            onlyMyAgenda ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setOnlyMyAgenda(false)}
              >
                Show Full Schedule
              </Button>
            ) : null
          }
        />
      ) : (
        <div>
          {Object.entries(groupedByDay).map(([dayStr, items]) => {
            const formattedDay = dayStr !== 'Undated'
              ? new Date(dayStr).toLocaleDateString(undefined, {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })
              : 'Flexible Schedule';

            return (
              <section key={dayStr} className={styles.daySection}>
                <div className={styles.dayHeader}>
                  <h2 className={styles.dayTitle}>{formattedDay}</h2>
                </div>

                <div className={styles.sessionList}>
                  {items.map((sub) => {
                    const isHappeningNow = happeningNowIds.includes(sub._id);
                    const isNextUp = sub._id === nextUpId;
                    const inAgenda = agendaIds.includes(sub._id);

                    const startStr = sub.startTime
                      ? new Date(sub.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : '';
                    const endStr = sub.endTime
                      ? new Date(sub.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : '';

                    const isCancelled = sub.status === 'cancelled';
                    const isRescheduled = sub.status === 'rescheduled';

                    return (
                      <article
                        key={sub._id}
                        className={`${styles.sessionCard}${
                          isHappeningNow ? ` ${styles.sessionCardNow}` : ''
                        }${isNextUp && !isHappeningNow ? ` ${styles.sessionCardNext}` : ''}${
                          isCancelled ? ` ${styles.sessionCardCancelled}` : ''
                        }`}
                      >
                        <div className={styles.sessionContent}>
                          <div className={styles.badgeRow}>
                            {isHappeningNow && (
                              <Pill variant="in">🔴 HAPPENING NOW</Pill>
                            )}
                            {isNextUp && !isHappeningNow && (
                              <Pill variant="neutral">⏳ NEXT UP</Pill>
                            )}
                            {isRescheduled && (
                              <Pill variant="neutral">RESCHEDULED</Pill>
                            )}
                            {isCancelled && (
                              <Pill variant="danger">CANCELLED</Pill>
                            )}
                            <span className={styles.timeText}>
                              {startStr} – {endStr}
                            </span>
                            <Pill variant="quiet">{sub.type}</Pill>
                          </div>

                          <h3
                            className={`${styles.sessionTitle}${
                              isCancelled ? ` ${styles.sessionTitleCancelled}` : ''
                            }`}
                          >
                            {sub.title}
                          </h3>

                          {sub.description && (
                            <p className={styles.sessionDesc}>{sub.description}</p>
                          )}

                          <div className={styles.venueMeta}>
                            <MapPin size={13} />
                            <span>{sub.venueName || 'Venue TBD'}</span>
                            {sub.capacity && <span>• Capacity: {sub.capacity}</span>}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleAgenda(sub._id)}
                          aria-label={inAgenda ? 'Remove from personal agenda' : 'Add to personal agenda'}
                          className={`${styles.bookmarkBtn}${inAgenda ? ` ${styles.bookmarkBtnSaved}` : ''}`}
                        >
                          <Bookmark size={14} fill={inAgenda ? 'currentColor' : 'none'} />
                          <span>{inAgenda ? 'Saved' : 'Save'}</span>
                        </button>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
