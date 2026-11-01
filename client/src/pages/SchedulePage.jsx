import { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../lib/api';
import {
  getEventPack,
  saveLocalAgendaItem,
  removeLocalAgendaItem,
  getLocalAgendaItems,
} from '../lib/db';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import StatusBadge from '../organizer/components/StatusBadge';
import EmptyState from '../organizer/components/EmptyState';
import SkeletonLoader from '../organizer/components/SkeletonLoader';

export default function SchedulePage() {
  const { id } = useParams();
  const isOnline = useOnlineStatus();

  const [subEvents, setSubEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [filterType, setFilterType] = useState('all');
  const [onlyMyAgenda, setOnlyMyAgenda] = useState(false);

  // Personal agenda stored locally per event and synced with pack/API
  const [agendaIds, setAgendaIds] = useState(() => {
    try {
      const stored = localStorage.getItem(`eventos_agenda_${id}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  // Load saved agenda from IDB and online endpoint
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

      // Check offline pack first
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
        // IDB lookup failed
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

  // Determine Happening Now & Next Up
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

  // Filtered sub-events
  const filteredItems = useMemo(() => {
    if (!Array.isArray(subEvents)) return [];
    return subEvents.filter((item) => {
      if (filterType !== 'all' && item.type !== filterType) return false;
      if (onlyMyAgenda && !agendaIds.includes(item._id)) return false;
      return true;
    });
  }, [subEvents, filterType, onlyMyAgenda, agendaIds]);

  // Group by day (YYYY-MM-DD)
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
      <div style={{ maxWidth: '900px', margin: '2rem auto', padding: '0 1rem' }}>
        <SkeletonLoader count={4} type="row" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div style={{ maxWidth: '600px', margin: '4rem auto', padding: '0 1rem' }}>
        <EmptyState
          icon="📅"
          title="Schedule Not Available"
          description="The agenda for this event cannot be accessed or does not exist."
          action={
            <Link to="/events" className="btn btn-primary btn-sm">
              Discover Other Events
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: '1.5rem 1rem 4rem' }}>
      {/* Header & Back Link */}
      <div style={{ marginBottom: '1.5rem' }}>
        <Link
          to={`/events/${id}`}
          style={{ fontSize: '0.85rem', color: '#2563eb', textDecoration: 'none', fontWeight: 600 }}
        >
          ← Back to Event Details
        </Link>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.5rem' }}>
          <div>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0f172a' }}>
              📅 Event Schedule & Agenda
            </h1>
            <p style={{ fontSize: '0.875rem', color: '#64748b' }}>
              Explore keynotes, competition tracks, and workshops. Save sessions to build your personal itinerary.
            </p>
          </div>
          <Link
            to={`/events/${id}/my-day`}
            className="btn btn-primary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px' }}
          >
            <span>🗓️</span>
            <span>View My Day ({agendaIds.length})</span>
          </Link>
        </div>
      </div>

      {/* Offline Notice Banner */}
      {!isOnline && (
        <div
          style={{
            background: '#fef3c7',
            border: '1px solid #fde68a',
            borderRadius: '8px',
            padding: '0.625rem 1rem',
            marginBottom: '1rem',
            color: '#92400e',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span>⚡</span>
          <span>Offline Pack Schedule. Viewing cached sessions saved to your device.</span>
        </div>
      )}

      {/* Filters & Agenda Toggle Toolbar */}
      <div
        style={{
          background: 'var(--color-surface, #ffffff)',
          borderRadius: 'var(--radius-md, 12px)',
          border: '1px solid var(--color-border, #e2e8f0)',
          padding: '1rem',
          marginBottom: '1.75rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#475569' }}>Type:</span>
          {['all', 'session', 'workshop', 'competition', 'talk', 'break', 'ceremony'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilterType(t)}
              style={{
                fontSize: '0.75rem',
                fontWeight: 600,
                padding: '4px 10px',
                borderRadius: '6px',
                border: 'none',
                cursor: 'pointer',
                background: filterType === t ? '#2563eb' : '#f1f5f9',
                color: filterType === t ? '#ffffff' : '#475569',
                textTransform: 'capitalize',
              }}
            >
              {t}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setOnlyMyAgenda(!onlyMyAgenda)}
          style={{
            fontSize: '0.8rem',
            fontWeight: 600,
            padding: '6px 12px',
            borderRadius: '6px',
            border: `1px solid ${onlyMyAgenda ? '#f59e0b' : '#cbd5e1'}`,
            background: onlyMyAgenda ? '#fef3c7' : '#ffffff',
            color: onlyMyAgenda ? '#b45309' : '#475569',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <span>⭐️</span>
          <span>My Agenda ({agendaIds.length})</span>
        </button>
      </div>

      {/* Schedule Items Grouped by Day */}
      {filteredItems.length === 0 ? (
        <EmptyState
          icon="📅"
          title={onlyMyAgenda ? 'Your agenda is empty' : 'No sessions match this filter'}
          description={
            onlyMyAgenda
              ? 'Click the star icon on any session to bookmark it to your itinerary.'
              : 'Try selecting "All" to view the full agenda.'
          }
          action={
            onlyMyAgenda ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setOnlyMyAgenda(false)}
              >
                Show Full Schedule
              </button>
            ) : null
          }
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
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
              <div key={dayStr}>
                <div
                  style={{
                    position: 'sticky',
                    top: '68px',
                    zIndex: 20,
                    background: 'var(--color-bg, #f8fafc)',
                    padding: '0.5rem 0',
                    borderBottom: '2px solid #e2e8f0',
                    marginBottom: '1rem',
                  }}
                >
                  <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                    📅 {formattedDay}
                  </h2>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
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
                      <div
                        key={sub._id}
                        style={{
                          background: 'var(--color-surface, #ffffff)',
                          borderRadius: 'var(--radius-md, 12px)',
                          border: isHappeningNow
                            ? '2px solid #10b981'
                            : isNextUp
                            ? '2px solid #3b82f6'
                            : '1px solid var(--color-border, #e2e8f0)',
                          padding: '1.25rem',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: '1rem',
                          boxShadow: 'var(--shadow-sm, 0 1px 2px rgba(0,0,0,0.05))',
                          opacity: isCancelled ? 0.7 : 1,
                        }}
                      >
                        <div style={{ flex: 1 }}>
                          {/* Live Badges */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                            {isHappeningNow && (
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 800,
                                  background: '#dcfce7',
                                  color: '#15803d',
                                  padding: '2px 8px',
                                  borderRadius: '9999px',
                                  letterSpacing: '0.04em',
                                }}
                              >
                                🔴 HAPPENING NOW
                              </span>
                            )}
                            {isNextUp && !isHappeningNow && (
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 800,
                                  background: '#dbeafe',
                                  color: '#1d4ed8',
                                  padding: '2px 8px',
                                  borderRadius: '9999px',
                                }}
                              >
                                ⏳ NEXT UP
                              </span>
                            )}
                            {isRescheduled && (
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  background: '#fef3c7',
                                  color: '#b45309',
                                  padding: '2px 6px',
                                  borderRadius: '4px',
                                }}
                              >
                                ⏰ RESCHEDULED
                              </span>
                            )}
                            {isCancelled && (
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  background: '#fee2e2',
                                  color: '#b91c1c',
                                  padding: '2px 6px',
                                  borderRadius: '4px',
                                }}
                              >
                                🚫 CANCELLED
                              </span>
                            )}
                            <span
                              style={{
                                fontSize: '0.85rem',
                                fontWeight: 700,
                                color: '#2563eb',
                              }}
                            >
                              {startStr} – {endStr}
                            </span>
                            <span
                              style={{
                                fontSize: '0.7rem',
                                textTransform: 'uppercase',
                                background: '#f1f5f9',
                                color: '#475569',
                                padding: '1px 6px',
                                borderRadius: '4px',
                                fontWeight: 600,
                              }}
                            >
                              {sub.type}
                            </span>
                          </div>

                          <h3
                            style={{
                              fontSize: '1.1rem',
                              fontWeight: 700,
                              color: isCancelled ? '#64748b' : '#0f172a',
                              textDecoration: isCancelled ? 'line-through' : 'none',
                              marginBottom: '0.25rem',
                            }}
                          >
                            {sub.title}
                          </h3>

                          {sub.description && (
                            <p style={{ fontSize: '0.85rem', color: '#475569', marginBottom: '0.5rem', lineHeight: 1.4 }}>
                              {sub.description}
                            </p>
                          )}

                          <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                            📍 {sub.venueName || 'Venue TBD'}
                            {sub.capacity && ` • Capacity: ${sub.capacity}`}
                          </div>
                        </div>

                        {/* Bookmark / Agenda Button */}
                        <button
                          type="button"
                          onClick={() => toggleAgenda(sub._id)}
                          aria-label={inAgenda ? 'Remove from personal agenda' : 'Add to personal agenda'}
                          style={{
                            background: inAgenda ? '#fef3c7' : '#f8fafc',
                            border: `1px solid ${inAgenda ? '#fde68a' : '#e2e8f0'}`,
                            borderRadius: '8px',
                            padding: '6px 10px',
                            cursor: 'pointer',
                            fontSize: '0.8rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            color: inAgenda ? '#b45309' : '#64748b',
                            fontWeight: 600,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          <span>{inAgenda ? '★' : '☆'}</span>
                          <span>{inAgenda ? 'Saved' : 'Save'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
