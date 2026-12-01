import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Search, Clock, MapPin, LayoutGrid, List as ListIcon } from 'lucide-react';
import api from '../lib/api';
import { formatMoney } from '../lib/currency';
import { getAllEventPacks } from '../lib/db';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useSocket } from '../context/SocketContext';
import MonthHeader from '../ui/MonthHeader';
import EmptyTicket from '../ui/EmptyTicket';
import Skeleton from '../ui/Skeleton';
import Pill, { typeVariant } from '../ui/Pill';
import Button from '../ui/Button';
import EventCard from '../ui/EventCard';
import CategoryChip from '../ui/CategoryChip';
import Pagination from '../organizer/components/Pagination';
import { features } from '../config/features';
import styles from './EventsPage.module.css';

export default function EventsPage() {
  const isOnline = useOnlineStatus();
  const { user } = useAuth();
  const toast = useToast();
  const socketCtx = useSocket();
  const socket = socketCtx?.socket;

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isOfflineView, setIsOfflineView] = useState(false);
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'

  // User's real ticket for right rail (rendered ONLY when user has a real ticket)
  const [userTicket, setUserTicket] = useState(null);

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

  useEffect(() => {
    document.title = 'Discover Events — EventOS';
  }, []);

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
        limit: '16',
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
        setEvents([]);
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, eventType, status, priceFilter, myCollegeOnly, fromDate, toDate, isOnline, user?.college]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  // Fetch user's real registrations for the rail pass card
  useEffect(() => {
    if (!user) {
      setUserTicket(null);
      return;
    }
    try {
      const req = api.get('/me/registrations');
      if (req && typeof req.then === 'function') {
        req
          .then((res) => {
            if (res?.data?.success && res.data.data?.length > 0) {
              setUserTicket(res.data.data[0]);
            } else {
              setUserTicket(null);
            }
          })
          .catch(() => {
            setUserTicket(null);
          });
      }
    } catch {
      setUserTicket(null);
    }
  }, [user]);

  // Live WebSocket updates
  useEffect(() => {
    if (!socket) return;
    const handleUpdate = () => {
      fetchEvents();
    };
    socket.on('event:updated', handleUpdate);
    socket.on('event:status', handleUpdate);
    return () => {
      socket.off('event:updated', handleUpdate);
      socket.off('event:status', handleUpdate);
    };
  }, [socket, fetchEvents]);

  const handleQuickRsvp = async (e, ev) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      toast.show('Please sign in to register for events', 'info');
      return;
    }
    if (ev.isRegistered) {
      return;
    }

    setQuickRsvpId(ev._id);
    try {
      const res = await api.post(`/events/${ev._id}/register`, {
        registrationData: {},
      });
      if (res.data?.success) {
        toast.show('Registered successfully. Ticket ready on your phone.', 'success');
        setEvents((prev) =>
          prev.map((item) =>
            item._id === ev._id
              ? { ...item, isRegistered: true, registrationId: res.data.data?._id }
              : item
          )
        );
        setUserTicket(res.data.data);
      } else {
        toast.show(res.data?.message || 'Could not complete registration', 'error');
      }
    } catch (err) {
      toast.show(err.response?.data?.message || 'Registration failed', 'error');
    } finally {
      setQuickRsvpId(null);
    }
  };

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
    setMyCollegeOnly(false);
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  // Group events by Month for calendar grouping
  const eventsByMonth = useMemo(() => {
    return events.reduce((acc, ev) => {
      const date = ev.startDate ? new Date(ev.startDate) : new Date();
      const monthKey = date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      if (!acc[monthKey]) acc[monthKey] = [];
      acc[monthKey].push(ev);
      return acc;
    }, {});
  }, [events]);

  const activeCategory = eventType || 'all';

  return (
    <main className={styles.wrap}>
      {/* 34px Page Heading */}
      <div className={styles.hd}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
          {features.offline && isOfflineView && <Pill variant="neutral">Offline Mode</Pill>}
        </div>
        <h1>Find events</h1>
        <p>Conferences, workshops, hackathons and gatherings, with tickets on your phone.</p>
      </div>

      {/* Filter Bar */}
      <form onSubmit={handleSearchSubmit} className={styles.filters} aria-label="Event filters">
        <input
          type="text"
          aria-label="Search events"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search events, topics or venues..."
          className={styles.search}
        />

        <select
          aria-label="Filter by event type"
          value={eventType}
          onChange={(e) => {
            setEventType(e.target.value);
            setPage(1);
          }}
          className={styles.sel}
        >
          <option value="">All event types</option>
          <option value="conference">Conferences</option>
          <option value="workshop">Workshops</option>
          <option value="hackathon">Hackathons</option>
          <option value="concert">Concerts</option>
          <option value="fest">Festivals</option>
          <option value="sports">Sports</option>
          <option value="other">Other</option>
        </select>

        <select
          aria-label="Filter by admission type"
          value={priceFilter}
          onChange={(e) => {
            setPriceFilter(e.target.value);
            setPage(1);
          }}
          className={styles.sel}
        >
          <option value="all">All pricing</option>
          <option value="free">Free admission</option>
          <option value="paid">Paid passes</option>
        </select>

        <button type="submit" className="btn p">
          Search
        </button>

        {(search || eventType || status || priceFilter !== 'all' || myCollegeOnly) && (
          <button type="button" className="btn" onClick={handleResetFilters}>
            Reset
          </button>
        )}
      </form>

      {/* Category Filter Chips */}
      <div className={styles.chips}>
        <CategoryChip
          category="all"
          active={activeCategory === 'all'}
          onClick={() => {
            setEventType('');
            setPage(1);
          }}
        />
        <CategoryChip
          category="conference"
          active={activeCategory === 'conference'}
          onClick={() => {
            setEventType(eventType === 'conference' ? '' : 'conference');
            setPage(1);
          }}
        />
        <CategoryChip
          category="workshop"
          active={activeCategory === 'workshop'}
          onClick={() => {
            setEventType(eventType === 'workshop' ? '' : 'workshop');
            setPage(1);
          }}
        />
        <CategoryChip
          category="hackathon"
          active={activeCategory === 'hackathon'}
          onClick={() => {
            setEventType(eventType === 'hackathon' ? '' : 'hackathon');
            setPage(1);
          }}
        />
        <CategoryChip
          category="concert"
          active={activeCategory === 'concert'}
          onClick={() => {
            setEventType(eventType === 'concert' ? '' : 'concert');
            setPage(1);
          }}
        />
        <CategoryChip
          category="festival"
          active={activeCategory === 'fest' || activeCategory === 'festival'}
          onClick={() => {
            setEventType(eventType === 'fest' ? '' : 'fest');
            setPage(1);
          }}
        />
        <CategoryChip
          category="sports"
          active={activeCategory === 'sports'}
          onClick={() => {
            setEventType(eventType === 'sports' ? '' : 'sports');
            setPage(1);
          }}
        />

        {user?.college && (
          <label className={styles.collegeToggle}>
            <input
              type="checkbox"
              aria-label="My College Events Only"
              checked={myCollegeOnly}
              onChange={(e) => {
                setMyCollegeOnly(e.target.checked);
                setPage(1);
              }}
            />
            <span>My organization only ({user.college.name})</span>
          </label>
        )}
      </div>

      {/* View Switcher Controls */}
      <div className={styles.viewRow}>
        <span className={styles.eventCount}>
          {events.length} {events.length === 1 ? 'event' : 'events'}
        </span>
        <div className={styles.viewToggleGroup} role="group" aria-label="View mode">
          <button
            type="button"
            className={`${styles.viewBtn} ${viewMode === 'grid' ? styles.viewBtnActive : ''}`}
            onClick={() => setViewMode('grid')}
            aria-label="Cards grid view"
          >
            <LayoutGrid size={15} aria-hidden="true" />
            <span>Cards</span>
          </button>
          <button
            type="button"
            className={`${styles.viewBtn} ${viewMode === 'list' ? styles.viewBtnActive : ''}`}
            onClick={() => setViewMode('list')}
            aria-label="Ruled list view"
          >
            <ListIcon size={15} aria-hidden="true" />
            <span>List</span>
          </button>
        </div>
      </div>

      {/* Main Content: Events + Optional Real Ticket Pass Rail */}
      <div className={userTicket ? styles.twoColLayout : styles.fullLayout}>
        <div className={styles.feed}>
          {loading ? (
            <Skeleton type="card" count={4} />
          ) : events.length === 0 ? (
            <EmptyTicket
              title="No events yet."
              description="No events match your criteria. Try widening your filters or clearing search terms."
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
          ) : viewMode === 'grid' ? (
            /* Poster Grid View grouped by month */
            Object.entries(eventsByMonth).map(([month, monthEvents]) => (
              <div key={month} className={styles.monthSection}>
                <MonthHeader month={month} count={monthEvents.length} />
                <div className={styles.grid4}>
                  {monthEvents.map((ev, idx) => {
                    const d = ev.startDate ? new Date(ev.startDate) : null;
                    const day = d ? String(d.getDate()).padStart(2, '0') : '--';
                    const weekday = d ? d.toLocaleDateString(undefined, { weekday: 'long' }) : '';
                    const venueName = typeof ev.venue === 'object' ? ev.venue?.name : ev.venue;
                    const timeFormatted = d ? d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '';

                    return (
                      <EventCard
                        key={ev._id}
                        to={`/events/${ev._id}`}
                        category={ev.eventType}
                        day={day}
                        weekday={weekday}
                        title={ev.name}
                        time={timeFormatted ? `${timeFormatted} IST` : ''}
                        venue={venueName}
                        coverUrl={ev.coverImage || null}
                        index={idx}
                        pill={
                          ev.isRegistered ? (
                            <Pill variant="in">Registered</Pill>
                          ) : ev.status === 'live' ? (
                            <Pill variant="live">Live now</Pill>
                          ) : ev.isPaid && ev.price > 0 ? (
                            <Pill variant="neutral">{formatMoney(ev.price, ev.currency)}</Pill>
                          ) : (
                            <Pill variant="in">Free</Pill>
                          )
                        }
                      />
                    );
                  })}
                </div>
              </div>
            ))
          ) : (
            /* Ruled List View grouped by month */
            Object.entries(eventsByMonth).map(([month, monthEvents]) => (
              <div key={month} className={styles.monthSection}>
                <MonthHeader month={month} count={monthEvents.length} />
                <ul className="ruled" style={{ marginTop: '16px' }}>
                  {monthEvents.map((ev) => {
                    const d = ev.startDate ? new Date(ev.startDate) : null;
                    const day = d ? String(d.getDate()).padStart(2, '0') : '--';
                    const weekday = d ? d.toLocaleDateString(undefined, { weekday: 'short' }).toUpperCase() : '';
                    const venueName = typeof ev.venue === 'object' ? ev.venue?.name : ev.venue;
                    const timeFormatted = d ? d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '';

                    return (
                      <li key={ev._id}>
                        <div className="fig">
                          {day}
                          <small>{weekday}</small>
                        </div>
                        <div>
                          <div className="nm">
                            <Link to={`/events/${ev._id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                              {ev.name}
                            </Link>
                          </div>
                          <div className="dt">
                            {timeFormatted && <span>{timeFormatted} IST</span>}
                            {venueName && <span style={{ marginLeft: '12px' }}>{venueName}</span>}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          {ev.isRegistered ? (
                            <Pill variant="in">Registered</Pill>
                          ) : (
                            <Pill variant={ev.isPaid && ev.price > 0 ? 'neutral' : 'in'}>
                              {ev.isPaid && ev.price > 0 ? formatMoney(ev.price, ev.currency) : 'Free'}
                            </Pill>
                          )}
                          <Link to={`/events/${ev._id}`} className="btn">
                            {ev.isRegistered ? 'View pass' : 'Register'}
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}

          {!isOfflineView && pagination.pages > 1 && (
            <div style={{ marginTop: '32px' }}>
              <Pagination
                currentPage={page}
                totalPages={pagination.pages || 1}
                totalItems={pagination.total}
                onPageChange={(p) => setPage(p)}
              />
            </div>
          )}
        </div>

        {/* Right Rail Pass Card: RENDERED ONLY WHEN USER HAS A REAL TICKET */}
        {userTicket && (
          <aside className={styles.sideRail} aria-label="Your event pass">
            <div className={styles.passWell}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <span style={{ fontWeight: 600, fontSize: '14px' }}>Your Pass</span>
                <Pill variant="in">Active ticket</Pill>
              </div>

              <div style={{ padding: '16px', background: '#FFFFFF', border: '2px solid var(--ink)', borderRadius: '12px' }}>
                <div style={{ fontWeight: 800, fontSize: '15px', color: 'var(--ink)' }}>
                  {userTicket.event?.name || 'Registered Event'}
                </div>
                <div style={{ fontSize: '13px', color: 'var(--muted)', marginTop: '4px' }}>
                  {userTicket.event?.venue?.name || 'Main Venue'}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--rule)' }}>
                  <span style={{ fontSize: '12px', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                    {userTicket.ticketCode || String(userTicket._id || '').slice(-8).toUpperCase()}
                  </span>
                  <span style={{ fontSize: '12px', color: 'var(--accent)', fontWeight: 700 }}>Valid</span>
                </div>
              </div>

              <div style={{ marginTop: '16px' }}>
                <Link to="/my-tickets" className="btn block">
                  Open full ticket
                </Link>
              </div>
            </div>
          </aside>
        )}
      </div>
    </main>
  );
}
