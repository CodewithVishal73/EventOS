import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../lib/api';
import { getEventPack } from '../lib/db';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import EmptyState from '../organizer/components/EmptyState';
import SkeletonLoader from '../organizer/components/SkeletonLoader';

// Leaflet default marker icons for Vite
const venueIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

// Map Controller for programmatically jumping to coordinates
function MapController({ targetCoords }) {
  const map = useMap();
  useEffect(() => {
    if (targetCoords) {
      map.flyTo([targetCoords.lat, targetCoords.lng], 16, { duration: 1 });
    }
  }, [targetCoords, map]);
  return null;
}

export default function EventMapPage() {
  const { id } = useParams();
  const isOnline = useOnlineStatus();

  const [event, setEvent] = useState(null);
  const [zones, setZones] = useState([]);
  const [subEvents, setSubEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Jump-to state
  const [selectedLocation, setSelectedLocation] = useState(null);

  useEffect(() => {
    let mounted = true;

    const loadMapData = async () => {
      setLoading(true);
      setNotFound(false);

      let eventData = null;
      let zoneList = [];
      let subEventList = [];

      // Check offline pack first
      try {
        const cached = await getEventPack(id);
        if (mounted && cached?.event) {
          eventData = cached.event;
          zoneList = cached.zones || [];
          subEventList = cached.subEvents || [];
        }
      } catch {
        // IDB lookup failed
      }

      if (isOnline) {
        try {
          const [eventRes, zoneRes, subRes] = await Promise.all([
            api.get(`/events/${id}`),
            api.get(`/zones?eventId=${id}`).catch(() => ({ data: { data: [] } })),
            api.get(`/events/${id}/sub-events`).catch(() => ({ data: { data: [] } })),
          ]);

          if (mounted && eventRes.data.success) {
            eventData = eventRes.data.data;
            zoneList = zoneRes.data.data || [];
            subEventList = subRes.data.data || [];
          }
        } catch (err) {
          if (mounted && err.response?.status === 404 && !eventData) {
            setNotFound(true);
          }
        }
      } else if (!eventData && mounted) {
        setNotFound(true);
      }

      if (mounted) {
        setEvent(eventData);
        setZones(zoneList);
        setSubEvents(subEventList);
        setLoading(false);
      }
    };

    loadMapData();
    return () => {
      mounted = false;
    };
  }, [id, isOnline]);

  // Aggregate all locations that have valid coordinates
  const markers = useMemo(() => {
    const list = [];

    // Main Venue
    if (event?.venue?.lat && event?.venue?.lng) {
      list.push({
        id: 'venue-main',
        title: typeof event.venue === 'object' ? event.venue.name : event.venue,
        category: 'Main Venue',
        lat: Number(event.venue.lat),
        lng: Number(event.venue.lng),
        address: event.venue?.address || '',
      });
    }

    // Zones
    if (Array.isArray(zones)) {
      for (const z of zones) {
        if (z.coordinates?.lat && z.coordinates?.lng) {
          list.push({
            id: `zone-${z._id}`,
            title: z.name,
            category: `Zone (${z.status})`,
            lat: Number(z.coordinates.lat),
            lng: Number(z.coordinates.lng),
            description: z.description,
            status: z.status,
          });
        }
      }
    }

    // Sub-events
    if (Array.isArray(subEvents)) {
      for (const s of subEvents) {
        if (s.coordinates?.lat && s.coordinates?.lng) {
          list.push({
            id: `sub-${s._id}`,
            title: s.title,
            category: `Session: ${s.venueName || 'Room'}`,
            lat: Number(s.coordinates.lat),
            lng: Number(s.coordinates.lng),
            description: s.description,
          });
        }
      }
    }

    return list;
  }, [event, zones, subEvents]);

  // Default center
  const defaultCenter = useMemo(() => {
    if (markers.length > 0) {
      return [markers[0].lat, markers[0].lng];
    }
    return [28.6139, 77.209]; // Default Delhi coords
  }, [markers]);

  if (loading) {
    return (
      <div style={{ maxWidth: '1000px', margin: '2rem auto', padding: '0 1rem' }}>
        <SkeletonLoader count={4} type="row" />
      </div>
    );
  }

  if (notFound || !event) {
    return (
      <div style={{ maxWidth: '600px', margin: '4rem auto', padding: '0 1rem' }}>
        <EmptyState
          icon="🗺️"
          title="Map Not Available"
          description="The venue map for this event cannot be accessed or does not exist."
          action={
            <Link to="/events" className="btn btn-primary btn-sm">
              Discover Other Events
            </Link>
          }
        />
      </div>
    );
  }

  const venueName = typeof event.venue === 'object' ? event.venue?.name : event.venue;
  const venueAddress = typeof event.venue === 'object' ? event.venue?.address : '';

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '1.5rem 1rem 4rem' }}>
      {/* Header & Back Link */}
      <div style={{ marginBottom: '1.25rem' }}>
        <Link
          to={`/events/${id}`}
          style={{ fontSize: '0.85rem', color: '#2563eb', textDecoration: 'none', fontWeight: 600 }}
        >
          ← Back to Event Details
        </Link>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
          <div>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0f172a' }}>
              🗺️ Campus & Venue Map
            </h1>
            <p style={{ fontSize: '0.875rem', color: '#64748b' }}>
              Find auditorium halls, registration desks, hackathon labs, and food zones.
            </p>
          </div>

          {event.venue?.lat && event.venue?.lng && (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${event.venue.lat},${event.venue.lng}`}
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <span>🧭</span>
              <span>Open in Navigation App ↗</span>
            </a>
          )}
        </div>
      </div>

      {/* Jump to Location Toolbar */}
      {markers.length > 0 && (
        <div
          style={{
            background: 'var(--color-surface, #ffffff)',
            borderRadius: 'var(--radius-md, 12px)',
            border: '1px solid var(--color-border, #e2e8f0)',
            padding: '0.75rem 1rem',
            marginBottom: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <label htmlFor="jump-location-select" style={{ fontSize: '0.85rem', fontWeight: 600, color: '#475569' }}>
            Jump to Location:
          </label>
          <select
            id="jump-location-select"
            value={selectedLocation ? `${selectedLocation.lat},${selectedLocation.lng}` : ''}
            onChange={(e) => {
              const val = e.target.value;
              if (val) {
                const [lat, lng] = val.split(',').map(Number);
                setSelectedLocation({ lat, lng });
              }
            }}
            style={{
              padding: '6px 12px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              fontSize: '0.85rem',
              background: '#ffffff',
              maxWidth: '300px',
            }}
          >
            <option value="">-- Choose Venue or Zone --</option>
            {markers.map((m) => (
              <option key={m.id} value={`${m.lat},${m.lng}`}>
                {m.title} ({m.category})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Map View or Clean Missing-Coordinates Fallback */}
      {markers.length === 0 ? (
        <div
          style={{
            background: 'var(--color-surface, #ffffff)',
            borderRadius: 'var(--radius-md, 12px)',
            border: '1px solid var(--color-border, #e2e8f0)',
            padding: '2.5rem 1.5rem',
            textAlign: 'center',
            marginBottom: '2rem',
          }}
        >
          <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>📍</div>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.5rem' }}>
            Venue Location: {venueName || 'To Be Announced'}
          </h2>
          {venueAddress ? (
            <p style={{ fontSize: '0.95rem', color: '#475569', maxWidth: '500px', margin: '0 auto 1rem', lineHeight: 1.5 }}>
              {venueAddress}
            </p>
          ) : (
            <p style={{ fontSize: '0.9rem', color: '#64748b', maxWidth: '500px', margin: '0 auto 1rem' }}>
              GPS coordinates were not pinned for this venue. Please consult physical signage or campus volunteers.
            </p>
          )}

          {event.venue?.mapUrl && (
            <div>
              <a
                href={event.venue.mapUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary btn-sm"
              >
                View Directions Link ↗
              </a>
            </div>
          )}
        </div>
      ) : !isOnline ? (
        /* Offline Fallback: Static cached location view */
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '1.5rem',
            marginBottom: '2rem',
          }}
        >
          <div
            style={{
              background: '#fef3c7',
              border: '1px solid #fde68a',
              borderRadius: '8px',
              padding: '0.75rem 1rem',
              marginBottom: '1.25rem',
              color: '#92400e',
              fontSize: '0.85rem',
              fontWeight: 600,
            }}
          >
            ⚡ Map tiles unavailable offline — viewing saved campus locations and coordinates.
          </div>

          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.75rem' }}>
            Saved Campus Coordinates
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {markers.map((m) => (
              <div
                key={m.id}
                style={{
                  padding: '1rem',
                  borderRadius: '8px',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                }}
              >
                <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '1rem' }}>{m.title}</div>
                <div style={{ fontSize: '0.8rem', color: '#4f46e5', fontWeight: 600 }}>{m.category}</div>
                <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '4px' }}>
                  Coordinates: {m.lat}, {m.lng}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* Online Interactive React-Leaflet Map */
        <div
          style={{
            height: '480px',
            borderRadius: 'var(--radius-lg, 18px)',
            overflow: 'hidden',
            border: '1px solid var(--color-border, #e2e8f0)',
            marginBottom: '2rem',
            boxShadow: 'var(--shadow-sm, 0 1px 2px rgba(0,0,0,0.05))',
          }}
        >
          <MapContainer
            center={defaultCenter}
            zoom={15}
            scrollWheelZoom={true}
            style={{ height: '100%', width: '100%' }}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <MapController targetCoords={selectedLocation} />

            {markers.map((m) => (
              <Marker key={m.id} position={[m.lat, m.lng]} icon={venueIcon}>
                <Popup>
                  <div style={{ padding: '4px' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#0f172a' }}>{m.title}</div>
                    <div style={{ fontSize: '0.75rem', color: '#4f46e5', fontWeight: 600 }}>{m.category}</div>
                    {m.address && <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '2px' }}>{m.address}</div>}
                    {m.description && <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '2px' }}>{m.description}</div>}
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      )}

      {/* Campus Zones Legend */}
      {zones.length > 0 && (
        <div
          style={{
            background: 'var(--color-surface, #ffffff)',
            borderRadius: 'var(--radius-md, 12px)',
            border: '1px solid var(--color-border, #e2e8f0)',
            padding: '1.5rem',
          }}
        >
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', marginBottom: '1rem' }}>
            Campus Zones & Area Legend
          </h2>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '1rem' }}>
            {zones.map((zone) => {
              const statusColors = {
                active: { bg: '#dcfce7', text: '#15803d' },
                busy: { bg: '#fef3c7', text: '#b45309' },
                evacuated: { bg: '#fee2e2', text: '#b91c1c' },
                closed: { bg: '#f1f5f9', text: '#64748b' },
              };
              const col = statusColors[zone.status] || statusColors.active;

              return (
                <div
                  key={zone._id}
                  style={{
                    padding: '1rem',
                    borderRadius: '8px',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <strong style={{ color: '#0f172a', fontSize: '0.95rem' }}>{zone.name}</strong>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '9999px',
                        background: col.bg,
                        color: col.text,
                        textTransform: 'uppercase',
                      }}
                    >
                      {zone.status}
                    </span>
                  </div>

                  {zone.description && (
                    <p style={{ fontSize: '0.8rem', color: '#475569', margin: '4px 0' }}>
                      {zone.description}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
