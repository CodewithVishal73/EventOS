import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Printer, ArrowLeft, CheckSquare, Square } from 'lucide-react';
import api from '../../lib/api';
import QRCode from 'qrcode';
import Button from '../../ui/Button';
import Pill from '../../ui/Pill';
import Skeleton from '../../ui/Skeleton';
import EmptyState from '../../ui/EmptyState';
import LogoMark from '../../ui/LogoMark';

export default function PrintQrSheetPage() {
  const { id } = useParams();
  const [event, setEvent] = useState(null);
  const [places, setPlaces] = useState([]);
  const [qrCodeUrls, setQrCodeUrls] = useState({});
  const [selectedPlaceIds, setSelectedPlaceIds] = useState(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const [eventRes, mapRes] = await Promise.all([
          api.get(`/events/${id}`),
          api.get(`/organizer/events/${id}/map/places`).catch(() => api.get(`/events/${id}/map`)),
        ]);

        if (eventRes.data?.success) {
          setEvent(eventRes.data.data);
        }

        const placeList = mapRes.data?.data?.places || mapRes.data?.data || [];
        setPlaces(placeList);
        setSelectedPlaceIds(new Set(placeList.map((p) => p._id)));

        // Generate QRs
        const qrMap = {};
        for (const place of placeList) {
          const deepLink = `${window.location.origin}/events/${id}/map?from=${place._id}`;
          qrMap[place._id] = await QRCode.toDataURL(deepLink, {
            width: 280,
            margin: 2,
            color: { dark: '#121212', light: '#ffffff' },
          });
        }
        setQrCodeUrls(qrMap);
      } catch (err) {
        console.error('Failed to load places for QR sheet:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id]);

  const toggleSelectAll = () => {
    if (selectedPlaceIds.size === places.length) {
      setSelectedPlaceIds(new Set());
    } else {
      setSelectedPlaceIds(new Set(places.map((p) => p._id)));
    }
  };

  const togglePlace = (placeId) => {
    setSelectedPlaceIds((prev) => {
      const next = new Set(prev);
      if (next.has(placeId)) {
        next.delete(placeId);
      } else {
        next.add(placeId);
      }
      return next;
    });
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div style={{ maxWidth: '1000px', margin: '0 auto', padding: 'var(--space-6) var(--space-4)' }}>
        <Skeleton height="32px" width="300px" style={{ marginBottom: '16px' }} />
        <Skeleton height="120px" style={{ marginBottom: '16px' }} />
        <Skeleton height="300px" />
      </div>
    );
  }

  if (!event) {
    return (
      <div style={{ maxWidth: '600px', margin: '4rem auto', textAlign: 'center' }}>
        <EmptyState
          title="Event Not Found"
          description="Could not load event venue information for printing QR signage."
          action={
            <Link to="/organizer/dashboard" style={{ textDecoration: 'none' }}>
              <Button variant="primary" size="sm">Go to Dashboard</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const printablePlaces = places.filter((p) => selectedPlaceIds.has(p._id));

  return (
    <div style={{ maxWidth: '1000px', margin: '0 auto', padding: 'var(--space-6) var(--space-4) 4rem' }}>
      {/* Screen Controls (Hidden during print) */}
      <div className="no-print" style={{ marginBottom: 'var(--space-6)', borderBottom: '1px solid var(--color-border)', paddingBottom: 'var(--space-4)' }}>
        <Link
          to={`/organizer/events/${id}/venue`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: 'var(--text-xs)',
            color: 'var(--color-muted)',
            textDecoration: 'none',
            fontWeight: 500,
            marginBottom: 'var(--space-2)',
          }}
        >
          <ArrowLeft size={14} /> Back to Map & Walkway Editor
        </Link>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginTop: '6px' }}>
          <div>
            <h1 style={{ fontSize: 'var(--text-2xl)', fontWeight: 700, margin: 0, color: 'var(--color-ink)' }}>
              Print "You Are Here" Campus QR Signs
            </h1>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)', margin: '4px 0 0' }}>
              Print physical signage for attendees to scan and immediately start navigation from that spot.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <Button type="button" variant="secondary" size="sm" onClick={toggleSelectAll}>
              {selectedPlaceIds.size === places.length ? 'Deselect All' : 'Select All'}
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handlePrint}
              disabled={printablePlaces.length === 0}
            >
              <Printer size={14} style={{ marginRight: '6px' }} />
              Print Selected ({printablePlaces.length})
            </Button>
          </div>
        </div>

        {/* Place checklist */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: 'var(--space-4)' }}>
          {places.map((place) => (
            <label
              key={place._id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 10px',
                borderRadius: 'var(--radius-sm)',
                background: selectedPlaceIds.has(place._id) ? 'var(--color-paper-2)' : 'var(--color-paper)',
                border: '1px solid',
                borderColor: selectedPlaceIds.has(place._id) ? 'var(--color-accent)' : 'var(--color-border)',
                fontSize: 'var(--text-xs)',
                cursor: 'pointer',
                color: 'var(--color-ink)',
              }}
            >
              <input
                type="checkbox"
                checked={selectedPlaceIds.has(place._id)}
                onChange={() => togglePlace(place._id)}
              />
              <span>{place.name}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Printable A4 Grid */}
      <div className="printable-qr-grid">
        {printablePlaces.map((place) => (
          <div key={place._id} className="qr-sign-card">
            <div className="qr-header">
              <span className="qr-brand">EventOS Campus Wayfinding</span>
              <span className="qr-event">{event.name}</span>
            </div>

            <div className="qr-body">
              <div className="qr-badge">📍 YOU ARE HERE</div>
              <h2 className="qr-place-name">{place.name}</h2>
              <div className="qr-place-details">
                Level {place.level ?? '0'} • {place.category?.replace('-', ' ')}
              </div>

              {qrCodeUrls[place._id] && (
                <div className="qr-image-wrapper">
                  <img src={qrCodeUrls[place._id]} alt={`QR code for ${place.name}`} className="qr-image" />
                </div>
              )}

              <p className="qr-instructions">
                Scan with your phone camera or EventOS App to start campus wayfinding from this location.
              </p>
            </div>

            <div className="qr-footer">
              Deep link: {window.location.origin}/events/{id}/map?from={place._id}
            </div>
          </div>
        ))}
      </div>

      <style>{`
        .printable-qr-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
          gap: 1.5rem;
        }
        .qr-sign-card {
          background: #ffffff;
          border: 2px solid #121212;
          border-radius: 8px;
          padding: 1.5rem;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          text-align: center;
          page-break-inside: avoid;
          color: #121212;
        }
        .qr-header {
          display: flex;
          justify-content: space-between;
          font-size: 0.75rem;
          color: #64748b;
          border-bottom: 1px dashed #cbd5e1;
          padding-bottom: 0.5rem;
          margin-bottom: 1rem;
        }
        .qr-brand { font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
        .qr-event { font-weight: 500; }
        .qr-badge {
          display: inline-block;
          background: #121212;
          color: #ffffff;
          font-weight: 800;
          font-size: 0.75rem;
          padding: 3px 8px;
          border-radius: 4px;
          letter-spacing: 0.08em;
          margin-bottom: 0.5rem;
        }
        .qr-place-name {
          font-size: 1.3rem;
          font-weight: 800;
          margin: 0.25rem 0;
          color: #121212;
        }
        .qr-place-details {
          font-size: 0.8rem;
          color: #475569;
          text-transform: capitalize;
          margin-bottom: 1rem;
        }
        .qr-image-wrapper {
          display: flex;
          justify-content: center;
          margin: 0.5rem 0 1rem;
        }
        .qr-image {
          width: 200px;
          height: 200px;
          display: block;
        }
        .qr-instructions {
          font-size: 0.8rem;
          color: #334155;
          line-height: 1.4;
          margin: 0;
        }
        .qr-footer {
          margin-top: 1rem;
          padding-top: 0.5rem;
          border-top: 1px dashed #cbd5e1;
          font-size: 0.65rem;
          color: #94a3b8;
          word-break: break-all;
          font-family: var(--font-mono, monospace);
        }
        @media print {
          .no-print { display: none !important; }
          body { background: #ffffff !important; }
          .printable-qr-grid {
            display: block;
          }
          .qr-sign-card {
            border: 2px solid #000000;
            margin-bottom: 2rem;
            page-break-after: always;
            height: 95vh;
            justify-content: space-around;
            padding: 2.5rem;
          }
          .qr-image { width: 320px; height: 320px; }
          .qr-place-name { font-size: 2.2rem; }
          .qr-badge { font-size: 1rem; padding: 6px 14px; }
          .qr-instructions { font-size: 1.1rem; }
        }
      `}</style>
    </div>
  );
}
