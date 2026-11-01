import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../../context/ToastContext';

export default function PlaceSheet({
  place = null,
  eventId = '',
  upcomingSubEvents = [],
  onClose = () => {},
  onNavigate = () => {},
}) {
  const toast = useToast();
  const sheetRef = useRef(null);

  // Focus management: move focus into sheet when opened
  useEffect(() => {
    if (place && sheetRef.current) {
      sheetRef.current.focus();
    }
  }, [place]);

  // Escape key listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!place) return null;

  const isClosed = place.status === 'closed' || place.status === 'temporarily-closed';

  // Compute "open now"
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
        toast.success('Place link copied to clipboard!');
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
        background: 'rgba(15, 23, 42, 0.45)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        padding: '0 0 1rem',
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
        className="place-sheet animate-slide-up"
        style={{
          width: '100%',
          maxWidth: '560px',
          background: '#ffffff',
          borderRadius: '20px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 20px 30px -10px rgba(15, 23, 42, 0.2)',
          padding: '1.5rem',
          maxHeight: '85vh',
          overflowY: 'auto',
          outline: 'none',
        }}
      >
        {/* Header: Title, Category & Close */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', marginBottom: '0.75rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  padding: '3px 8px',
                  borderRadius: '6px',
                  background: '#e0e7ff',
                  color: '#3730a3',
                }}
              >
                {place.category?.replace('-', ' ')}
              </span>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  padding: '3px 8px',
                  borderRadius: '6px',
                  background: isOpenNow ? '#dcfce7' : '#fee2e2',
                  color: isOpenNow ? '#15803d' : '#b91c1c',
                }}
              >
                {isOpenNow ? '🟢 Open Now' : '🔴 Closed'}
              </span>
            </div>
            <h2 id="place-sheet-title" style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a', marginTop: '6px' }}>
              {place.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            style={{
              background: '#f1f5f9',
              border: 'none',
              borderRadius: '50%',
              width: '32px',
              height: '32px',
              fontSize: '1rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#64748b',
              cursor: 'pointer',
            }}
          >
            ✕
          </button>
        </div>

        {/* Location / Level / Building */}
        <div style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <span>🏢 Floor: <strong>Level {place.level ?? '0'}</strong></span>
          {place.parentPlace && <span>🏛️ Building: <strong>{place.parentPlace.name || place.parentPlace}</strong></span>}
          {place.openingHours?.from && (
            <span>⏰ Hours: {place.openingHours.from} – {place.openingHours.to}</span>
          )}
        </div>

        {/* Description */}
        {place.description && (
          <p style={{ fontSize: '0.9rem', color: '#334155', lineHeight: 1.5, marginBottom: '1rem' }}>
            {place.description}
          </p>
        )}

        {/* Status Reason if closed */}
        {isClosed && place.statusReason && (
          <div
            style={{
              padding: '0.75rem',
              background: '#fff1f2',
              borderRadius: '8px',
              border: '1px solid #fecdd3',
              color: '#9f1239',
              fontSize: '0.85rem',
              marginBottom: '1rem',
            }}
          >
            ⚠️ <strong>Status notice:</strong> {place.statusReason}
          </div>
        )}

        {/* Accessibility Badges */}
        {place.accessibility && (
          <div style={{ marginBottom: '1.25rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '6px' }}>
              Accessibility Features
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {place.accessibility.stepFree && (
                <span className="badge badge-success" style={{ fontSize: '0.78rem' }}>♿ Step-free Access</span>
              )}
              {place.accessibility.accessibleWashroom && (
                <span className="badge badge-success" style={{ fontSize: '0.78rem' }}>🚻 Accessible Washroom</span>
              )}
              {place.accessibility.lift && (
                <span className="badge badge-info" style={{ fontSize: '0.78rem' }}>🛗 Elevator Nearby</span>
              )}
              {place.accessibility.ramp && (
                <span className="badge badge-info" style={{ fontSize: '0.78rem' }}>📐 Access Ramp</span>
              )}
              {!place.accessibility.stepFree &&
                !place.accessibility.accessibleWashroom &&
                !place.accessibility.lift &&
                !place.accessibility.ramp && (
                  <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Standard physical access</span>
                )}
            </div>
          </div>
        )}

        {/* Upcoming Sessions at this Place */}
        {upcomingSubEvents.length > 0 && (
          <div style={{ marginBottom: '1.25rem', borderTop: '1px solid #f1f5f9', paddingTop: '1rem' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a', marginBottom: '8px' }}>
              📅 Happening Here ({upcomingSubEvents.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {upcomingSubEvents.slice(0, 3).map((sub) => (
                <div
                  key={sub._id}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '8px',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    fontSize: '0.85rem',
                  }}
                >
                  <strong style={{ color: '#0f172a' }}>{sub.title}</strong>
                  <div style={{ color: '#64748b', fontSize: '0.78rem', marginTop: '2px' }}>
                    ⏰ {sub.startTime ? new Date(sub.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'TBD'}
                    {sub.type && ` • ${sub.type}`}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '1.25rem' }}>
          <button
            type="button"
            className="btn btn-primary"
            style={{ flex: 1, minWidth: '140px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
            onClick={() => onNavigate(place)}
          >
            <span>🧭</span>
            <span>Navigate Here</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            onClick={handleShare}
          >
            <span>🔗</span>
            <span>Share</span>
          </button>

          <Link
            to={`/report-incident?placeId=${place._id}&eventId=${eventId}`}
            className="btn btn-secondary"
            style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#b91c1c' }}
          >
            <span>🚨</span>
            <span>Report Issue</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

