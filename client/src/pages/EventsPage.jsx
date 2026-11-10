import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import { getAllEventPacks } from '../lib/db';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useSocket } from '../context/SocketContext';
import RuledListRow from '../ui/RuledListRow';
import MonthDivider from '../ui/MonthDivider';
import EmptyState from '../ui/EmptyState';
import Skeleton from '../ui/Skeleton';
import Pill, { statusVariant, statusLabel } from '../ui/Pill';
import Button from '../ui/Button';
import Pagination from '../organizer/components/Pagination';

export default function EventsPage() {
  const isOnline = useOnlineStatus();
  const { user } = useAuth();
  const toast = useToast();
  const socketCtx = useSocket();
  const socket = socketCtx?.socket;

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isOfflineView, setIsOfflineView] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [eventType, setEventType] = useState('');
  const [status, setStatus] = useState('');
  const [priceFilter, setPriceFilter] = useState('all');
  const [myCollegeOnly, setMyCollegeOnly] = useState(false);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [quickRsvpId, setQuickRsvpId] = useState(null);

  // Pagination
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, pages: 1 });

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    if (!isOnline) {
      try {
        const packs = await getAllEventPacks();
        const offlineEvents = packs.map((p) => ({
          ...p.event,
          isOfflinePack: true,
          offlineVersion: p.packVersion || p.event?.packVersion,
        }));
        setEvents(offlineEvents);
        setIsOfflineView(true);
      } catch {
        setEvents([]);
      } finally {
        setLoading(false);
      }
      return;
    }

    setIsOfflineView(false);
    try {
      const q = new URLSearchParams({
        page: String(page),
        limit: '15',
      });

      if (search.trim()) q.append('q', search.trim());
      if (eventType) q.append('type', eventType);
      if (status) q.append('status', status);
      if (fromDate) q.append('from', new Date(fromDate).toISOString());
      if (toDate) q.append('to', new Date(toDate).toISOString());

      const res = await api.get(`/events?${q.toString()}`);
      if (res.data.success) {
        let items = res.data.data;
        if (myCollegeOnly && user?.college) {
          items = items.filter(
            (ev) => ev.college && String(ev.college._id || ev.college) === String(user.college._id || user.college)
          );
        }
        if (priceFilter === 'free') {
          items = items.filter((ev) => !ev.isPaid || ev.price === 0);
        } else if (priceFilter === 'paid') {
          items = items.filter((ev) => ev.isPaid && ev.price > 0);
        }
        setEvents(items);
        if (res.data.pagination) {
          setPagination(res.data.pagination);
        }
      }
    } catch {
      try {
        const packs = await getAllEventPacks();
        setEvents(
          packs.map((p) => ({
            ...p.event,
            isOfflinePack: true,
            offlineVersion: p.packVersion || p.event?.packVersion,
          }))
        );
        setIsOfflineView(true);
      } catch {
        toast.error('Failed to load events');
      }
    } finally {
      setLoading(false);
    }
  }, [isOnline, search, eventType, status, priceFilter, fromDate, toDate, page, myCollegeOnly, user?.college]);

  const handleQuickRsvp = async (e, ev) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      toast.info('Sign In Required', 'Please sign in to register or RSVP for this event.');
      return;
    }

    const hasQuestions = ev.registration?.questions && ev.registration.questions.length > 0;
    if (hasQuestions || (ev.isPaid && ev.price > 0)) {
      window.location.href = `/events/${ev._id}`;
      return;
    }

    setQuickRsvpId(ev._id);
    try {
      const res = await api.post(`/events/${ev._id}/register`);
      if (res.data.success) {
        toast.success('Registration Confirmed', 'Digital pass issued. View in My Passes.');
        setEvents((prev) =>
          prev.map((item) => (item._id === ev._id ? { ...item, isRegistered: true } : item))
        );
      }
    } catch (err) {
      toast.error('RSVP Failed', err.response?.data?.message || 'Please open event details.');
    } finally {
      setQuickRsvpId(null);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  useEffect(() => {
    if (!socket) return;

    const handleEventSync = () => {
      fetchEvents();
    };

    socket.on('event:published', handleEventSync);
    socket.on('event:unpublished', handleEventSync);
    socket.on('event:updated', handleEventSync);

    return () => {
      socket.off('event:published', handleEventSync);
      socket.off('event:unpublished', handleEventSync);
      socket.off('event:updated', handleEventSync);
    };
  }, [socket, fetchEvents]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchEvents();
  };

  const handleResetFilters = () => {
    setSearch('');
    setEventType('');
    setStatus('');
    setPriceFilter('all');
    setFromDate('');
    setToDate('');
    setMyCollegeOnly(false);
    setPage(1);
  };

  // Group events by local month
  const eventsByMonth = events.reduce((acc, ev) => {
    const d = ev.startDate ? new Date(ev.startDate) : null;
    const monthKey = d
      ? d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
      : 'Upcoming';
    if (!acc[monthKey]) acc[monthKey] = [];
    acc[monthKey].push(ev);
    return acc;
  }, {});

  return (
    <div className="container-public" style={{ padding: 'var(--space-xl) var(--space-md) var(--space-2xl)' }}>
      {/* Header */}
      <div style={{ marginBottom: 'var(--space-xl)' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--space-sm)' }}>
          <h1 style={{ fontSize: 'var(--text-3xl)', fontWeight: 700, color: 'var(--color-ink)' }}>
            Find events
          </h1>
          {isOfflineView && (
            <Pill variant="neutral">Offline mode</Pill>
          )}
        </div>
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-muted)', marginTop: 'var(--space-2xs)' }}>
          Explore conferences, workshops, hackathons, and gatherings across campuses.
        </p>
      </div>

      {/* Filter Row */}
      <div className="well" style={{ marginBottom: 'var(--space-xl)', padding: 'var(--space-md)' }}>
        <form onSubmit={handleSearchSubmit}>
          <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="text"
              aria-label="Search events"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events, tracks, tags, or venues..."
              style={{
                flex: '1 1 240px',
                minHeight: '44px',
                padding: '0 var(--space-sm)',
                borderRadius: 'var(--radius-control)',
                border: '1px solid var(--color-border-strong)',
                background: 'var(--color-paper)',
                color: 'var(--color-ink)',
                font: '400 var(--text-sm)/1 var(--font-sans)',
              }}
            />

            <select
              aria-label="Filter by event type"
              value={eventType}
              onChange={(e) => {
                setEventType(e.target.value);
                setPage(1);
              }}
              style={{
                minHeight: '44px',
                padding: '0 var(--space-sm)',
                borderRadius: 'var(--radius-control)',
                border: '1px solid var(--color-border-strong)',
                background: 'var(--color-paper)',
                color: 'var(--color-ink)',
                font: '400 var(--text-sm)/1 var(--font-sans)',
              }}
            >
              <option value="">All event types</option>
              <option value="fest">Campus fest</option>
              <option value="hackathon">Hackathon</option>
              <option value="workshop">Workshop</option>
              <option value="conference">Conference</option>
              <option value="exhibition">Exhibition</option>
              <option value="sports">Sports</option>
              <option value="other">Other</option>
            </select>

            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              style={{
                minHeight: '44px',
                padding: '0 var(--space-sm)',
                borderRadius: 'var(--radius-control)',
                border: '1px solid var(--color-border-strong)',
                background: 'var(--color-paper)',
                color: 'var(--color-ink)',
                font: '400 var(--text-sm)/1 var(--font-sans)',
              }}
            >
              <option value="">All statuses</option>
              <option value="live">Live now</option>
              <option value="published">Upcoming</option>
              <option value="completed">Past</option>
            </select>

            <select
              aria-label="Filter by admission type"
              value={priceFilter}
              onChange={(e) => {
                setPriceFilter(e.target.value);
                setPage(1);
              }}
              style={{
                minHeight: '44px',
                padding: '0 var(--space-sm)',
                borderRadius: 'var(--radius-control)',
                border: '1px solid var(--color-border-strong)',
                background: 'var(--color-paper)',
                color: 'var(--color-ink)',
                font: '400 var(--text-sm)/1 var(--font-sans)',
              }}
            >
              <option value="all">All pricing</option>
              <option value="free">Free</option>
              <option value="paid">Paid tickets</option>
            </select>

            <Button type="submit" variant="primary">
              Search
            </Button>
            <Button type="button" variant="secondary" onClick={handleResetFilters}>
              Reset
            </Button>
          </div>

          {user?.college && (
            <div style={{ marginTop: 'var(--space-sm)', display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', fontSize: 'var(--text-sm)' }}>
              <input
                type="checkbox"
                id="collegeOnly"
                checked={myCollegeOnly}
                onChange={(e) => {
                  setMyCollegeOnly(e.target.checked);
                  setPage(1);
                }}
              />
              <label htmlFor="collegeOnly" style={{ color: 'var(--color-ink)', fontWeight: 600 }}>
                My College Events Only ({user.college.name})
              </label>
            </div>
          )}
        </form>
      </div>

      {/* Events List */}
      {loading ? (
        <Skeleton type="row" count={5} />
      ) : events.length === 0 ? (
        <EmptyState
          title="No events match your criteria"
          description={
            search || eventType || myCollegeOnly
              ? 'Try widening your filters or clearing search terms.'
              : 'There are no active events published at this time.'
          }
          action={
            search || eventType || myCollegeOnly ? (
              <Button variant="secondary" onClick={handleResetFilters}>
                Clear filters
              </Button>
            ) : (
              <Button as={Link} to="/organizer/signup" variant="primary">
                Organize an event
              </Button>
            )
          }
        />
      ) : (
        <div>
          {Object.entries(eventsByMonth).map(([month, monthEvents]) => (
            <div key={month}>
              <MonthDivider month={month} count={monthEvents.length} />
              <ul className="ruled-list" style={{ borderTop: 0 }}>
                {monthEvents.map((ev) => {
                  const d = ev.startDate ? new Date(ev.startDate) : null;
                  const day = d ? d.getDate() : undefined;
                  const weekday = d ? d.toLocaleDateString(undefined, { weekday: 'short' }) : undefined;
                  const venueName = typeof ev.venue === 'object' ? ev.venue?.name : ev.venue;
                  const timeFormatted = d ? d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '';
                  const detail = [timeFormatted, venueName || 'Venue announced soon'].filter(Boolean).join(' · ');

                  let pill = null;
                  if (ev.isRegistered) {
                    pill = <Pill variant="in">Registered</Pill>;
                  } else if (ev.status === 'live') {
                    pill = <Pill variant="in">Live now</Pill>;
                  } else if (ev.isPaid && ev.price > 0) {
                    pill = <Pill variant="neutral">{`$${ev.price}`}</Pill>;
                  } else {
                    pill = <Pill variant="in">Free</Pill>;
                  }

                  return (
                    <RuledListRow
                      key={ev._id}
                      day={day}
                      weekday={weekday}
                      title={ev.name}
                      detail={detail}
                      pill={pill}
                      to={`/events/${ev._id}`}
                      actions={
                        !ev.isRegistered && (!ev.isPaid || ev.price === 0) && ev.registration?.mode === 'internal' ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={(e) => handleQuickRsvp(e, ev)}
                            disabled={quickRsvpId === ev._id}
                          >
                            {quickRsvpId === ev._id ? 'Registering...' : 'Register'}
                          </Button>
                        ) : null
                      }
                    />
                  );
                })}
              </ul>
            </div>
          ))}

          {!isOfflineView && (
            <Pagination
              currentPage={page}
              totalPages={pagination.pages || 1}
              totalItems={pagination.total}
              onPageChange={(p) => setPage(p)}
            />
          )}
        </div>
      )}
    </div>
  );
}
