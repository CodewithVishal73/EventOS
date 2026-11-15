import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useSearchParams, useNavigate, Link } from 'react-router-dom';
import api from '../lib/api';
import { getEventPack } from '../lib/db';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useToast } from '../context/ToastContext';
import { features } from '../config/features';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  ImageOverlay,
  Popup,
  useMap,
} from 'react-leaflet';
import EmptyState from '../organizer/components/EmptyState';
import SkeletonLoader from '../organizer/components/SkeletonLoader';
import SchematicMap from '../components/map/SchematicMap';
import PlaceSheet from '../components/map/PlaceSheet';
import RouteGuidancePanel from '../components/map/RouteGuidancePanel';

import {
  buildGraph,
  findRoute,
  nearestPlaces,
  isOffRoute,
  progressAlong,
  getFallbackGuidance,
  buildExternalNavLinks,
} from '@shared/routing/index.js';

// Default Leaflet marker icon
const customMarkerIcon = (color = '#2563eb', emoji = '📍') =>
  L.divIcon({
    className: 'custom-leaflet-marker',
    html: `
      <div style="
        background: ${color};
        color: #ffffff;
        width: 32px;
        height: 32px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 16px;
        border: 2px solid #ffffff;
        box-shadow: 0 3px 6px rgba(0,0,0,0.25);
        cursor: pointer;
      ">
        ${emoji}
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });

// Map Controller for flying to places, centering venue, or bounding routes
function MapFlyController({ centerCoords, targetCoords, routePath }) {
  const map = useMap();
  const initialCenteredRef = useRef(false);

  useEffect(() => {
    if (centerCoords && typeof map.setView === 'function' && (!initialCenteredRef.current || (centerCoords[0] !== 28.545 && centerCoords[1] !== 77.192))) {
      const currentZoom = typeof map.getZoom === 'function' ? map.getZoom() : 17;
      map.setView(centerCoords, currentZoom || 17);
      initialCenteredRef.current = true;
    }
  }, [centerCoords, map]);

  useEffect(() => {
    if (targetCoords) {
      map.flyTo([targetCoords.lat, targetCoords.lng], 18, { duration: 0.8 });
    }
  }, [targetCoords, map]);

  useEffect(() => {
    if (routePath && routePath.length > 1) {
      const bounds = L.latLngBounds(routePath.map((p) => [p.lat, p.lng]));
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 19 });
    }
  }, [routePath, map]);

  return null;
}

// 11 Category Chips definition & emoji mapping
export const CATEGORY_EMOJIS = {
  washroom: '🚻',
  food: '🍔',
  'first-aid': '🩺',
  medical: '🩺',
  'help-desk': 'ℹ️',
  'registration-desk': '🎟️',
  parking: '🅿️',
  gate: '🚪',
  charging: '🔋',
  'prayer-quiet-room': '🧘',
  atm: '🏧',
  'accessible-entrance': '♿',
  auditorium: '🎭',
  stage: '🎤',
  hall: '🏛️',
  building: '🏢',
  library: '📚',
  lab: '🔬',
  sports: '⚽',
  other: '📍',
};

const CATEGORY_CHIPS = [
  { id: 'washroom', label: 'Washrooms', emoji: '🚻' },
  { id: 'food', label: 'Food', emoji: '🍔' },
  { id: 'first-aid', label: 'First aid', emoji: '🩺' },
  { id: 'help-desk', label: 'Help desk', emoji: 'ℹ️' },
  { id: 'registration-desk', label: 'Registration', emoji: '🎟️' },
  { id: 'parking', label: 'Parking', emoji: '🅿️' },
  { id: 'gate', label: 'Gates', emoji: '🚪' },
  { id: 'charging', label: 'Charging', emoji: '🔋' },
  { id: 'prayer-quiet-room', label: 'Quiet/prayer', emoji: '🧘' },
  { id: 'atm', label: 'ATM', emoji: '🏧' },
  { id: 'accessible-entrance', label: 'Accessible', emoji: '♿' },
];

export default function EventMapPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const isOnline = useOnlineStatus();
  const toast = useToast();

  // Core Data
  const [event, setEvent] = useState(null);
  const [places, setPlaces] = useState([]);
  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);
  const [overlays, setOverlays] = useState([]);
  const [subEvents, setSubEvents] = useState([]);
  const [packMeta, setPackMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // View Mode: 'tile' | 'schematic'
  const [viewMode, setViewMode] = useState('tile');
  const [tileError, setTileError] = useState(false);

  // Level Switcher: key of current floor (default '0')
  const [currentLevel, setCurrentLevel] = useState('0');

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [showNearestOnly, setShowNearestOnly] = useState(false);

  // Sheet / Selected Place
  const [selectedPlace, setSelectedPlace] = useState(null);

  // Start & Destination Points
  const [startPoint, setStartPoint] = useState(null);
  const [destPoint, setDestPoint] = useState(null);
  const [showStartPointModal, setShowStartPointModal] = useState(false);
  const [showGeoPromptModal, setShowGeoPromptModal] = useState(false);

  // Geolocation state
  const [userLocation, setUserLocation] = useState(null);
  const [geoError, setGeoError] = useState(null);
  const [isOutsideCampus, setIsOutsideCampus] = useState(false);
  const watchIdRef = useRef(null);

  // Navigation Route State
  const [routingProfile, setRoutingProfile] = useState('default');
  const [activeRoute, setActiveRoute] = useState(null);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [hasArrived, setHasArrived] = useState(false);
  const [closureWarnings, setClosureWarnings] = useState([]);
  const [reRouteMessage, setReRouteMessage] = useState(null);
  const [fallbackGuidance, setFallbackGuidance] = useState(null);
  const offRouteCountRef = useRef(0);

  // Map tile settings
  const tileUrl = import.meta.env.VITE_MAP_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
  const tileAttribution = import.meta.env.VITE_MAP_ATTRIBUTION || '&copy; OpenStreetMap contributors';

  // 1. Load Event & Map Data (Online or Offline Pack)
  const loadData = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    let eventData = null;
    let placeList = [];
    let nodeList = [];
    let edgeList = [];
    let overlayList = [];
    let subEventList = [];
    let meta = null;

    // Check offline pack first
    try {
      const cached = await getEventPack(id);
      if (cached?.event) {
        eventData = cached.event;
        subEventList = cached.subEvents || [];
        if (cached.map) {
          placeList = cached.map.places || [];
          nodeList = cached.map.nodes || [];
          edgeList = cached.map.edges || [];
          overlayList = cached.map.overlays || [];
        }
        meta = {
          version: cached.manifest?.version || cached.packVersion || 1,
          updatedAt: cached.manifest?.generatedAt || cached.updatedAt || new Date().toISOString(),
        };
      }
    } catch {
      // IDB unavailable
    }

    if (isOnline) {
      try {
        const [eventRes, mapRes, subRes] = await Promise.all([
          api.get(`/events/${id}`),
          api.get(`/events/${id}/map`).catch(() => ({ data: { data: {} } })),
          api.get(`/events/${id}/sub-events`).catch(() => ({ data: { data: [] } })),
        ]);

        if (eventRes.data.success) {
          eventData = eventRes.data.data;
          subEventList = subRes.data.data || [];
          const mData = mapRes.data.data || {};
          placeList = mData.places || placeList;
          nodeList = mData.nodes || nodeList;
          edgeList = mData.edges || edgeList;
          overlayList = mData.overlays || overlayList;
        }
      } catch (err) {
        if (err.response?.status === 404 && !eventData) {
          setNotFound(true);
        }
      }
    } else if (!eventData) {
      setNotFound(true);
    }

    if (eventData) {
      setEvent(eventData);
      setPlaces(placeList);
      setNodes(nodeList);
      setEdges(edgeList);
      setOverlays(overlayList);
      setSubEvents(subEventList);
      setPackMeta(meta);

      if (eventData.map?.defaultLevel) {
        setCurrentLevel(String(eventData.map.defaultLevel));
      }
    }
    setLoading(false);
  }, [id, isOnline]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Fallback to Schematic automatically if offline or tiles fail
  useEffect(() => {
    if (!isOnline || tileError) {
      setViewMode('schematic');
    }
  }, [isOnline, tileError]);

  // Build routing graph
  const routingGraph = useMemo(() => {
    if (!places.length && !nodes.length) return null;
    return buildGraph({ places, nodes, edges });
  }, [places, nodes, edges]);

  // Available floors from event config
  const levels = useMemo(() => {
    if (event?.map?.levels && event.map.levels.length > 0) {
      return [...event.map.levels].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    }
    return [{ key: '0', label: 'Ground Floor', order: 0 }];
  }, [event]);

  // Active overlay for current level
  const activeOverlay = useMemo(() => {
    return overlays.find((o) => String(o.level ?? '0') === String(currentLevel)) || null;
  }, [overlays, currentLevel]);

  // Deep-link query parameters (?place=, ?from=, ?dest=)
  useEffect(() => {
    const placeIdParam = searchParams.get('place');
    const fromParam = searchParams.get('from');
    const destParam = searchParams.get('dest');

    if (places.length > 0) {
      if (placeIdParam) {
        const found = places.find((p) => p._id === placeIdParam);
        if (found) {
          setSelectedPlace(found);
          if (found.level !== undefined) setCurrentLevel(String(found.level));
        }
      }

      if (fromParam) {
        const fromPlace = places.find((p) => p._id === fromParam);
        if (fromPlace) {
          setStartPoint({
            lat: fromPlace.location.lat,
            lng: fromPlace.location.lng,
            name: fromPlace.name,
            placeId: fromPlace._id,
            level: fromPlace.level ?? '0',
          });
          toast.info(`Start point set to ${fromPlace.name}`);
        }
      }

      if (destParam) {
        const toPlace = places.find((p) => p._id === destParam);
        if (toPlace) {
          setDestPoint({
            lat: toPlace.location.lat,
            lng: toPlace.location.lng,
            name: toPlace.name,
            placeId: toPlace._id,
            level: toPlace.level ?? '0',
          });
        }
      }
    }
  }, [searchParams, places, toast]);

  // Calculate route when startPoint & destPoint are selected
  useEffect(() => {
    if (!routingGraph || !startPoint || !destPoint) {
      setActiveRoute(null);
      setFallbackGuidance(null);
      setClosureWarnings([]);
      return;
    }

    const routeRes = findRoute(routingGraph, startPoint, destPoint, {
      profile: routingProfile,
    });

    if (routeRes.ok) {
      setActiveRoute(routeRes);
      setFallbackGuidance(null);
      setCurrentStepIndex(0);
      setHasArrived(false);
      setClosureWarnings(routeRes.warnings || []);
    } else {
      setActiveRoute(null);
      // Generate fallback straight-line guidance
      const fb = getFallbackGuidance(startPoint, destPoint, destPoint.name);
      setFallbackGuidance(fb);
      toast.warning('No direct walkway path found. Showing approximate compass direction.');
    }
  }, [routingGraph, startPoint, destPoint, routingProfile, toast]);

  // Filter places based on search, category chips, and nearest
  const filteredPlaces = useMemo(() => {
    let list = places;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((p) => {
        const matchName = p.name?.toLowerCase().includes(q);
        const matchDesc = p.description?.toLowerCase().includes(q);
        const matchAlias = Array.isArray(p.aliases) && p.aliases.some((a) => a.toLowerCase().includes(q));
        const matchCategory = p.category?.toLowerCase().includes(q);
        return matchName || matchDesc || matchAlias || matchCategory;
      });
    }

    if (selectedCategory) {
      list = list.filter((p) => p.category === selectedCategory);
    }

    if (showNearestOnly && startPoint && routingGraph) {
      const ranked = nearestPlaces(
        routingGraph,
        startPoint,
        selectedCategory || null,
        3,
        routingProfile
      );
      return ranked.map((r) => ({
        ...r.place,
        distanceMeters: r.distanceMeters,
        durationSeconds: r.durationSeconds,
      }));
    }

    return list;
  }, [places, searchQuery, selectedCategory, showNearestOnly, startPoint, routingGraph, routingProfile]);

  // Geolocation Handler
  const startGeolocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser.');
      return;
    }

    setShowGeoPromptModal(false);

    const isNavigating = Boolean(activeRoute);
    const options = {
      enableHighAccuracy: isNavigating, // Lower power when not navigating
      timeout: 12000,
      maximumAge: 10000,
    };

    if (watchIdRef.current) navigator.geolocation.clearWatch(watchIdRef.current);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        setGeoError(null);

        // Check if accuracy is worse than ~50m
        if (accuracy > 50) {
          setUserLocation(null);
          toast.warning(`GPS accuracy is low (±${Math.round(accuracy)}m). Select a place or scan a QR.`);
          return;
        }

        // Check if outside campus (> 500m from venue coords or event center)
        const campusCenter =
          event?.venue?.lat != null && event?.venue?.lng != null
            ? { lat: Number(event.venue.lat), lng: Number(event.venue.lng) }
            : event?.map?.center || { lat: 28.545, lng: 77.192 };
        const dLat = (latitude - campusCenter.lat) * 111320;
        const dLng = (longitude - campusCenter.lng) * 111320 * Math.cos((campusCenter.lat * Math.PI) / 180);
        const distToCenter = Math.sqrt(dLat * dLat + dLng * dLng);

        if (distToCenter > 500) {
          setIsOutsideCampus(true);
          setUserLocation(null);
        } else {
          setIsOutsideCampus(false);
          setUserLocation({ lat: latitude, lng: longitude, accuracy });
        }

        // Live Off-Route Tracking
        if (activeRoute && !hasArrived) {
          const off = isOffRoute({ lat: latitude, lng: longitude }, activeRoute, 25, 3);
          if (off) {
            offRouteCountRef.current++;
            if (offRouteCountRef.current >= 3) {
              setReRouteMessage('You seem off route. Re-calculating campus path...');
              setStartPoint({ lat: latitude, lng: longitude, name: 'My Location' });
              offRouteCountRef.current = 0;
            }
          } else {
            offRouteCountRef.current = 0;
            setReRouteMessage(null);
            const progress = progressAlong({ lat: latitude, lng: longitude }, activeRoute);
            if (progress.remainingMeters < 10) {
              setHasArrived(true);
            }
          }
        }
      },
      (err) => {
        setGeoError(err.message);
        toast.info('Location access denied or unavailable. Please pick a starting place.');
      },
      options
    );
  };

  useEffect(() => {
    return () => {
      if (watchIdRef.current) navigator.geolocation.clearWatch(watchIdRef.current);
    };
  }, []);

  // Venue coordinates for center
  const mapCenter = useMemo(() => {
    if (event?.venue?.lat != null && event?.venue?.lng != null) {
      const vLat = Number(event.venue.lat);
      const vLng = Number(event.venue.lng);
      if (!isNaN(vLat) && !isNaN(vLng) && (vLat !== 0 || vLng !== 0)) {
        return [vLat, vLng];
      }
    }
    if (event?.map?.center?.lat != null && event?.map?.center?.lng != null) {
      const mLat = Number(event.map.center.lat);
      const mLng = Number(event.map.center.lng);
      if (!isNaN(mLat) && !isNaN(mLng)) {
        return [mLat, mLng];
      }
    }
    if (places && places.length > 0 && places[0].location?.lat && places[0].location?.lng) {
      return [places[0].location.lat, places[0].location.lng];
    }
    return [28.545, 77.192];
  }, [event, places]);

  // Check if campus map or venue coordinates are available
  const hasCoordinates = useMemo(() => {
    return Boolean(
      (event?.venue?.lat != null && event?.venue?.lng != null) ||
      (places && places.length > 0) ||
      (event?.map?.center?.lat != null && event?.map?.center?.lng != null)
    );
  }, [event, places]);

  if (loading) {
    return (
      <div style={{ maxWidth: '1200px', margin: '2rem auto', padding: '0 1rem' }}>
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
          description="The campus wayfinding map for this event cannot be accessed or does not exist."
          action={
            <Link to="/events" className="btn btn-primary btn-sm">
              Discover Other Events
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '1rem 1rem 4rem' }}>
      {/* Top Bar: Back & Mode Switches */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '1rem' }}>
        <div>
          <Link to={`/events/${id}`} style={{ fontSize: '0.85rem', color: '#2563eb', fontWeight: 600 }}>
            ← Back to Event Details
          </Link>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>
            🗺️ {event.name} Wayfinding
          </h1>
        </div>

        {/* Mode & Offline Info */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {features.offline && !isOnline && packMeta && (
            <span style={{ fontSize: '0.75rem', background: '#fef3c7', color: '#92400e', padding: '4px 8px', borderRadius: '6px', fontWeight: 600 }}>
              ⚡ Offline Pack v{packMeta.version}
            </span>
          )}

          {/* Toggle Map / Schematic */}
          <div style={{ display: 'flex', background: '#f1f5f9', padding: '2px', borderRadius: '8px' }}>
            <button
              type="button"
              onClick={() => setViewMode('tile')}
              style={{
                padding: '5px 10px',
                fontSize: '0.78rem',
                fontWeight: viewMode === 'tile' ? 700 : 500,
                border: 'none',
                borderRadius: '6px',
                background: viewMode === 'tile' ? '#ffffff' : 'transparent',
                color: viewMode === 'tile' ? '#2563eb' : '#64748b',
                cursor: 'pointer',
              }}
            >
              🗺️ Tile Map
            </button>
            <button
              type="button"
              onClick={() => setViewMode('schematic')}
              style={{
                padding: '5px 10px',
                fontSize: '0.78rem',
                fontWeight: viewMode === 'schematic' ? 700 : 500,
                border: 'none',
                borderRadius: '6px',
                background: viewMode === 'schematic' ? '#ffffff' : 'transparent',
                color: viewMode === 'schematic' ? '#2563eb' : '#64748b',
                cursor: 'pointer',
              }}
            >
              📐 Schematic (SVG)
            </button>
          </div>
        </div>
      </div>

      {!hasCoordinates ? (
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
          <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>📍</div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.5rem' }}>
            Venue Location: {typeof event.venue === 'object' ? event.venue?.name : event.venue || 'To Be Announced'}
          </h2>
          {typeof event.venue === 'object' && event.venue?.address && (
            <p style={{ color: '#64748b', fontSize: '0.95rem', maxWidth: '400px', margin: '0 auto' }}>
              {event.venue.address}
            </p>
          )}
          <p style={{ color: '#94a3b8', fontSize: '0.85rem', marginTop: '1rem' }}>
            Detailed map coordinates have not been published for this venue yet.
          </p>
        </div>
      ) : (
        <>
          {/* Outside Campus Mode Banner */}
      {isOutsideCampus && (
        <div
          style={{
            padding: '1.25rem',
            background: '#fffbeb',
            borderRadius: '12px',
            border: '1px solid #fde68a',
            marginBottom: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#b45309', fontWeight: 800, fontSize: '1rem' }}>
            <span>🚗</span>
            <span>You appear to be outside the venue premises</span>
          </div>
          <p style={{ fontSize: '0.88rem', color: '#78350f', margin: '6px 0 12px' }}>
            Get external directions to the venue or arrive at designated venue gates and parking areas:
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {buildExternalNavLinks(event.venue || event.map?.center || { lat: 28.545, lng: 77.192, name: event.name }).map((link, idx) => (
              <a
                key={idx}
                href={link.url}
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.8rem' }}
              >
                {link.label} ↗
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Navigation Start Point Banner */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '0.75rem 1rem',
          marginBottom: '1rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.88rem' }}>
          <span>📍</span>
          <span>
            Start Point: <strong>{startPoint?.name || 'Not set (tap to choose)'}</strong>
          </span>
        </div>

        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowGeoPromptModal(true)}
            style={{ fontSize: '0.78rem' }}
          >
            🎯 My Location
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowStartPointModal(true)}
            style={{ fontSize: '0.78rem' }}
          >
            📌 Pick Place
          </button>
          <Link
            to={`/scan?returnTo=/events/${id}/map`}
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '0.78rem' }}
          >
            📷 Scan QR
          </Link>
        </div>
      </div>

      {/* Floor Level Switcher (when event has multi-level floors) */}
      {levels.length > 1 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            marginBottom: '1rem',
            overflowX: 'auto',
            paddingBottom: '4px',
          }}
        >
          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>Floor:</span>
          {levels.map((lvl) => (
            <button
              key={lvl.key}
              type="button"
              onClick={() => setCurrentLevel(String(lvl.key))}
              style={{
                padding: '6px 14px',
                borderRadius: '20px',
                border: '1px solid',
                borderColor: currentLevel === String(lvl.key) ? '#2563eb' : '#cbd5e1',
                background: currentLevel === String(lvl.key) ? '#2563eb' : '#ffffff',
                color: currentLevel === String(lvl.key) ? '#ffffff' : '#334155',
                fontSize: '0.82rem',
                fontWeight: currentLevel === String(lvl.key) ? 700 : 500,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {lvl.label || `Level ${lvl.key}`}
            </button>
          ))}
        </div>
      )}

      {/* Search Input & 11 Category Chips */}
      <div style={{ marginBottom: '1rem', position: 'relative' }}>
        <input
          type="text"
          className="form-control"
          placeholder="🔍 Search places, auditoriums, washrooms, food..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{ marginBottom: '8px' }}
        />

        {searchQuery.trim().length > 0 && filteredPlaces.length > 0 && (
          <div
            style={{
              background: '#ffffff',
              borderRadius: '8px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 10px rgba(0, 0, 0, 0.08)',
              marginBottom: '10px',
              maxHeight: '180px',
              overflowY: 'auto',
              padding: '4px',
              zIndex: 10,
            }}
          >
            {filteredPlaces.slice(0, 6).map((p) => (
              <div
                key={p._id}
                onClick={() => {
                  setSelectedPlace(p);
                  if (p.level !== undefined) setCurrentLevel(String(p.level));
                  setSearchQuery('');
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '0.85rem',
                  transition: 'background 0.1s ease',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = '#f1f5f9')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>{CATEGORY_EMOJIS[p.category] || '📍'}</span>
                  <span style={{ fontWeight: 600, color: '#0f172a' }}>{p.name}</span>
                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>({p.category})</span>
                </div>
                <span
                  style={{
                    fontSize: '0.72rem',
                    padding: '2px 8px',
                    borderRadius: '12px',
                    background: String(p.level ?? '0') === String(currentLevel) ? '#eff6ff' : '#f8fafc',
                    color: String(p.level ?? '0') === String(currentLevel) ? '#2563eb' : '#64748b',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  Level {p.level ?? '0'}
                </span>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '6px' }}>
          <button
            type="button"
            onClick={() => setShowNearestOnly(!showNearestOnly)}
            style={{
              padding: '5px 12px',
              borderRadius: '9999px',
              border: 'none',
              background: showNearestOnly ? '#059669' : '#f1f5f9',
              color: showNearestOnly ? '#ffffff' : '#475569',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            ⚡ Nearest Top 3
          </button>
          {CATEGORY_CHIPS.map((chip) => {
            const isSelected = selectedCategory === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setSelectedCategory(isSelected ? null : chip.id)}
                style={{
                  padding: '5px 12px',
                  borderRadius: '9999px',
                  border: 'none',
                  background: isSelected ? '#2563eb' : '#f1f5f9',
                  color: isSelected ? '#ffffff' : '#475569',
                  fontSize: '0.78rem',
                  fontWeight: isSelected ? 700 : 500,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {chip.emoji} {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Map Viewport (Tile Map vs. Schematic SVG) */}
      <div style={{ marginBottom: '1.25rem' }}>
        {viewMode === 'tile' ? (
          <div
            style={{
              height: '520px',
              borderRadius: '16px',
              overflow: 'hidden',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
            }}
          >
            <MapContainer
              center={mapCenter}
              zoom={17}
              scrollWheelZoom={true}
              style={{ height: '100%', width: '100%' }}
            >
              <TileLayer
                url={tileUrl}
                attribution={tileAttribution}
                eventHandlers={{
                  tileerror: () => setTileError(true),
                }}
              />

              <MapFlyController
                centerCoords={mapCenter}
                targetCoords={selectedPlace?.location || destPoint}
                routePath={activeRoute?.path}
              />

              {/* Floor Overlay (if any) */}
              {activeOverlay?.imageUrl && activeOverlay?.bounds && (
                <ImageOverlay
                  url={activeOverlay.imageUrl}
                  bounds={[
                    [activeOverlay.bounds.south, activeOverlay.bounds.west],
                    [activeOverlay.bounds.north, activeOverlay.bounds.east],
                  ]}
                  opacity={activeOverlay.opacity ?? 0.65}
                />
              )}

              {/* Active Route Polyline */}
              {activeRoute?.path && (
                <Polyline
                  positions={activeRoute.path.map((p) => [p.lat, p.lng])}
                  color="#2563eb"
                  weight={5}
                  dashArray="8 4"
                />
              )}

              {/* Main Venue Marker if coordinates present */}
              {event?.venue?.lat != null && event?.venue?.lng != null && (
                <Marker
                  position={[Number(event.venue.lat), Number(event.venue.lng)]}
                  icon={customMarkerIcon('#dc2626', '🏛️')}
                >
                  <Popup>
                    <div style={{ padding: '4px' }}>
                      <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>
                        {typeof event.venue === 'object' ? event.venue.name : event.venue}
                      </strong>
                      {typeof event.venue === 'object' && event.venue?.address && (
                        <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '2px' }}>
                          {event.venue.address}
                        </div>
                      )}
                    </div>
                  </Popup>
                </Marker>
              )}

              {/* Places Pins for Current Floor */}
              {filteredPlaces
                .filter((p) => String(p.level ?? '0') === String(currentLevel))
                .map((place) => {
                  const emoji = CATEGORY_EMOJIS[place.category] || '📍';
                  const isSelected = place._id === selectedPlace?._id;
                  return (
                    <Marker
                      key={place._id}
                      position={[place.location.lat, place.location.lng]}
                      icon={customMarkerIcon(
                        isSelected ? '#1d4ed8' : '#2563eb',
                        emoji
                      )}
                      eventHandlers={{
                        click: () => setSelectedPlace(place),
                      }}
                    >
                      <Popup>
                        <div style={{ padding: '4px', minWidth: '150px' }}>
                          <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a' }}>
                            {emoji} {place.name}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'capitalize', marginTop: '2px' }}>
                            {place.category} • Level {place.level ?? '0'}
                          </div>
                          {place.description && (
                            <div style={{ fontSize: '0.75rem', color: '#334155', marginTop: '4px' }}>
                              {place.description}
                            </div>
                          )}
                          <button
                            type="button"
                            className="btn btn-primary btn-xs"
                            style={{ marginTop: '8px', width: '100%', fontSize: '0.75rem', padding: '4px 8px' }}
                            onClick={() => setSelectedPlace(place)}
                          >
                            View Details & Directions
                          </button>
                        </div>
                      </Popup>
                    </Marker>
                  );
                })}

              {/* User Geolocation Dot */}
              {userLocation && (
                <Marker
                  position={[userLocation.lat, userLocation.lng]}
                  icon={customMarkerIcon('#3b82f6', '🔵')}
                />
              )}
            </MapContainer>
          </div>
        ) : (
          <SchematicMap
            places={filteredPlaces}
            nodes={nodes}
            edges={edges}
            overlay={activeOverlay}
            route={activeRoute}
            startPoint={startPoint}
            destPoint={destPoint}
            selectedPlaceId={selectedPlace?._id}
            onSelectPlace={(p) => setSelectedPlace(p)}
            userLocation={userLocation}
            currentLevel={currentLevel}
          />
        )}
      </div>

      {/* Fallback Guidance Card (Straight-Line Compass) */}
      {fallbackGuidance && (
        <div
          style={{
            padding: '1rem',
            background: '#eff6ff',
            borderRadius: '12px',
            border: '1px solid #bfdbfe',
            marginBottom: '1rem',
          }}
        >
          <div style={{ fontWeight: 800, color: '#1e40af', fontSize: '0.95rem' }}>
            🧭 Compass Guidance: {fallbackGuidance.text}
          </div>
          <div style={{ fontSize: '0.82rem', color: '#3b82f6', marginTop: '2px' }}>
            Straight-line bearing: {fallbackGuidance.bearing}° • Distance: ~{Math.round(fallbackGuidance.distanceMeters)} m
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
            {fallbackGuidance.externalLinks?.map((link, idx) => (
              <a
                key={idx}
                href={link.url}
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.78rem' }}
              >
                {link.label} ↗
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Navigation Guidance Panel (When route is active) */}
      {activeRoute && (
        <RouteGuidancePanel
          route={activeRoute}
          currentStepIndex={currentStepIndex}
          profile={routingProfile}
          onChangeProfile={(prof) => setRoutingProfile(prof)}
          onCancel={() => {
            setActiveRoute(null);
            setDestPoint(null);
          }}
          onNextAgenda={() => navigate(`/events/${id}/my-day`)}
          hasArrived={hasArrived}
          closureWarnings={closureWarnings}
          reRouteMessage={reRouteMessage}
        />
      )}

      {/* Place Sheet (Details Drawer) */}
      <PlaceSheet
        place={selectedPlace}
        eventId={id}
        upcomingSubEvents={subEvents.filter(
          (s) => s.place === selectedPlace?._id || s.venueName === selectedPlace?.name
        )}
        onClose={() => setSelectedPlace(null)}
        onNavigate={(place) => {
          setSelectedPlace(null);
          setDestPoint({
            lat: place.location.lat,
            lng: place.location.lng,
            name: place.name,
            placeId: place._id,
            level: place.level ?? '0',
          });
          if (!startPoint) {
            setShowStartPointModal(true);
          }
        }}
      />

      {/* Start Point Selection Modal */}
      {showStartPointModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1100,
            background: 'rgba(15, 23, 42, 0.5)',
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
              padding: '1.5rem',
              maxWidth: '480px',
              width: '100%',
              maxHeight: '80vh',
              overflowY: 'auto',
            }}
          >
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.75rem' }}>
              Where are you starting from?
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
              Select your current location on campus to compute walkway directions:
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {places.map((p) => (
                <button
                  key={p._id}
                  type="button"
                  onClick={() => {
                    setStartPoint({
                      lat: p.location.lat,
                      lng: p.location.lng,
                      name: p.name,
                      placeId: p._id,
                      level: p.level ?? '0',
                    });
                    setShowStartPointModal(false);
                  }}
                  style={{
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    background: '#f8fafc',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a' }}>{p.name}</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    Level {p.level ?? '0'} • {p.category}
                  </div>
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-full"
              style={{ marginTop: '1rem' }}
              onClick={() => setShowStartPointModal(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Geolocation Pre-Permission Explanation Modal */}
      {showGeoPromptModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1100,
            background: 'rgba(15, 23, 42, 0.5)',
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
              padding: '1.5rem',
              maxWidth: '440px',
              width: '100%',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '2.5rem', marginBottom: '8px' }}>🛰️</div>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.5rem' }}>
              Enable Campus Geolocation
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#475569', lineHeight: 1.5, marginBottom: '1.25rem' }}>
              EventOS uses your device GPS to locate you on campus and provide step-by-step walkway directions.
              <strong> Your location is computed 100% on your device and is never transmitted to our servers.</strong>
            </p>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: 1 }}
                onClick={() => setShowGeoPromptModal(false)}
              >
                Not Now
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={startGeolocation}
              >
                Allow & Locate
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
