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
import { StatFigures } from '../../ui/DashboardPieces';

export default function DashboardPage() {
  const { organizerUser, setOrganizerUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  const [confirming, setConfirming] = useState(false);
  async function confirmOrganizer() {
    setConfirming(true);
    try {
      const { data } = await api.post('/organizer/auth/verify-direct');
      localStorage.setItem('eventos_organizer_user', JSON.stringify(data.user));
      setOrganizerUser(data.user);
    } catch (err) {
      toast.error('Verification failed', err.response?.data?.message || 'Please try again.');
    } finally {
      setConfirming(false);
    }
  }

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 9;

  useEffect(() => {
    document.title = 'Organizer Dashboard — EventOS';
  }, []);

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
            Manage events, schedules, attendee registrations, and operations.
          </p>
        </div>

        <Link to="/organizer/events/new" style={{ textDecoration: 'none' }}>
          <Button variant="primary" size="md">
            <Plus size={14} style={{ marginRight: '6px' }} />
            Create New Event
          </Button>
        </Link>
      </header>

      {/* Real Count Figures with Motion Count-Up (§10.1 & §12) */}
      <StatFigures
        stats={[
          { label: 'Events managed', value: events.length },
          { label: 'Published / live', value: events.filter((e) => ['published', 'live'].includes(e.status)).length },
          { label: 'Drafts', value: events.filter((e) => e.status === 'draft').length },
        ]}
        style={{ marginBottom: '32px' }}
      />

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
            {organizerUser?.role === 'organizer' && (
              organizerUser.organizerConfirmed || organizerUser.emailVerifiedAt
                ? <Pill variant="in">Organizer verified</Pill>
                : <Button size="sm" variant="secondary" onClick={confirmOrganizer} loading={confirming}>Verify directly</Button>
            )}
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
          background: '#ffffff',
          padding: '16px',
          borderRadius: '20px',
          border: '2px solid var(--ink, #0F0F10)',
          boxShadow: '4px 4px 0 var(--ink, #0F0F10)',
          marginBottom: '32px',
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
              padding: '10px 14px',
              borderRadius: '12px',
              border: '2px solid var(--ink, #0F0F10)',
              fontSize: '14px',
              fontWeight: 500,
              background: '#ffffff',
              color: 'var(--ink, #0F0F10)',
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter by Status"
            style={{
              padding: '10px 14px',
              borderRadius: '12px',
              border: '2px solid var(--ink, #0F0F10)',
              fontSize: '14px',
              fontWeight: 600,
              background: '#ffffff',
              color: 'var(--ink, #0F0F10)',
              outline: 'none',
              boxSizing: 'border-box',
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
              padding: '10px 14px',
              borderRadius: '12px',
              border: '2px solid var(--ink, #0F0F10)',
              fontSize: '14px',
              fontWeight: 600,
              background: '#ffffff',
              color: 'var(--ink, #0F0F10)',
              outline: 'none',
              boxSizing: 'border-box',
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
              const d = ev.startDate ? new Date(ev.startDate) : null;
              const day = d ? String(d.getDate()).padStart(2, '0') : '--';
              const monthShort = d ? d.toLocaleDateString(undefined, { month: 'short' }).toUpperCase() : '';
              const catClass = `cat-${(ev.eventType || 'other').toLowerCase()}`;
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
                    background: '#ffffff',
                    borderRadius: '20px',
                    border: '2px solid var(--ink, #0F0F10)',
                    boxShadow: '4px 4px 0 var(--ink, #0F0F10)',
                    padding: '20px',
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
                        marginBottom: '12px',
                      }}
                    >
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <StatusBadge status={ev.status} />
                        <StatusBadge status={ev.visibility} />
                      </div>
                      <span
                        style={{
                          fontSize: '11px',
                          textTransform: 'uppercase',
                          fontWeight: 800,
                          color: 'var(--ink, #0F0F10)',
                          background: 'var(--paper-2, #F5F2EA)',
                          padding: '2px 8px',
                          borderRadius: '999px',
                          border: '1px solid var(--ink, #0F0F10)',
                          fontFamily: 'var(--font-mono)',
                        }}
                      >
                        {ev.eventType || 'Event'}
                      </span>
                    </div>

                    {/* 56px Poster Thumbnail + Title & Tagline */}
                    <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start', margin: '10px 0' }}>
                      <div
                        className={catClass}
                        style={{
                          width: '56px',
                          height: '56px',
                          borderRadius: '12px',
                          border: '2px solid var(--ink, #0F0F10)',
                          background: 'var(--pc, #FFC932)',
                          color: 'var(--fg, #0F0F10)',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          fontWeight: 800,
                          overflow: 'hidden',
                        }}
                      >
                        {ev.coverImage ? (
                          <img src={ev.coverImage} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          <>
                            <span style={{ fontSize: '20px', lineHeight: 1, letterSpacing: '-0.04em' }}>{day}</span>
                            <span style={{ fontSize: '10px', fontWeight: 600, marginTop: '2px', opacity: 0.85 }}>{monthShort}</span>
                          </>
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <h2
                          style={{
                            fontSize: 'var(--text-base)',
                            fontWeight: 700,
                            color: 'var(--color-ink)',
                            margin: 0,
                            lineHeight: 1.3,
                          }}
                        >
                          <Link
                            to={`/organizer/events/${ev._id}`}
                            style={{
                              color: 'inherit',
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              minHeight: '44px',
                            }}
                          >
                            {ev.name}
                          </Link>
                        </h2>
                        {ev.tagline && (
                          <p
                            style={{
                              fontSize: 'var(--text-xs)',
                              color: 'var(--color-ink-2)',
                              margin: '2px 0 0',
                              lineHeight: 1.4,
                            }}
                          >
                            {ev.tagline}
                          </p>
                        )}
                      </div>
                    </div>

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
                      borderTop: '2px solid var(--ink, #0F0F10)',
                      paddingTop: '16px',
                      marginTop: '14px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <Link
                      to={`/organizer/events/${ev._id}`}
                      style={{ textDecoration: 'none' }}
                    >
                      <Button variant="primary" size="sm">
                        Manage Event Workspace
                      </Button>
                    </Link>

                    {ev.status === 'published' && (
                      <Button
                        as="a"
                        href={`/events/${ev._id}`}
                        target="_blank"
                        rel="noreferrer"
                        variant="ghost"
                        size="sm"
                      >
                        Public view
                      </Button>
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
