import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../../lib/api';
import QRCode from 'qrcode';
import SkeletonLoader from '../../organizer/components/SkeletonLoader';
import EmptyState from '../../organizer/components/EmptyState';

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

        if (eventRes.data.success) {
          setEvent(eventRes.data.data);
        }

        const placeList = mapRes.data.data?.places || mapRes.data.data || [];
        setPlaces(placeList);
        setSelectedPlaceIds(new Set(placeList.map((p) => p._id)));

        // Generate QRs
        const qrMap = {};
        for (const place of placeList) {
          const deepLink = `${window.location.origin}/events/${id}/map?from=${place._id}`;
          qrMap[place._id] = await QRCode.toDataURL(deepLink, {
            width: 280,
            margin: 2,
            color: { dark: '#0f172a', light: '#ffffff' },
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
      const updated = new Set(prev);
      if (updated.has(placeId)) {
        updated.delete(placeId);
      } else {
        updated.add(placeId);
      }
      return updated;
    });
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div style={{ maxWidth: '900px', margin: '2rem auto', padding: '0 1rem' }}>
        <SkeletonLoader count={4} type="card" />
      </div>
    );
  }

  if (!event || places.length === 0) {
    return (
      <div style={{ maxWidth: '600px', margin: '4rem auto', padding: '0 1rem' }}>
        <EmptyState
          icon="📍"
          title="No Places to Print"
          description="Create campus places first in the Venue & Zones Map Editor before generating QR signs."
          action={
            <Link to={`/organizer/events/${id}/venue`} className="btn btn-primary btn-sm">
              Open Map Editor
            </Link>
          }
        />
      </div>
    );
  }

  const printablePlaces = places.filter((p) => selectedPlaceIds.has(p._id));

  return (
    <div style={{ maxWidth: '1000px', margin: '0 auto', padding: '1.5rem 1rem 4rem' }}>
      {/* Screen Controls (Hidden during print) */}
      <div className="no-print" style={{ marginBottom: '1.5rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem' }}>
        <Link to={`/organizer/events/${id}/venue`} style={{ fontSize: '0.85rem', color: '#2563eb', fontWeight: 600 }}>
          ← Back to Map & Walkway Editor
        </Link>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginTop: '6px' }}>
          <div>
            <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a' }}>
              🖨️ Print "You Are Here" Campus QR Signs
            </h1>
            <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
              Print physical signage for attendees to scan and immediately start navigation from that spot.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={toggleSelectAll}>
              {selectedPlaceIds.size === places.length ? 'Deselect All' : 'Select All'}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handlePrint}
              disabled={printablePlaces.length === 0}
            >
              🖨️ Print Selected ({printablePlaces.length})
            </button>
          </div>
        </div>

        {/* Place checklist */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '1rem' }}>
          {places.map((place) => (
            <label
              key={place._id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 10px',
                borderRadius: '6px',
                background: selectedPlaceIds.has(place._id) ? '#eff6ff' : '#f8fafc',
                border: '1px solid',
                borderColor: selectedPlaceIds.has(place._id) ? '#bfdbfe' : '#e2e8f0',
                fontSize: '0.82rem',
                cursor: 'pointer',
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
          grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
          gap: 20px;
        }

        .qr-sign-card {
          background: #ffffff;
          border: 2px solid #0f172a;
          border-radius: 12px;
          padding: 24px;
          text-align: center;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          page-break-inside: avoid;
        }

        .qr-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 1px solid #e2e8f0;
          padding-bottom: 8px;
          font-size: 0.75rem;
          color: #64748b;
          font-weight: 600;
        }

        .qr-badge {
          display: inline-block;
          font-size: 0.85rem;
          font-weight: 800;
          color: #2563eb;
          background: #eff6ff;
          padding: 4px 12px;
          border-radius: 9999px;
          margin-top: 12px;
        }

        .qr-place-name {
          font-size: 1.45rem;
          font-weight: 800;
          color: #0f172a;
          margin: 10px 0 4px;
        }

        .qr-place-details {
          font-size: 0.85rem;
          color: #64748b;
          text-transform: capitalize;
          margin-bottom: 12px;
        }

        .qr-image-wrapper {
          display: flex;
          justify-content: center;
          margin: 10px 0;
        }

        .qr-image {
          width: 200px;
          height: 200px;
          display: block;
        }

        .qr-instructions {
          font-size: 0.82rem;
          color: #334155;
          line-height: 1.4;
          margin: 6px 0 12px;
        }

        .qr-footer {
          font-size: 0.68rem;
          color: #94a3b8;
          border-top: 1px dashed #cbd5e1;
          padding-top: 6px;
          word-break: break-all;
        }

        @media print {
          body {
            background: #ffffff !important;
            color: #000000 !important;
          }
          .no-print, header, nav, .org-navbar {
            display: none !important;
          }
          .printable-qr-grid {
            display: block !important;
          }
          .qr-sign-card {
            border: 2px solid #000000 !important;
            margin-bottom: 30px !important;
            page-break-after: always;
            height: 90vh;
            justify-content: space-around;
          }
          .qr-image {
            width: 260px !important;
            height: 260px !important;
          }
          .qr-place-name {
            font-size: 2rem !important;
          }
        }
      `}</style>
    </div>
  );
}

