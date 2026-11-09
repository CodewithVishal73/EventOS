import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../../lib/api';
import { useToast } from '../../../context/ToastContext';
import StatusBadge from '../../components/StatusBadge';
import ConfirmDialog from '../../components/ConfirmDialog';

export default function TabOverview({ event, permissions = [], userRole = '', onRefresh }) {
  const toast = useToast();
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);
  const [confirmUnpublishOpen, setConfirmUnpublishOpen] = useState(false);
  const [loadingAction, setLoadingAction] = useState(false);

  const canPublish = permissions.includes('event:publish') || userRole === 'admin';
  const isDraft = event.status === 'draft';
  const isPublished = event.status === 'published';

  const handlePublish = async () => {
    setLoadingAction(true);
    try {
      const res = await api.post(`/organizer/events/${event._id}/publish`);
      if (res.data.success) {
        toast.success('Event published! It is now visible to attendees.');
        setConfirmPublishOpen(false);
        onRefresh();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to publish event');
    } finally {
      setLoadingAction(false);
    }
  };

  const handleUnpublish = async () => {
    setLoadingAction(true);
    try {
      const res = await api.post(`/organizer/events/${event._id}/unpublish`);
      if (res.data.success) {
        toast.success('Event returned to draft status.');
        setConfirmUnpublishOpen(false);
        onRefresh();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to unpublish event');
    } finally {
      setLoadingAction(false);
    }
  };

  const venueName = typeof event.venue === 'object' ? event.venue?.name : event.venue;
  const venueAddress = typeof event.venue === 'object' ? event.venue?.address : '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Top Banner: Status & Quick Controls */}
      <div
        style={{
          background: 'var(--color-surface, #ffffff)',
          borderRadius: 'var(--radius-md, 12px)',
          border: '1px solid var(--color-border, #e2e8f0)',
          padding: '1.5rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#64748b' }}>Current Status:</span>
            <StatusBadge status={event.status} />
            <StatusBadge status={event.visibility} />
            <span
              style={{
                fontSize: '0.75rem',
                background: '#f1f5f9',
                color: '#475569',
                padding: '2px 8px',
                borderRadius: '4px',
                fontWeight: 600,
              }}
            >
              Offline Pack v{event.packVersion || 1}
            </span>
          </div>

          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a' }}>
            {event.name}
          </h2>
          {event.tagline && (
            <p style={{ fontSize: '0.9rem', color: '#475569', marginTop: '2px' }}>
              {event.tagline}
            </p>
          )}
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <Link
            to={`/organizer/events/${event._id}/venue`}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
          >
            🗺️ Map Editor
          </Link>

          <Link
            to={`/events/${event._id}`}
            target="_blank"
            rel="noreferrer"
            className="btn btn-secondary btn-sm"
          >
            Public View ↗
          </Link>

          {canPublish && isDraft && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setConfirmPublishOpen(true)}
              style={{ background: 'var(--color-success, #10b981)', borderColor: 'var(--color-success, #10b981)' }}
            >
              🚀 Publish Event
            </button>
          )}

          {canPublish && isPublished && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setConfirmUnpublishOpen(true)}
            >
              Revert to Draft
            </button>
          )}
        </div>
      </div>

      {/* Metrics & Operational Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '1rem',
        }}
      >
        <div
          style={{
            background: 'var(--color-surface, #ffffff)',
            borderRadius: 'var(--radius-md, 12px)',
            border: '1px solid var(--color-border, #e2e8f0)',
            padding: '1.25rem',
          }}
        >
          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b' }}>📅 SCHEDULE DATES</div>
          <div style={{ fontSize: '1.1rem', fontWeight: 700, marginTop: '4px', color: '#0f172a' }}>
            {event.startDate
              ? new Date(event.startDate).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })
              : 'Not set'}
          </div>
          <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
            Ends {event.endDate ? new Date(event.endDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'TBD'}
          </div>
        </div>

        <div
          style={{
            background: 'var(--color-surface, #ffffff)',
            borderRadius: 'var(--radius-md, 12px)',
            border: '1px solid var(--color-border, #e2e8f0)',
            padding: '1.25rem',
          }}
        >
          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b' }}>📍 VENUE & CAMPUS MAP</div>
          <div style={{ fontSize: '1.1rem', fontWeight: 700, marginTop: '4px', color: '#0f172a' }}>
            {venueName || 'Venue not configured'}
          </div>
          <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px', marginBottom: '6px' }}>
            {venueAddress || (event.venue?.lat ? `Pinned: ${event.venue.lat}, ${event.venue.lng}` : 'No address provided')}
          </div>
          <Link
            to={`/organizer/events/${event._id}/venue`}
            style={{ fontSize: '0.8rem', color: '#2563eb', fontWeight: 600 }}
          >
            🗺️ Edit Campus Map & Walkways →
          </Link>
        </div>

        <div
          style={{
            background: 'var(--color-surface, #ffffff)',
            borderRadius: 'var(--radius-md, 12px)',
            border: '1px solid var(--color-border, #e2e8f0)',
            padding: '1.25rem',
          }}
        >
          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b' }}>💰 TICKET & PRICING</div>
          <div style={{ fontSize: '1.1rem', fontWeight: 700, marginTop: '4px', color: (event.isPaid || event.registration?.isPaid) ? '#4338ca' : '#059669' }}>
            {(event.isPaid || event.registration?.isPaid)
              ? `$${event.price ?? event.registration?.price ?? 0} ${event.currency || event.registration?.currency || 'USD'}`
              : 'Free Admission'}
          </div>
          <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
            {(event.isPaid || event.registration?.isPaid)
              ? 'Paid passes via Master Stripe'
              : 'Free open RSVP registration'}
          </div>
        </div>

        <div
          style={{
            background: 'var(--color-surface, #ffffff)',
            borderRadius: 'var(--radius-md, 12px)',
            border: '1px solid var(--color-border, #e2e8f0)',
            padding: '1.25rem',
          }}
        >
          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b' }}>🎟️ REGISTRATION</div>
          <div style={{ fontSize: '1.1rem', fontWeight: 700, marginTop: '4px', color: '#0f172a', textTransform: 'capitalize' }}>
            {event.registration?.mode || 'internal'} Mode
          </div>
          <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
            Capacity: {event.registration?.maxAttendees || event.maxAttendees || 500} attendees
          </div>
        </div>

        <div
          style={{
            background: 'var(--color-surface, #ffffff)',
            borderRadius: 'var(--radius-md, 12px)',
            border: '1px solid var(--color-border, #e2e8f0)',
            padding: '1.25rem',
          }}
        >
          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b' }}>🛡️ YOUR EVENT ROLE</div>
          <div style={{ fontSize: '1.1rem', fontWeight: 700, marginTop: '4px', color: '#0f172a', textTransform: 'capitalize' }}>
            {userRole || 'Staff'}
          </div>
          <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
            {permissions.length} active management permissions
          </div>
        </div>
      </div>

      {/* Enabled Sections Summary */}
      <div
        style={{
          background: 'var(--color-surface, #ffffff)',
          borderRadius: 'var(--radius-md, 12px)',
          border: '1px solid var(--color-border, #e2e8f0)',
          padding: '1.5rem',
        }}
      >
        <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '0.75rem', color: '#0f172a' }}>
          Configured Operational Modules
        </h3>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {Object.entries(event.enabledSections || {}).map(([sec, enabled]) => (
            <span
              key={sec}
              style={{
                fontSize: '0.75rem',
                padding: '4px 10px',
                borderRadius: '6px',
                fontWeight: 600,
                background: enabled ? '#dcfce7' : '#f1f5f9',
                color: enabled ? '#15803d' : '#94a3b8',
                border: `1px solid ${enabled ? '#bbf7d0' : '#e2e8f0'}`,
                textTransform: 'capitalize',
              }}
            >
              {enabled ? '✓' : '✗'} {sec}
            </span>
          ))}
        </div>
      </div>

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        isOpen={confirmPublishOpen}
        title="Publish Event"
        message="Are you sure you want to publish this event? It will become visible according to your visibility rules (Public / College students) and eligible attendees can start registering."
        confirmText="Publish Event"
        confirmVariant="primary"
        loading={loadingAction}
        onConfirm={handlePublish}
        onCancel={() => setConfirmPublishOpen(false)}
      />

      <ConfirmDialog
        isOpen={confirmUnpublishOpen}
        title="Unpublish Event"
        message="Reverting to draft hides the event from public discovery and disables new registrations. Note: unpublishing is allowed only when no active attendee registrations exist."
        confirmText="Revert to Draft"
        confirmVariant="danger"
        loading={loadingAction}
        onConfirm={handleUnpublish}
        onCancel={() => setConfirmUnpublishOpen(false)}
      />
    </div>
  );
}

