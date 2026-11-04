import { useState, useEffect } from 'react';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';

// Fix Leaflet's default icon path issue with Vite
const defaultIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

function MapViewUpdater({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center && center[0] != null && center[1] != null && !isNaN(center[0]) && !isNaN(center[1])) {
      map.setView(center, map.getZoom() || 14);
      const timer = setTimeout(() => {
        try {
          map.invalidateSize();
        } catch {
          // ignore
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [center?.[0], center?.[1], map]);
  return null;
}

function LocationMarker({ position, onPositionChange }) {
  useMapEvents({
    click(e) {
      onPositionChange(e.latlng.lat, e.latlng.lng);
    },
  });

  return position ? <Marker position={position} icon={defaultIcon} /> : null;
}

export default function MapPicker({
  lat,
  lng,
  onChange,
  disabled = false,
  label = 'Pin Location on Map',
}) {
  const [coords, setCoords] = useState({
    lat: lat ? parseFloat(lat) : 28.6139, // Default New Delhi / college campus
    lng: lng ? parseFloat(lng) : 77.209,
    hasPin: Boolean(lat && lng),
  });

  const [manualMode, setManualMode] = useState(false);
  const [mapError, setMapError] = useState(false);

  useEffect(() => {
    if (lat && lng) {
      setCoords({
        lat: parseFloat(lat),
        lng: parseFloat(lng),
        hasPin: true,
      });
    } else {
      setCoords((prev) => ({
        ...prev,
        hasPin: false,
      }));
    }
  }, [lat, lng]);

  const handlePositionChange = (newLat, newLng) => {
    if (disabled) return;
    const roundedLat = Math.round(newLat * 1000000) / 1000000;
    const roundedLng = Math.round(newLng * 1000000) / 1000000;
    setCoords({ lat: roundedLat, lng: roundedLng, hasPin: true });
    onChange({ lat: roundedLat, lng: roundedLng });
  };

  const handleManualLatChange = (e) => {
    const val = parseFloat(e.target.value);
    const newCoords = { ...coords, lat: isNaN(val) ? '' : val, hasPin: true };
    setCoords(newCoords);
    if (!isNaN(val)) onChange({ lat: val, lng: coords.lng || 0 });
  };

  const handleManualLngChange = (e) => {
    const val = parseFloat(e.target.value);
    const newCoords = { ...coords, lng: isNaN(val) ? '' : val, hasPin: true };
    setCoords(newCoords);
    if (!isNaN(val)) onChange({ lat: coords.lat || 0, lng: val });
  };

  const clearPin = () => {
    setCoords((prev) => ({ ...prev, hasPin: false }));
    onChange({ lat: null, lng: null });
  };

  return (
    <div style={{ marginBottom: '1.25rem' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '0.5rem',
        }}
      >
        <label
          style={{
            fontSize: '0.875rem',
            fontWeight: 600,
            color: 'var(--color-text-primary, #0f172a)',
          }}
        >
          {label}
        </label>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {coords.hasPin && !disabled && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={clearPin}
              style={{ fontSize: '0.75rem', padding: '2px 8px' }}
            >
              Clear Pin
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setManualMode(!manualMode)}
            style={{ fontSize: '0.75rem', padding: '2px 8px' }}
          >
            {manualMode ? '🗺️ Interactive Map' : '✏️ Enter Coordinates Manually'}
          </button>
        </div>
      </div>

      {!manualMode && !mapError ? (
        <div
          style={{
            height: '240px',
            width: '100%',
            borderRadius: 'var(--radius-md, 12px)',
            overflow: 'hidden',
            border: '1px solid var(--color-border, #e2e8f0)',
            position: 'relative',
          }}
        >
          {typeof window !== 'undefined' ? (
            <MapContainer
              center={[coords.lat || 28.6139, coords.lng || 77.209]}
              zoom={14}
              scrollWheelZoom={false}
              style={{ height: '100%', width: '100%' }}
            >
              <MapViewUpdater center={[coords.lat || 28.6139, coords.lng || 77.209]} />
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <LocationMarker
                position={coords.hasPin ? [coords.lat, coords.lng] : null}
                onPositionChange={handlePositionChange}
              />
            </MapContainer>
          ) : null}
          {!disabled && (
            <div
              style={{
                position: 'absolute',
                bottom: '8px',
                right: '8px',
                zIndex: 400,
                background: 'rgba(255, 255, 255, 0.9)',
                padding: '4px 8px',
                borderRadius: '4px',
                fontSize: '0.75rem',
                color: '#475569',
                boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
                pointerEvents: 'none',
              }}
            >
              💡 Click anywhere to set pin
            </div>
          )}
        </div>
      ) : null}

      {(manualMode || mapError) && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '0.75rem',
            padding: '1rem',
            background: 'var(--color-surface-2, #f8fafc)',
            borderRadius: 'var(--radius-sm, 8px)',
            border: '1px solid var(--color-border, #e2e8f0)',
          }}
        >
          <div>
            <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#475569' }}>
              Latitude
            </label>
            <input
              type="number"
              step="any"
              value={coords.lat ?? ''}
              onChange={handleManualLatChange}
              disabled={disabled}
              placeholder="e.g. 28.6139"
              style={{
                width: '100%',
                padding: '6px 10px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
              }}
            />
          </div>
          <div>
            <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#475569' }}>
              Longitude
            </label>
            <input
              type="number"
              step="any"
              value={coords.lng ?? ''}
              onChange={handleManualLngChange}
              disabled={disabled}
              placeholder="e.g. 77.2090"
              style={{
                width: '100%',
                padding: '6px 10px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
              }}
            />
          </div>
        </div>
      )}

      {coords.hasPin && (
        <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
          Pinned: {coords.lat}, {coords.lng}
        </p>
      )}
    </div>
  );
}

