import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search, Calendar, MapPin, Users, ChevronRight, Layers } from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import StatusBadge from '../components/StatusBadge';
import EmptyState from '../components/EmptyState';
import SkeletonLoader from '../components/SkeletonLoader';
import Pagination from '../components/Pagination';
import Button from '../../ui/Button';
import Pill from '../../ui/Pill';

export default function DashboardPage() {
  const { organizerUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 9;

  useEffect(() => {
    let mounted = true;
    const fetchEvents = async () => {
      setLoading(true);
      try {
        const res = await api.get('/organizer/events');
        if (mounted && res.data?.success) {
          setEvents(res.data.data || []);
        }
      } catch (err) {
        if (mounted) {
          toast.error(err.response?.data?.message || 'Failed to load managed events');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchEvents();
    return () => {
      mounted = false;
    };
  }, []);

  // Filter events client-side
  const filteredEvents = events.filter((ev) => {
    if (statusFilter !== 'all' && ev.status !== statusFilter) return false;
    if (typeFilter !== 'all' && ev.eventType !== typeFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const matchName = ev.name?.toLowerCase().includes(q);
      const matchTagline = ev.tagline?.toLowerCase().includes(q);
      const matchVenue = (ev.venue?.name || ev.venue || '').toLowerCase().includes(q);
      return matchName || matchTagline || matchVenue;
    }
    return true;
  });

  // Calculate pagination
  const totalPages = Math.ceil(filteredEvents.length / itemsPerPage);
  const paginatedEvents = filteredEvents.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <div style={{ maxWidth: '1280px', margin: '0 auto', padding: 'var(--space-6) var(--space-4) 4rem' }}>
      {/* Top Header */}
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: 'var(--space-6)',
        }}
      >
        <div>
          <h1 style={{ fontSize: 'var(--text-2xl)', fontWeight: 700, margin: 0, color: 'var(--color-ink)' }}>
            Organizer Dashboard
          </h1>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', margin: '4px 0 0' }}>
            Manage campus events, schedules, attendee registrations, and operations.
          </p>
        </div>

        <Link to="/organizer/events/new" style={{ textDecoration: 'none' }}>
          <Button variant="primary" size="md">
            <Plus size={14} style={{ marginRight: '6px' }} />
            Create New Event
          </Button>
        </Link>
      </header>

      {/* Onboarding Checklist for Event Organizers */}
      <section
        style={{
          background: 'var(--color-paper-2)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-sm)',
          padding: 'var(--space-4) var(--space-6)',
          marginBottom: 'var(--space-6)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
          <div style={{ fontWeight: 700, color: 'var(--color-ink)', fontSize: 'var(--text-sm)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Layers size={16} style={{ color: 'var(--color-accent)' }} />
            <span>Organizer Launchpad Checklist</span>
          </div>
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', fontWeight: 600 }}>
            {events.length > 0 ? `${events.length} Event(s) Active` : 'Getting Started'}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-3)' }}>
          <div style={{ background: 'var(--color-paper)', padding: 'var(--space-3)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}>
            <div style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-ink)', marginBottom: '2px' }}>
              1. Affiliation & Identity
            </div>
            <div style={{ fontSize: '11px', color: 'var(--color-muted)' }}>
              {organizerUser?.college ? `Affiliated with ${organizerUser.college.name}` : 'Independent Host Account'}
            </div>
          </div>

          <div style={{ background: 'var(--color-paper)', padding: 'var(--space-3)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}>
            <div style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-ink)', marginBottom: '2px' }}>
              2. Event Wizard
            </div>
            <div style={{ fontSize: '11px', color: 'var(--color-muted)' }}>
              Create event draft with dates, venue coordinates, and registration rules.
            </div>
          </div>

          <div style={{ background: 'var(--color-paper)', padding: 'var(--space-3)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}>
            <div style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-ink)', marginBottom: '2px' }}>
              3. Custom Registration
            </div>
            <div style={{ fontSize: '11px', color: 'var(--color-muted)' }}>
              Collect custom participant answers & enable waitlist.
            </div>
          </div>

          <div style={{ background: 'var(--color-paper)', padding: 'var(--space-3)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}>
            <div style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-ink)', marginBottom: '2px' }}>
              4. Offline Gates
            </div>
            <div style={{ fontSize: '11px', color: 'var(--color-muted)' }}>
              Publish event to sign pack and verify attendee QR entry tickets offline.
            </div>
          </div>
        </div>
      </section>

      {/* Search & Filter Toolbar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 'var(--space-3)',
          alignItems: 'center',
          background: 'var(--color-paper)',
          padding: 'var(--space-3)',
          borderRadius: 'var(--radius-sm)',
          border: '1px solid var(--color-border)',
          marginBottom: 'var(--space-6)',
        }}
      >
        <div style={{ flex: '1 1 250px', position: 'relative' }}>
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search events by name or venue..."
            style={{
              width: '100%',
              padding: '6px 10px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--color-border)',
              fontSize: 'var(--text-xs)',
              background: 'var(--color-paper-2)',
              color: 'var(--color-ink)',
              outline: 'none',
            }}
          />
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter by Status"
            style={{
              padding: '6px 10px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--color-border)',
              fontSize: 'var(--text-xs)',
              background: 'var(--color-paper)',
              color: 'var(--color-ink)',
            }}
          >
            <option value="all">All Statuses</option>
            <option value="draft">Drafts Only</option>
            <option value="published">Published</option>
            <option value="live">Live Now</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter by Type"
            style={{
              padding: '6px 10px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--color-border)',
              fontSize: 'var(--text-xs)',
              background: 'var(--color-paper)',
              color: 'var(--color-ink)',
            }}
          >
            <option value="all">All Event Types</option>
            <option value="fest">College Fest</option>
            <option value="hackathon">Hackathon</option>
            <option value="workshop">Workshop</option>
            <option value="conference">Conference</option>
            <option value="exhibition">Exhibition</option>
            <option value="sports">Sports</option>
            <option value="other">Other</option>
          </select>
        </div>
      </div>

      {/* Event Cards Grid / Loading / Empty */}
      {loading ? (
        <SkeletonLoader count={6} type="card" />
      ) : filteredEvents.length === 0 ? (
        <EmptyState
          title={search || statusFilter !== 'all' ? 'No matching events found' : 'No events created yet'}
          description={
            search || statusFilter !== 'all'
              ? 'Try adjusting your search criteria or resetting filters.'
              : 'Create your first college fest, hackathon, or workshop using our step-by-step wizard.'
          }
          action={
            !search && statusFilter === 'all' ? (
              <Link to="/organizer/events/new" style={{ textDecoration: 'none' }}>
                <Button variant="primary" size="sm">Create Event Now</Button>
              </Link>
            ) : null
          }
        />
      ) : (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
              gap: 'var(--space-4)',
            }}
          >
            {paginatedEvents.map((ev) => {
              const venueName = typeof ev.venue === 'object' ? ev.venue?.name : ev.venue;
              const startDateFormatted = ev.startDate
                ? new Date(ev.startDate).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })
                : 'Date not set';

              return (
                <article
                  key={ev._id}
                  style={{
                    background: 'var(--color-paper)',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--color-border)',
                    padding: 'var(--space-4)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    {/* Status & Visibility Row */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 'var(--space-2)',
                      }}
                    >
                      <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                        <StatusBadge status={ev.status} />
                        <StatusBadge status={ev.visibility} />
                      </div>
                      <span
                        style={{
                          fontSize: '10px',
                          textTransform: 'uppercase',
                          fontWeight: 700,
                          color: 'var(--color-muted)',
                          fontFamily: 'var(--font-mono)',
                        }}
                      >
                        {ev.eventType || 'Event'}
                      </span>
                    </div>

                    {/* Title & Tagline */}
                    <h2
                      style={{
                        fontSize: 'var(--text-base)',
                        fontWeight: 700,
                        color: 'var(--color-ink)',
                        margin: '0 0 var(--space-1)',
                        lineHeight: 1.3,
                      }}
                    >
                      <Link
                        to={`/organizer/events/${ev._id}`}
                        style={{ color: 'inherit', textDecoration: 'none' }}
                      >
                        {ev.name}
                      </Link>
                    </h2>

                    {ev.tagline && (
                      <p
                        style={{
                          fontSize: 'var(--text-xs)',
                          color: 'var(--color-ink-2)',
                          margin: '0 0 var(--space-3)',
                          lineHeight: 1.4,
                        }}
                      >
                        {ev.tagline}
                      </p>
                    )}

                    {/* Meta: Dates, Venue, Capacity */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: 'var(--text-xs)', color: 'var(--color-muted)', margin: 'var(--space-3) 0' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Calendar size={13} />
                        <span>{startDateFormatted}</span>
                      </div>
                      {venueName && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <MapPin size={13} />
                          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{venueName}</span>
                        </div>
                      )}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Users size={13} />
                        <span>{ev.registrationCount ?? 0} registered • {ev.capacity || 'Unlimited'} capacity</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions Row */}
                  <div
                    style={{
                      borderTop: '1px solid var(--color-border)',
                      paddingTop: 'var(--space-3)',
                      marginTop: 'var(--space-2)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <Link
                      to={`/organizer/events/${ev._id}`}
                      style={{ textDecoration: 'none' }}
                    >
                      <Button variant="secondary" size="sm">
                        Manage Event Workspace
                      </Button>
                    </Link>

                    {ev.status === 'published' && (
                      <Link
                        to={`/events/${ev._id}`}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          fontSize: 'var(--text-xs)',
                          color: 'var(--color-muted)',
                          textDecoration: 'none',
                        }}
                      >
                        View Public Link
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredEvents.length}
            onPageChange={setCurrentPage}
          />
        </>
      )}
    </div>
  );
}
