import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import StatusBadge from '../components/StatusBadge';
import EmptyState from '../components/EmptyState';
import SkeletonLoader from '../components/SkeletonLoader';
import Pagination from '../components/Pagination';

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
        if (mounted && res.data.success) {
          setEvents(res.data.data);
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
      if (!matchName && !matchTagline && !matchVenue) return false;
    }
    return true;
  });

  const totalPages = Math.ceil(filteredEvents.length / itemsPerPage);
  const paginatedEvents = filteredEvents.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '1.5rem 1rem 4rem' }}>
      {/* Top Banner / Welcome */}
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
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--color-text-primary, #0f172a)' }}>
            Organizer Dashboard
          </h1>
          <p style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary, #64748b)', marginTop: '2px' }}>
            Manage campus events, schedules, attendee registrations, and operations.
          </p>
        </div>

        <Link to="/organizer/events/new" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <span>➕</span>
          <span>Create New Event</span>
        </Link>
      </div>

      {/* Onboarding Checklist for Event Organizers */}
      <div
        style={{
          background: 'linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%)',
          border: '1px solid #c7d2fe',
          borderRadius: 'var(--radius-md, 12px)',
          padding: '1.25rem 1.5rem',
          marginBottom: '2rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <div style={{ fontWeight: 700, color: '#312e81', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>🚀</span>
            <span>Organizer Launchpad Checklist</span>
          </div>
          <span style={{ fontSize: '0.8rem', color: '#4338ca', fontWeight: 600 }}>
            {events.length > 0 ? `${events.length} Event(s) Active` : 'Getting Started'}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
          <div style={{ background: '#ffffff', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
              1. Affiliation & Identity
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
              {organizerUser?.college ? `Affiliated with ${organizerUser.college.name}` : 'Independent Host Account'}
            </div>
          </div>

          <div style={{ background: '#ffffff', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
              2. Event Wizard
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
              Create event draft with dates, venue coordinates, and registration rules.
            </div>
          </div>

          <div style={{ background: '#ffffff', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
              3. Custom Registration
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
              Collect custom participant answers (T-shirt, diet, GitHub) & enable waitlist.
            </div>
          </div>

          <div style={{ background: '#ffffff', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
              4. Offline Gates
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
              Publish event to sign pack and verify attendee QR entry tickets offline.
            </div>
          </div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.75rem',
          alignItems: 'center',
          background: 'var(--color-surface, #ffffff)',
          padding: '1rem',
          borderRadius: 'var(--radius-md, 12px)',
          border: '1px solid var(--color-border, #e2e8f0)',
          marginBottom: '1.5rem',
          boxShadow: '0 1px 2px rgba(0,0,0,0.02)',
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
            placeholder="🔍 Search events by name or venue..."
            style={{
              width: '100%',
              padding: '0.5rem 0.875rem',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              fontSize: '0.875rem',
              outline: 'none',
            }}
          />
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter by Status"
            style={{
              padding: '0.5rem 0.75rem',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              fontSize: '0.85rem',
              background: '#ffffff',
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
              padding: '0.5rem 0.75rem',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              fontSize: '0.85rem',
              background: '#ffffff',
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
          icon="📅"
          title={search || statusFilter !== 'all' ? 'No matching events found' : 'No events created yet'}
          description={
            search || statusFilter !== 'all'
              ? 'Try adjusting your search criteria or resetting filters.'
              : 'Create your first college fest, hackathon, or workshop using our step-by-step wizard.'
          }
          action={
            !search && statusFilter === 'all' ? (
              <Link to="/organizer/events/new" className="btn btn-primary btn-sm">
                Create Event Now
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
              gap: '1.25rem',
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
                <div
                  key={ev._id}
                  style={{
                    background: 'var(--color-surface, #ffffff)',
                    borderRadius: 'var(--radius-md, 12px)',
                    border: '1px solid var(--color-border, #e2e8f0)',
                    padding: '1.25rem',
                    boxShadow: 'var(--shadow-sm, 0 1px 2px 0 rgba(0, 0, 0, 0.05))',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                  }}
                >
                  <div>
                    {/* Status & Visibility Row */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: '0.75rem',
                      }}
                    >
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <StatusBadge status={ev.status} />
                        <StatusBadge status={ev.visibility} />
                      </div>
                      <span
                        style={{
                          fontSize: '0.75rem',
                          textTransform: 'uppercase',
                          fontWeight: 700,
                          color: '#64748b',
                          letterSpacing: '0.04em',
                        }}
                      >
                        {ev.eventType || 'Event'}
                      </span>
                    </div>

                    {/* Title & Tagline */}
                    <h2
                      style={{
                        fontSize: '1.1rem',
                        fontWeight: 700,
                        color: 'var(--color-text-primary, #0f172a)',
                        marginBottom: '0.35rem',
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
                          fontSize: '0.85rem',
                          color: 'var(--color-text-secondary, #475569)',
                          marginBottom: '0.75rem',
                          lineHeight: 1.4,
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {ev.tagline}
                      </p>
                    )}

                    {/* Metadata Specs */}
                    <div
                      style={{
                        fontSize: '0.8rem',
                        color: 'var(--color-text-secondary, #64748b)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                        marginBottom: '1rem',
                      }}
                    >
                      <div>📅 {startDateFormatted}</div>
                      <div>📍 {venueName || 'Venue TBD'}</div>
                      {ev.college?.name && <div>🏛️ {ev.college.name}</div>}
                    </div>
                  </div>

                  {/* Actions Bar */}
                  <div
                    style={{
                      borderTop: '1px solid var(--color-border, #f1f5f9)',
                      paddingTop: '0.75rem',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                      Pack v{ev.packVersion || 1}
                    </span>

                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => navigate(`/organizer/events/${ev._id}/venue`)}
                        style={{ fontSize: '0.75rem', padding: '4px 8px' }}
                        title="Open Interactive Campus Map & Walkway Editor"
                      >
                        🗺️ Map
                      </button>
                      <Link
                        to={`/events/${ev._id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: '0.75rem', padding: '4px 8px' }}
                      >
                        View ↗
                      </Link>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => navigate(`/organizer/events/${ev._id}`)}
                        style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                      >
                        Workspace →
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredEvents.length}
            onPageChange={(page) => setCurrentPage(page)}
          />
        </>
      )}
    </div>
  );
}

