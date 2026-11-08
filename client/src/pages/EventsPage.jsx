import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import { getAllEventPacks } from '../lib/db';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useSocket } from '../context/SocketContext';
import StatusBadge from '../organizer/components/StatusBadge';
import EmptyState from '../organizer/components/EmptyState';
import SkeletonLoader from '../organizer/components/SkeletonLoader';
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
  const [status, setStatus] = useState(''); // '' (all active/upcoming), 'live', 'completed'
  const [priceFilter, setPriceFilter] = useState('all'); // 'all', 'free', 'paid'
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
        limit: '12',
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
      // Fallback to offline cached packs if network fetch fails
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
      toast.info('Please sign in to register or RSVP for this event');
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
        toast.success('🎉 RSVP Confirmed!', 'Digital pass issued. View in My Passes.');
        setEvents((prev) =>
          prev.map((item) => (item._id === ev._id ? { ...item, isRegistered: true } : item))
        );
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'RSVP failed. Please open event details.');
    } finally {
      setQuickRsvpId(null);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  // Real-time synchronization when organizer publishes, unpublishes or updates an event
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

  return (
    <div className="discover-page" style={{ maxWidth: '1200px', margin: '0 auto', padding: '1.5rem 1rem 4rem' }}>
      {/* Header Banner */}
      <div style={{ marginBottom: '1.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--color-text-primary, #0f172a)' }}>
            Discover College Events
          </h1>
          {isOfflineView && (
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                background: '#fef3c7',
                color: '#b45309',
                padding: '2px 8px',
                borderRadius: '9999px',
              }}
            >
              ⚡ Offline Mode (Cached Packs)
            </span>
          )}
        </div>
        <p style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary, #64748b)' }}>
          Explore fests, hackathons, workshops, and student conferences across campuses.
        </p>
      </div>

      {/* Filter and Search Bar */}
      <div
        style={{
          background: 'var(--color-surface, #ffffff)',
          borderRadius: 'var(--radius-md, 12px)',
          border: '1px solid var(--color-border, #e2e8f0)',
          padding: '1.25rem',
          boxShadow: 'var(--shadow-sm, 0 1px 2px rgba(0,0,0,0.05))',
          marginBottom: '1.75rem',
        }}
      >
        <form onSubmit={handleSearchSubmit}>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            <div style={{ flex: '1 1 280px' }}>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="🔍 Search events, tracks, tags, or venues..."
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.9rem',
                  outline: 'none',
                }}
              />
            </div>

            <select
              value={eventType}
              onChange={(e) => {
                setEventType(e.target.value);
                setPage(1);
              }}
              style={{
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
                background: '#ffffff',
              }}
            >
              <option value="">All Event Types</option>
              <option value="fest">College Fest</option>
              <option value="hackathon">Hackathon</option>
              <option value="workshop">Workshop</option>
              <option value="conference">Conference</option>
              <option value="exhibition">Exhibition</option>
              <option value="sports">Sports</option>
              <option value="other">Other</option>
            </select>

            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              style={{
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
                background: '#ffffff',
              }}
            >
              <option value="">All Statuses (Upcoming & Live)</option>
              <option value="live">🔴 Live Now</option>
              <option value="published">Upcoming</option>
              <option value="completed">Past Events</option>
            </select>

            <select
              value={priceFilter}
              onChange={(e) => {
                setPriceFilter(e.target.value);
                setPage(1);
              }}
              style={{
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
                background: '#ffffff',
              }}
            >
              <option value="all">All Pricing</option>
              <option value="free">✨ Free Events</option>
              <option value="paid">🎟️ Paid Events</option>
            </select>

            <button type="submit" className="btn btn-primary btn-sm">
              Search
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleResetFilters}
            >
              Reset
            </button>
          </div>

          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center', fontSize: '0.85rem' }}>
            {user?.college && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={myCollegeOnly}
                  onChange={(e) => {
                    setMyCollegeOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                <span>🏛️ My College Events Only ({user.college.name})</span>
              </label>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#64748b' }}>
              <span>From:</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
              />
              <span>To:</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
              />
            </div>
          </div>
        </form>
      </div>

      {/* Events Grid */}
      {loading ? (
        <SkeletonLoader count={6} type="card" />
      ) : events.length === 0 ? (
        <EmptyState
          icon="🎪"
          title="No events match your criteria"
          description={
            search || eventType || myCollegeOnly
              ? 'Try widening your filters or clearing search terms.'
              : 'There are no active events published at this time.'
          }
          action={
            (search || eventType || myCollegeOnly) ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleResetFilters}
              >
                Clear All Filters
              </button>
            ) : null
          }
        />
      ) : (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
              gap: '1.25rem',
            }}
          >
            {events.map((ev) => {
              const venueName = typeof ev.venue === 'object' ? ev.venue?.name : ev.venue;
              const startDateFormatted = ev.startDate
                ? new Date(ev.startDate).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })
                : 'Date TBA';

              return (
                <div
                  key={ev._id}
                  style={{
                    background: 'var(--color-surface, #ffffff)',
                    borderRadius: 'var(--radius-md, 12px)',
                    border: '1px solid var(--color-border, #e2e8f0)',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    boxShadow: 'var(--shadow-sm, 0 1px 2px rgba(0,0,0,0.05))',
                    transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                  }}
                >
                  {/* Banner */}
                  {ev.bannerUrl ? (
                    <div style={{ height: '140px', overflow: 'hidden', background: '#0f172a' }}>
                      <img
                        src={ev.bannerUrl}
                        alt={`${ev.name} banner`}
                        loading="lazy"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    </div>
                  ) : (
                    <div
                      style={{
                        height: '110px',
                        background: 'linear-gradient(135deg, #1e293b 0%, #3b82f6 100%)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'rgba(255, 255, 255, 0.4)',
                        fontSize: '2.5rem',
                      }}
                    >
                      🎪
                    </div>
                  )}

                  <div style={{ padding: '1.25rem', flex: 1, display: 'flex', flexDirection: 'column' }}>
                    {/* Badges */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '4px' }}>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                        {ev.isOfflinePack && (
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              background: '#fef3c7',
                              color: '#b45309',
                              padding: '1px 6px',
                              borderRadius: '4px',
                            }}
                          >
                            ⚡ Offline
                          </span>
                        )}
                        <StatusBadge status={ev.status} />
                        <StatusBadge status={ev.visibility} />
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: '6px',
                            background: ev.isPaid && ev.price > 0 ? '#ede9fe' : '#ecfdf5',
                            color: ev.isPaid && ev.price > 0 ? '#6d28d9' : '#047857',
                            border: `1px solid ${ev.isPaid && ev.price > 0 ? '#ddd6fe' : '#a7f3d0'}`,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          {ev.isPaid && ev.price > 0 ? `🎟️ ${ev.price} ${ev.currency || 'USD'}` : '✨ FREE RSVP'}
                        </span>
                      </div>
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                        {ev.eventType || 'Event'}
                      </span>
                    </div>

                    {/* Title & Tagline */}
                    <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.35rem' }}>
                      <Link to={`/events/${ev._id}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                        {ev.name}
                      </Link>
                    </h2>

                    {ev.tagline && (
                      <p
                        style={{
                          fontSize: '0.85rem',
                          color: '#475569',
                          marginBottom: '0.75rem',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {ev.tagline}
                      </p>
                    )}

                    <div style={{ marginTop: 'auto', paddingTop: '0.75rem', borderTop: '1px solid #f1f5f9', fontSize: '0.8rem', color: '#64748b', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      <div>📅 {startDateFormatted}</div>
                      <div>📍 {venueName || 'Venue TBD'}</div>
                      {ev.college?.name && <div>🏛️ {ev.college.name}</div>}
                    </div>
                  </div>

                  {/* Proper RSVP & Registration Action Bar */}
                  <div
                    style={{
                      padding: '0.75rem 1.25rem',
                      background: '#f8fafc',
                      borderTop: '1px solid #e2e8f0',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.5rem',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>
                      {ev.registration?.mode === 'none'
                        ? 'Open Entry'
                        : ev.registration?.mode === 'external'
                        ? 'External Link'
                        : ev.isRegistered
                        ? '✅ Registered'
                        : ev.isPaid && ev.price > 0
                        ? `Ticket: ${ev.price} ${ev.currency || 'USD'}`
                        : 'Free Admission'}
                    </span>

                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      {ev.isRegistered ? (
                        <Link
                          to="/my-tickets"
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: '0.75rem', padding: '4px 8px', color: '#047857', borderColor: '#a7f3d0' }}
                        >
                          ✓ My Pass
                        </Link>
                      ) : ev.registration?.mode === 'internal' && (!ev.isPaid || ev.price === 0) ? (
                        <button
                          type="button"
                          onClick={(e) => handleQuickRsvp(e, ev)}
                          disabled={quickRsvpId === ev._id}
                          className="btn btn-primary btn-sm"
                          style={{
                            fontSize: '0.75rem',
                            padding: '4px 10px',
                            background: '#059669',
                            borderColor: '#059669',
                          }}
                        >
                          {quickRsvpId === ev._id ? 'RSVPing...' : '⚡ Quick RSVP'}
                        </button>
                      ) : ev.registration?.mode === 'internal' && ev.isPaid && ev.price > 0 ? (
                        <Link
                          to={`/events/${ev._id}`}
                          className="btn btn-primary btn-sm"
                          style={{
                            fontSize: '0.75rem',
                            padding: '4px 10px',
                            background: '#4f46e5',
                            borderColor: '#4f46e5',
                          }}
                        >
                          Get Ticket (${ev.price})
                        </Link>
                      ) : null}

                      <Link to={`/events/${ev._id}`} className="btn btn-secondary btn-sm" style={{ fontSize: '0.75rem', padding: '4px 8px' }}>
                        Details →
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {!isOfflineView && (
            <Pagination
              currentPage={page}
              totalPages={pagination.pages || 1}
              totalItems={pagination.total}
              onPageChange={(p) => setPage(p)}
            />
          )}
        </>
      )}
    </div>
  );
}
