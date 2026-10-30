import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import StatusBadge from '../organizer/components/StatusBadge';
import EmptyState from '../organizer/components/EmptyState';
import SkeletonLoader from '../organizer/components/SkeletonLoader';

export default function MyTicketPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isOnline = useOnlineStatus();

  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);

  // Selected pass for viewing
  const [activeReg, setActiveReg] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [loadingQr, setLoadingQr] = useState(false);

  useEffect(() => {
    let mounted = true;

    const loadRegistrations = async () => {
      setLoading(true);

      // Check locally cached registrations
      let cachedRegs = [];
      try {
        const stored = localStorage.getItem('eventos_cached_registrations');
        if (stored) cachedRegs = JSON.parse(stored);
      } catch {
        // Local storage parse issue
      }

      if (mounted && cachedRegs.length > 0) {
        setRegistrations(cachedRegs);
        setActiveReg(cachedRegs[0]);
      }

      if (isOnline) {
        try {
          const res = await api.get('/me/registrations');
          if (mounted && res.data.success) {
            setRegistrations(res.data.data);
            if (res.data.data.length > 0) {
              setActiveReg(res.data.data[0]);
            }
            try {
              localStorage.setItem('eventos_cached_registrations', JSON.stringify(res.data.data));
            } catch {
              // Ignore quota
            }
          }
        } catch {
          if (mounted && cachedRegs.length === 0) {
            toast.error('Failed to load registrations');
          }
        }
      }

      if (mounted) setLoading(false);
    };

    loadRegistrations();
    return () => {
      mounted = false;
    };
  }, [isOnline]);

  // Load or fetch QR for active registration
  useEffect(() => {
    if (!activeReg) {
      setQrDataUrl('');
      return;
    }

    const ticketKey = `eventos_ticket_qr_${activeReg.ticketId || activeReg._id}`;
    const cachedQr = localStorage.getItem(ticketKey);

    if (cachedQr) {
      setQrDataUrl(cachedQr);
      return;
    }

    if (isOnline && activeReg.event?._id) {
      setLoadingQr(true);
      api
        .post('/qr/ticket', { eventId: activeReg.event._id })
        .then((res) => {
          if (res.data.success && res.data.data?.qr) {
            setQrDataUrl(res.data.data.qr);
            try {
              localStorage.setItem(ticketKey, res.data.data.qr);
            } catch {
              // Ignore quota
            }
          }
        })
        .catch(() => {
          toast.error('Could not generate ticket QR code');
        })
        .finally(() => {
          setLoadingQr(false);
        });
    }
  }, [activeReg, isOnline]);

  if (loading) {
    return (
      <div style={{ maxWidth: '900px', margin: '2rem auto', padding: '0 1rem' }}>
        <SkeletonLoader count={3} type="row" />
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '950px', margin: '1.5rem auto', padding: '0 1rem 4rem' }}>
      <div style={{ marginBottom: '1.75rem' }}>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0f172a' }}>
          🎟️ My Event Passes & Tickets
        </h1>
        <p style={{ fontSize: '0.9rem', color: '#64748b' }}>
          Show your digital QR entry pass at the check-in gates. Passes are cached locally and work offline.
        </p>
      </div>

      {registrations.length === 0 ? (
        <EmptyState
          icon="🎟️"
          title="No event registrations found"
          description="Browse campus events and register to receive your personal entry pass."
          action={
            <Link to="/events" className="btn btn-primary btn-sm">
              Discover Events
            </Link>
          }
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: '1.5rem', alignItems: 'start' }}>
          {/* Registrations List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Your Passes ({registrations.length})
            </h2>

            {registrations.map((reg) => {
              const isSelected = activeReg?._id === reg._id;
              const ev = reg.event || {};
              const venueName = typeof ev.venue === 'object' ? ev.venue?.name : ev.venue;

              return (
                <div
                  key={reg._id}
                  onClick={() => setActiveReg(reg)}
                  style={{
                    background: isSelected ? '#eff6ff' : '#ffffff',
                    borderRadius: '12px',
                    border: `2px solid ${isSelected ? '#2563eb' : '#e2e8f0'}`,
                    padding: '1.25rem',
                    cursor: 'pointer',
                    boxShadow: isSelected ? '0 4px 6px -1px rgba(37, 99, 235, 0.1)' : '0 1px 2px rgba(0,0,0,0.04)',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <StatusBadge status={reg.status} />
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      {reg.createdAt ? new Date(reg.createdAt).toLocaleDateString() : ''}
                    </span>
                  </div>

                  <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', margin: '4px 0' }}>
                    {ev.name || 'Campus Event'}
                  </h3>

                  <div style={{ fontSize: '0.8rem', color: '#64748b', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <div>📍 {venueName || 'Venue TBD'}</div>
                    {ev.startDate && <div>📅 {new Date(ev.startDate).toLocaleDateString()}</div>}
                  </div>

                  <div style={{ marginTop: '0.75rem', paddingTop: '0.5rem', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                    <span style={{ fontFamily: 'monospace', color: '#64748b' }}>
                      Ticket #{reg.ticketId ? reg.ticketId.slice(0, 8) + '...' : ''}
                    </span>
                    <span style={{ color: '#2563eb', fontWeight: 600 }}>
                      {isSelected ? 'Viewing Pass' : 'View Pass →'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Active Ticket Pass Card */}
          {activeReg && (
            <div
              style={{
                background: 'linear-gradient(145deg, #1e293b 0%, #0f172a 100%)',
                color: '#ffffff',
                borderRadius: '18px',
                padding: '1.75rem',
                boxShadow: '0 20px 25px -5px rgba(15, 23, 42, 0.3)',
                position: 'sticky',
                top: '84px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 700, letterSpacing: '0.08em', color: '#93c5fd', textTransform: 'uppercase' }}>
                  Digital Entry Pass
                </span>
                <span
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '9999px',
                    background: activeReg.status === 'registered' ? '#10b981' : '#f59e0b',
                    color: '#ffffff',
                  }}
                >
                  {activeReg.status?.toUpperCase()}
                </span>
              </div>

              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '4px', lineHeight: 1.3 }}>
                {activeReg.event?.name || 'Event Pass'}
              </h2>

              <p style={{ fontSize: '0.85rem', color: '#94a3b8', marginBottom: '1.25rem' }}>
                Attendee: <strong>{user?.name}</strong> ({user?.email})
              </p>

              {/* QR Display */}
              <div
                style={{
                  background: '#ffffff',
                  borderRadius: '12px',
                  padding: '1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: '220px',
                  marginBottom: '1.25rem',
                }}
              >
                {activeReg.status === 'waitlisted' ? (
                  <div style={{ color: '#b45309', fontSize: '0.85rem', textAlign: 'center', padding: '1rem' }}>
                    <div style={{ fontSize: '1.75rem', marginBottom: '6px' }}>⏳</div>
                    <strong>Waitlisted</strong>
                    <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: '#78350f' }}>
                      You are in the waitlist queue. If spots open up, you will be auto-promoted and your QR pass will be generated.
                    </p>
                  </div>
                ) : activeReg.status === 'pending_approval' ? (
                  <div style={{ color: '#1d4ed8', fontSize: '0.85rem', textAlign: 'center', padding: '1rem' }}>
                    <div style={{ fontSize: '1.75rem', marginBottom: '6px' }}>⏱️</div>
                    <strong>Pending Approval</strong>
                    <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: '#1e40af' }}>
                      Your registration application is under review by event staff. Your pass will be generated once approved.
                    </p>
                  </div>
                ) : loadingQr ? (
                  <div style={{ color: '#475569', fontSize: '0.85rem' }}>Generating pass...</div>
                ) : qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="Ticket QR Code"
                    style={{ width: '180px', height: '180px', display: 'block' }}
                  />
                ) : (
                  <div style={{ color: '#64748b', fontSize: '0.85rem', textAlign: 'center' }}>
                    Connect to internet once to download QR pass.
                  </div>
                )}
                <div style={{ fontSize: '0.75rem', fontFamily: 'monospace', color: '#475569', marginTop: '8px' }}>
                  Ticket ID: {activeReg.ticketId}
                </div>
              </div>

              <div style={{ fontSize: '0.8rem', color: '#94a3b8', textAlign: 'center' }}>
                💡 Present this QR code at the entrance scanner for rapid entry.
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
