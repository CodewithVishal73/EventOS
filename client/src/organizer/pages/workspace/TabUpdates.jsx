import { useState, useEffect } from 'react';
import api from '../../../lib/api';
import { useToast } from '../../../context/ToastContext';
import EmptyState from '../../components/EmptyState';
import SkeletonLoader from '../../components/SkeletonLoader';

export default function TabUpdates({ event }) {
  const toast = useToast();
  const [updates, setUpdates] = useState([]);
  const [loading, setLoading] = useState(true);

  // QR Modal State
  const [activeQr, setActiveQr] = useState(null);
  const [generatingQrId, setGeneratingQrId] = useState(null);

  useEffect(() => {
    let mounted = true;
    const fetchUpdates = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/organizer/events/${event._id}/updates`);
        if (mounted && res.data.success) {
          setUpdates(res.data.data);
        }
      } catch {
        if (mounted) toast.error('Failed to load version updates history');
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchUpdates();
    return () => {
      mounted = false;
    };
  }, [event._id]);

  const handleGenerateQR = async (upd) => {
    setGeneratingQrId(upd._id);
    try {
      const res = await api.post('/qr/update', {
        eventId: event._id,
        updateId: upd._id,
        newVersion: upd.version,
        change: upd.changes || { summary: upd.summary },
      });

      if (res.data.success) {
        setActiveQr({
          qr: res.data.data.qr,
          version: upd.version,
          summary: upd.summary,
          payload: res.data.data.payload,
          length: res.data.data.length,
        });
      }
    } catch (err) {
      if (err.response?.data?.oversized) {
        toast.warning(
          'Payload Exceeds QR Limit',
          err.response.data.message || 'Change is too large for QR transmission. Instruct attendees to refresh the Event Pack.'
        );
      } else {
        toast.error('Failed to Generate QR', err.response?.data?.message || 'Error creating signed QR code.');
      }
    } finally {
      setGeneratingQrId(null);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div>
      <div style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>
            Event Version Changelog & QR Broadcast
          </h2>
          <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
            Every content adjustment automatically bumps the pack version. Generate signed QR codes for on-venue broadcast to offline attendees.
          </p>
        </div>
      </div>

      {loading ? (
        <SkeletonLoader count={3} type="row" />
      ) : updates.length === 0 ? (
        <EmptyState
          icon="📜"
          title="No version updates logged yet"
          description="Changelog entries are recorded whenever sub-events, FAQs, or announcements are modified."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {updates.map((upd) => (
            <div
              key={upd._id}
              style={{
                background: 'var(--color-surface, #ffffff)',
                borderRadius: 'var(--radius-sm, 8px)',
                border: '1px solid var(--color-border, #e2e8f0)',
                padding: '1rem 1.25rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '1rem',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ flex: 1, minWidth: '220px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <span
                    style={{
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      background: '#e0e7ff',
                      color: '#4338ca',
                      padding: '2px 8px',
                      borderRadius: '4px',
                    }}
                  >
                    Pack Version {upd.version}
                  </span>

                  <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                    {upd.createdAt ? new Date(upd.createdAt).toLocaleString() : ''}
                  </span>
                </div>

                <p style={{ fontSize: '0.95rem', fontWeight: 600, color: '#0f172a', margin: '4px 0' }}>
                  {upd.summary || 'Content update'}
                </p>

                {upd.createdBy && (
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    Actor: {upd.createdBy.name || upd.createdBy.email || upd.createdBy}
                  </div>
                )}
              </div>

              <div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleGenerateQR(upd)}
                  disabled={generatingQrId === upd._id}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <span>📱</span>
                  <span>{generatingQrId === upd._id ? 'Generating...' : 'Generate QR'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* QR Code Display Modal */}
      {activeQr && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(15, 23, 42, 0.7)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              padding: '2rem',
              maxWidth: '440px',
              width: '100%',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              textAlign: 'center',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <span
                style={{
                  fontSize: '0.85rem',
                  fontWeight: 800,
                  background: '#dbeafe',
                  color: '#1e40af',
                  padding: '3px 10px',
                  borderRadius: '9999px',
                }}
              >
                Signed Update (v{activeQr.version})
              </span>
              <button
                type="button"
                onClick={() => setActiveQr(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.25rem', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.5rem' }}>
              {activeQr.summary}
            </h3>
            <p style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: '1.25rem', lineHeight: 1.4 }}>
              Display on screens or print physical placards. Attendees scan this QR offline to immediately patch their local Event Pack.
            </p>

            <div style={{ display: 'inline-block', padding: '12px', background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0', marginBottom: '1rem' }}>
              <img src={activeQr.qr} alt="Signed Update QR" style={{ width: '220px', height: '220px', display: 'block' }} />
            </div>

            <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '1.25rem' }}>
              Payload: <strong>{activeQr.length} characters</strong> (ECDSA P-256 IEEE P1363 signed)
            </div>

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handlePrint}
                style={{ flex: 1 }}
              >
                🖨️ Print QR
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setActiveQr(null)}
                style={{ flex: 1 }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
