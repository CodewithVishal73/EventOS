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
import EmptyTicket from '../ui/EmptyTicket';
import styles from './SchedulePage.module.css';

export default function SchedulePage() {
  const { id } = useParams();
  const isOnline = useOnlineStatus();

  const [subEvents, setSubEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [filterType, setFilterType] = useState('all');
  const [onlyMyAgenda, setOnlyMyAgenda] = useState(false);

  useEffect(() => {
    document.title = 'Event Schedule — EventOS';
  }, []);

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
      <div className={styles.container} style={{ maxWidth: '640px', margin: '4rem auto' }}>
        <EmptyTicket
          title="Schedule not found"
          description="The agenda for this event cannot be accessed or does not exist."
          action={
            <Button as={Link} to="/events" variant="primary">
              Discover events
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <Link to={`/events/${id}`} className={styles.backLink}>
        <ArrowLeft size={14} /> Back to event details
      </Link>

      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Event schedule</h1>
          <p className={styles.subtitle}>
            Sessions, tracks, and workshops. Save items to build your personal agenda.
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
        <div style={{ background: 'var(--color-paper-2)', border: '1px solid var(--color-rule)', borderRadius: 'var(--radius-sm, 6px)', padding: '10px 14px', marginBottom: '24px', fontSize: '13px', color: 'var(--color-ink-2)' }}>
          Offline Pack Schedule. Viewing cached sessions saved to your device.
        </div>
      )}

      {/* Filter Toolbar */}
      <div className={styles.filterToolbar}>
        <div className={styles.typeFilterList}>
          <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-muted)', marginRight: '6px' }}>
            Filter:
          </span>
          {['all', 'session', 'workshop', 'competition', 'talk', 'break', 'ceremony'].map((t) => (
            <Button
              key={t}
              type="button"
              variant={filterType === t ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => setFilterType(t)}
              style={{ textTransform: 'capitalize', minHeight: '44px' }}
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
          <Star size={14} style={{ marginRight: '6px' }} />
          My Agenda ({agendaIds.length})
        </Button>
      </div>

      {filteredItems.length === 0 ? (
        <EmptyTicket
          title={onlyMyAgenda ? 'Your agenda is empty' : 'No sessions match this filter'}
          description={
            onlyMyAgenda
              ? 'Save sessions to build your personal itinerary.'
              : 'Select "All" to view the complete schedule.'
          }
          action={
            onlyMyAgenda ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setOnlyMyAgenda(false)}
              >
                Show full schedule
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
              : 'Flexible schedule';

            return (
              <section key={dayStr} className={styles.daySection}>
                <div className={styles.dayHeader}>
                  <h2 className={styles.dayTitle}>{formattedDay}</h2>
                </div>

                <ul className="board" aria-label={`Schedule for ${formattedDay}`}>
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

                    let itemClass = '';
                    if (isHappeningNow) itemClass = 'now';

                    return (
                      <li key={sub._id} className={itemClass}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <span className="mono" style={{ fontWeight: 600, color: 'var(--color-ink)' }}>
                            {startStr}
                          </span>
                          {endStr && (
                            <span className="mono" style={{ fontSize: '11px', color: 'var(--color-muted)' }}>
                              {endStr}
                            </span>
                          )}
                        </div>

                        <div>
                          <div className="nm" style={{ fontSize: '16px', fontWeight: 600, textDecoration: isCancelled ? 'line-through' : 'none' }}>
                            {sub.title}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '4px', flexWrap: 'wrap', fontSize: '14px', color: 'var(--color-muted)' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <MapPin size={13} aria-hidden="true" />
                              {sub.venueName || 'Venue room'}
                            </span>
                            {sub.capacity && <span>{sub.capacity} seats</span>}
                            {sub.description && <span>{sub.description}</span>}
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', justifySelf: 'end' }}>
                          {isHappeningNow && (
                            <Pill variant="in">
                              <span className="sr-only">🔴 HAPPENING NOW</span>
                              Now
                            </Pill>
                          )}
                          {isNextUp && !isHappeningNow && (
                            <Pill variant="quiet">
                              <span className="sr-only">⏳ NEXT UP</span>
                              Next
                            </Pill>
                          )}
                          {isRescheduled && <Pill variant="quiet">Rescheduled</Pill>}
                          {isCancelled && <Pill variant="danger">Cancelled</Pill>}
                          <Pill variant="quiet">{sub.type}</Pill>

                          <button
                            type="button"
                            onClick={() => toggleAgenda(sub._id)}
                            aria-label={inAgenda ? 'Remove from personal agenda' : 'Add to personal agenda'}
                            className={`${styles.saveBtn}${inAgenda ? ` ${styles.saveBtnSaved}` : ''}`}
                          >
                            <Bookmark size={13} fill={inAgenda ? 'currentColor' : 'none'} aria-hidden="true" />
                            <span>{inAgenda ? 'Saved' : 'Save'}</span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
