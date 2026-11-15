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
import styles from './PrintQrSheetPage.module.css';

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
      <div className={styles.noPrint} style={{ marginBottom: 'var(--space-6)', borderBottom: '1px solid var(--color-border)', paddingBottom: 'var(--space-4)' }}>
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
      <div className={styles.printableQrGrid}>
        {printablePlaces.map((place) => (
          <div key={place._id} className={styles.qrSignCard}>
            <div className={styles.qrHeader}>
              <span className={styles.qrBrand}>EventOS Wayfinding</span>
              <span className={styles.qrEvent}>{event.name}</span>
            </div>

            <div className={styles.qrBody}>
              <div className={styles.qrBadge}>📍 YOU ARE HERE</div>
              <h2 className={styles.qrPlaceName}>{place.name}</h2>
              <div className={styles.qrPlaceDetails}>
                Level {place.level ?? '0'} • {place.category?.replace('-', ' ')}
              </div>

              {qrCodeUrls[place._id] && (
                <div className={styles.qrImageWrapper}>
                  <img src={qrCodeUrls[place._id]} alt={`QR code for ${place.name}`} className={styles.qrImage} />
                </div>
              )}

              <p className={styles.qrInstructions}>
                Scan with your phone camera or EventOS App to start wayfinding from this location.
              </p>
            </div>

            <div className={styles.qrFooter}>
              Deep link: {window.location.origin}/events/{id}/map?from={place._id}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
