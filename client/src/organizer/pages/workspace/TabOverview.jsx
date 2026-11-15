import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../../lib/api';
import { useToast } from '../../../context/ToastContext';
import Pill, { statusVariant, statusLabel } from '../../../ui/Pill';
import Button from '../../../ui/Button';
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
        toast.success('Event published. It is now visible to attendees.');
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Top Section: Status & Controls */}
      <div
        style={{
          background: 'var(--color-paper-2, #F6F5F2)',
          borderRadius: 'var(--radius-well, 12px)',
          border: '1px solid var(--color-rule, #DBDBD8)',
          padding: '24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
            <Pill variant={statusVariant(event.status)}>
              {statusLabel(event.status)}
            </Pill>
            <Pill variant="neutral">
              {event.visibility === 'public' ? 'Public' : 'Institution only'}
            </Pill>
            <span
              style={{
                fontSize: '12px',
                color: 'var(--color-muted, #525252)',
                fontFamily: 'var(--font-mono)',
              }}
            >
              Pack v{event.packVersion || 1}
            </span>
          </div>

          <h1 style={{ fontSize: '28px', fontWeight: 700, color: 'var(--color-ink, #0D0D0D)', margin: 0, letterSpacing: '-0.02em' }}>
            {event.name}
          </h1>
          {event.tagline && (
            <p style={{ fontSize: '15px', color: 'var(--color-muted, #525252)', marginTop: '4px' }}>
              {event.tagline}
            </p>
          )}
        </div>

        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <Button
            as={Link}
            to={`/organizer/events/${event._id}/venue`}
            variant="secondary"
            size="sm"
          >
            Map editor
          </Button>

          <Button
            as={Link}
            to={`/events/${event._id}`}
            target="_blank"
            rel="noreferrer"
            variant="secondary"
            size="sm"
          >
            Public view ↗
          </Button>

          {canPublish && isDraft && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setConfirmPublishOpen(true)}
            >
              Publish event
            </Button>
          )}

          {canPublish && isPublished && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setConfirmUnpublishOpen(true)}
            >
              Revert to draft
            </Button>
          )}
        </div>
      </div>

      {/* Figures Grid (§10) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '16px',
        }}
      >
        <div
          style={{
            background: 'var(--color-paper, #FEFDFB)',
            borderRadius: 'var(--radius-well, 12px)',
            border: '1px solid var(--color-rule, #DBDBD8)',
            padding: '20px',
          }}
        >
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-muted, #525252)' }}>Schedule</div>
          <div style={{ fontSize: '20px', fontWeight: 700, marginTop: '4px', color: 'var(--color-ink, #0D0D0D)', fontVariantNumeric: 'tabular-nums' }}>
            {event.startDate
              ? new Date(event.startDate).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })
              : 'Not set'}
          </div>
          <div style={{ fontSize: '13px', color: 'var(--color-muted, #525252)', marginTop: '2px' }}>
            Ends {event.endDate ? new Date(event.endDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'TBD'}
          </div>
        </div>

        <div
          style={{
            background: 'var(--color-paper, #FEFDFB)',
            borderRadius: 'var(--radius-well, 12px)',
            border: '1px solid var(--color-rule, #DBDBD8)',
            padding: '20px',
          }}
        >
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-muted, #525252)' }}>Venue</div>
          <div style={{ fontSize: '18px', fontWeight: 700, marginTop: '4px', color: 'var(--color-ink, #0D0D0D)' }}>
            {venueName || 'Not configured'}
          </div>
          <div style={{ fontSize: '13px', color: 'var(--color-muted, #525252)', marginTop: '2px', marginBottom: '8px' }}>
            {venueAddress || 'No address provided'}
          </div>
          <Link
            to={`/organizer/events/${event._id}/venue`}
            style={{ fontSize: '13px', color: 'var(--color-ink, #0D0D0D)', fontWeight: 600, textDecoration: 'underline' }}
          >
            Edit map & walkways →
          </Link>
        </div>

        <div
          style={{
            background: 'var(--color-paper, #FEFDFB)',
            borderRadius: 'var(--radius-well, 12px)',
            border: '1px solid var(--color-rule, #DBDBD8)',
            padding: '20px',
          }}
        >
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-muted, #525252)' }}>Pricing</div>
          <div style={{ fontSize: '20px', fontWeight: 700, marginTop: '4px', color: 'var(--color-ink, #0D0D0D)', fontVariantNumeric: 'tabular-nums' }}>
            {(event.isPaid || event.registration?.isPaid)
              ? `₹${event.price ?? event.registration?.price ?? 0}`
              : 'Free'}
          </div>
          <div style={{ fontSize: '13px', color: 'var(--color-muted, #525252)', marginTop: '2px' }}>
            {(event.isPaid || event.registration?.isPaid)
              ? 'Paid registration pass'
              : 'Open registration'}
          </div>
        </div>

        <div
          style={{
            background: 'var(--color-paper, #FEFDFB)',
            borderRadius: 'var(--radius-well, 12px)',
            border: '1px solid var(--color-rule, #DBDBD8)',
            padding: '20px',
          }}
        >
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-muted, #525252)' }}>Capacity</div>
          <div style={{ fontSize: '20px', fontWeight: 700, marginTop: '4px', color: 'var(--color-ink, #0D0D0D)', fontVariantNumeric: 'tabular-nums' }}>
            {event.registration?.maxAttendees || event.maxAttendees || 500}
          </div>
          <div style={{ fontSize: '13px', color: 'var(--color-muted, #525252)', marginTop: '2px' }}>
            Maximum attendees
          </div>
        </div>
      </div>

      {/* Operational Modules */}
      <div
        style={{
          background: 'var(--color-paper, #FEFDFB)',
          borderRadius: 'var(--radius-well, 12px)',
          border: '1px solid var(--color-rule, #DBDBD8)',
          padding: '24px',
        }}
      >
        <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '12px', color: 'var(--color-ink, #0D0D0D)' }}>
          Active modules
        </h3>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {Object.entries(event.enabledSections || {}).map(([sec, enabled]) => (
            <Pill key={sec} variant={enabled ? 'in' : 'neutral'}>
              {sec}
            </Pill>
          ))}
        </div>
      </div>

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        isOpen={confirmPublishOpen}
        title="Publish event"
        message="Are you sure you want to publish this event? It will become visible according to your visibility settings and attendees can register."
        confirmText="Publish event"
        confirmVariant="primary"
        loading={loadingAction}
        onConfirm={handlePublish}
        onCancel={() => setConfirmPublishOpen(false)}
      />

      <ConfirmDialog
        isOpen={confirmUnpublishOpen}
        title="Unpublish event"
        message="Reverting to draft hides the event from discovery and disables registration. This is permitted only when no active registrations exist."
        confirmText="Revert to draft"
        confirmVariant="danger"
        loading={loadingAction}
        onConfirm={handleUnpublish}
        onCancel={() => setConfirmUnpublishOpen(false)}
      />
    </div>
  );
}

