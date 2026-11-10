import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Navigation, Share2, AlertTriangle, X, Building, Clock } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import Button from '../../ui/Button';
import Pill from '../../ui/Pill';

export default function PlaceSheet({
  place = null,
  eventId = '',
  upcomingSubEvents = [],
  onClose = () => {},
  onNavigate = () => {},
}) {
  const toast = useToast();
  const sheetRef = useRef(null);

  useEffect(() => {
    if (place && sheetRef.current) {
      sheetRef.current.focus();
    }
  }, [place]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!place) return null;

  const isClosed = place.status === 'closed' || place.status === 'temporarily-closed';

  const checkIsOpenNow = () => {
    if (isClosed) return false;
    if (!place.openingHours?.from || !place.openingHours?.to) return true;
    const now = new Date();
    const [fromH, fromM] = place.openingHours.from.split(':').map(Number);
    const [toH, toM] = place.openingHours.to.split(':').map(Number);
    const currentMins = now.getHours() * 60 + now.getMinutes();
    const fromMins = fromH * 60 + fromM;
    const toMins = toH * 60 + toM;
    return currentMins >= fromMins && currentMins <= toMins;
  };

  const isOpenNow = checkIsOpenNow();

  const handleShare = () => {
    const shareUrl = `${window.location.origin}/events/${eventId}/map?place=${place._id}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl).then(() => {
        toast.success('Place link copied to clipboard');
      }).catch(() => {
        toast.info(shareUrl);
      });
    } else {
      toast.info(shareUrl);
    }
  };

  return (
    <div
      className="place-sheet-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(18, 18, 18, 0.45)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        padding: '0 0 var(--space-4)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="place-sheet-title"
        tabIndex={-1}
        className="place-sheet"
        style={{
          width: '100%',
          maxWidth: '560px',
          background: 'var(--color-paper)',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--color-border)',
          boxShadow: '0 4px 24px rgba(18, 18, 18, 0.12)',
          padding: 'var(--space-6)',
          maxHeight: '85vh',
          overflowY: 'auto',
          outline: 'none',
        }}
      >
        {/* Header: Title, Category & Close */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <Pill variant="quiet">
                {place.category?.replace('-', ' ')}
              </Pill>
              <Pill variant={isOpenNow ? 'in' : 'danger'}>
                {isOpenNow ? 'Open Now' : 'Closed'}
              </Pill>
            </div>
            <h2 id="place-sheet-title" style={{ fontSize: 'var(--text-xl)', fontWeight: 700, color: 'var(--color-ink)', margin: 'var(--space-2) 0 0', letterSpacing: '-0.01em' }}>
              {place.name}
            </h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Close details"
          >
            <X size={16} />
          </Button>
        </div>

        {/* Location / Level / Building */}
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)', marginBottom: 'var(--space-4)', display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
          <span>Floor: <strong>Level {place.level ?? '0'}</strong></span>
          {place.parentPlace && <span>Building: <strong>{place.parentPlace.name || place.parentPlace}</strong></span>}
          {place.openingHours?.from && (
            <span>Hours: {place.openingHours.from} – {place.openingHours.to}</span>
          )}
        </div>

        {/* Description */}
        {place.description && (
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink-2)', lineHeight: 'var(--leading-normal)', margin: '0 0 var(--space-4)' }}>
            {place.description}
          </p>
        )}

        {/* Status Reason if closed */}
        {isClosed && place.statusReason && (
          <div
            style={{
              padding: 'var(--space-3)',
              background: 'var(--color-danger-soft)',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--color-danger)',
              color: 'var(--color-danger-soft-ink)',
              fontSize: 'var(--text-xs)',
              marginBottom: 'var(--space-4)',
            }}
          >
            <strong>Status notice:</strong> {place.statusReason}
          </div>
        )}

        {/* Accessibility Badges */}
        {place.accessibility && (
          <div style={{ marginBottom: 'var(--space-4)' }}>
            <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-muted)', marginBottom: '4px' }}>
              Accessibility Features
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {place.accessibility.stepFree && (
                <Pill variant="in">Step-free Access</Pill>
              )}
              {place.accessibility.accessibleWashroom && (
                <Pill variant="in">Accessible Washroom</Pill>
              )}
              {place.accessibility.lift && (
                <Pill variant="neutral">Elevator</Pill>
              )}
              {place.accessibility.ramp && (
                <Pill variant="neutral">Access Ramp</Pill>
              )}
            </div>
          </div>
        )}

        {/* Upcoming Sessions at this Place */}
        {upcomingSubEvents.length > 0 && (
          <div style={{ marginBottom: 'var(--space-4)', borderTop: '1px solid var(--color-border)', paddingTop: 'var(--space-3)' }}>
            <div style={{ fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--color-ink)', marginBottom: '8px' }}>
              Happening Here ({upcomingSubEvents.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {upcomingSubEvents.slice(0, 3).map((sub) => (
                <div
                  key={sub._id}
                  style={{
                    padding: 'var(--space-2) var(--space-3)',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--color-paper-2)',
                    border: '1px solid var(--color-border)',
                    fontSize: 'var(--text-xs)',
                  }}
                >
                  <strong style={{ color: 'var(--color-ink)', display: 'block' }}>{sub.title}</strong>
                  <div style={{ color: 'var(--color-muted)', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
                    {sub.startTime ? new Date(sub.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'TBD'}
                    {sub.type && ` • ${sub.type}`}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', marginTop: 'var(--space-4)' }}>
          <Button
            type="button"
            variant="primary"
            onClick={() => onNavigate(place)}
          >
            <Navigation size={14} style={{ marginRight: '6px' }} />
            Navigate Here
          </Button>

          <Button
            type="button"
            variant="secondary"
            onClick={handleShare}
          >
            <Share2 size={14} style={{ marginRight: '6px' }} />
            Share
          </Button>

          <Link
            to={`/report-incident?placeId=${place._id}&eventId=${eventId}`}
            style={{ textDecoration: 'none' }}
          >
            <Button
              type="button"
              variant="danger"
            >
              <AlertTriangle size={14} style={{ marginRight: '6px' }} />
              Report Issue
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
