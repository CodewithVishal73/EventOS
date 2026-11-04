import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  ImageOverlay,
  useMap,
  useMapEvents,
  Popup,
  Tooltip,
} from 'react-leaflet';
import api from '../../../lib/api';
import { useToast } from '../../../context/ToastContext';
import FormField from '../FormField';
import SkeletonLoader from '../SkeletonLoader';
import {
  buildGraph,
  findRoute,
  generateCoverageReport,
  getFallbackGuidance,
  buildExternalNavLinks,
} from '@shared/routing/index.js';

// Custom icon for pinned main venue location
const venueMarkerIcon = L.divIcon({
  className: 'custom-venue-marker',
  html: `
    <div style="
      display: flex;
      align-items: center;
      justify-content: center;
      width: 38px;
      height: 38px;
      border-radius: 50%;
      background: #dc2626;
      color: #ffffff;
      box-shadow: 0 4px 12px rgba(220, 38, 38, 0.45);
      border: 3px solid #ffffff;
      font-size: 20px;
    ">
      📍
    </div>
  `,
  iconSize: [38, 38],
  iconAnchor: [19, 19],
  popupAnchor: [0, -19],
});

// Fix default icon for basic markers if needed
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Category emoji dictionary
const CATEGORY_EMOJIS = {
  building: '🏢',
  venue: '📍',
  washroom: '🚻',
  food: '🍔',
  'first-aid': '🩺',
  'help-desk': 'ℹ️',
  'registration-desk': '🎟️',
  parking: '🅿️',
  gate: '🚪',
  atm: '🏧',
  charging: '🔋',
  'prayer-quiet-room': '🧘',
  'accessible-entrance': '♿',
  lift: '🛗',
  stairs: '🪜',
  other: '📌',
};

const CATEGORIES = Object.keys(CATEGORY_EMOJIS);

// Node kind labels & icons
const NODE_KINDS = {
  junction: { label: 'Junction', icon: '⚪' },
  entrance: { label: 'Entrance', icon: '🚪' },
  stairs: { label: 'Stairs', icon: '🪜' },
  lift: { label: 'Lift', icon: '🛗' },
  ramp: { label: 'Ramp', icon: '♿' },
  door: { label: 'Door', icon: '🚪' },
  access: { label: 'Access Point', icon: '🔷' },
};

// Component to handle map clicks and viewport controls
function MapController({
  activeTool,
  onMapClick,
  flyToCoords,
  onFlyComplete,
}) {
  const map = useMap();

  useMapEvents({
    click(e) {
      onMapClick(e.latlng);
    },
  });

  useEffect(() => {
    if (flyToCoords) {
      map.flyTo([flyToCoords.lat, flyToCoords.lng], flyToCoords.zoom || 19, { duration: 1.2 });
      if (onFlyComplete) onFlyComplete();
    }
  }, [flyToCoords, map, onFlyComplete]);

  return null;
}

export const mapDataCache = new Map();
export const MAP_CACHE_TTL = 30000;

export const clearMapDataCache = (eventId = null) => {
  if (eventId) {
    mapDataCache.delete(eventId);
  } else {
    mapDataCache.clear();
  }
};

export default function MapEditor({ event, permissions = [], userRole = '', onMapPublished }) {
  const toast = useToast();
  const canManage = permissions.includes('map:manage') || userRole === 'admin';

  // Venue coordinates from event (synced with Details tab)
  const venueLat = event.venue && typeof event.venue === 'object' && event.venue.lat != null && !isNaN(event.venue.lat) ? Number(event.venue.lat) : null;
  const venueLng = event.venue && typeof event.venue === 'object' && event.venue.lng != null && !isNaN(event.venue.lng) ? Number(event.venue.lng) : null;

  const initialCenter = (venueLat != null && venueLng != null)
    ? { lat: venueLat, lng: venueLng }
    : (event.map?.center || { lat: 28.6139, lng: 77.209 });

  // Config & Level State
  const [config, setConfig] = useState({
    center: initialCenter,
    zoom: event.map?.zoom || 17,
    bounds: event.map?.bounds || null,
    levels: event.map?.levels?.length
      ? event.map.levels
      : [
          { key: 0, label: 'Ground Floor (Level 0)', order: 0 },
          { key: 1, label: 'First Floor (Level 1)', order: 1 },
        ],
    defaultLevel: event.map?.defaultLevel ?? 0,
  });

  const [currentLevel, setCurrentLevel] = useState(config.defaultLevel);

  // Sync map center if event.venue coordinates change from Details tab
  useEffect(() => {
    if (venueLat != null && venueLng != null) {
      setConfig((prev) => ({
        ...prev,
        center: { lat: venueLat, lng: venueLng },
      }));
      setFlyToTarget({ lat: venueLat, lng: venueLng, zoom: 17 });
    }
  }, [venueLat, venueLng]);

  // Entities State
  const [places, setPlaces] = useState([]);
  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);
  const [overlays, setOverlays] = useState([]);

  // Editor Tools & Selection State
  // Modes: 'select' | 'add_place' | 'draw_path' | 'edit_nodes' | 'add_connector' | 'toggle_closure' | 'overlays'
  const [activeTool, setActiveTool] = useState('select');
  const [selectedItem, setSelectedItem] = useState(null); // { type: 'place' | 'node' | 'edge', data: object }
  const [drawFromNode, setDrawFromNode] = useState(null); // Node clicked to begin new edge

  // History Stack for Undo / Redo
  const [history, setHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [isGraphDirty, setIsGraphDirty] = useState(false);

  // Loading & Diagnostics State
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [diagnostics, setDiagnostics] = useState(null);
  const [validating, setValidating] = useState(false);
  const [activeSidebarTab, setActiveSidebarTab] = useState('places'); // 'places' | 'graph' | 'route_tester' | 'diagnostics' | 'overlays'
  const [flyToTarget, setFlyToTarget] = useState(null);

  // Routing Engine & Route Tester State (Prompt 14)
  const [routeOriginId, setRouteOriginId] = useState('');
  const [routeDestId, setRouteDestId] = useState('');
  const [routeProfile, setRouteProfile] = useState('default'); // 'default' | 'stepFree' | 'avoidStairs'
  const [testRouteResult, setTestRouteResult] = useState(null);
  const [coverageReport, setCoverageReport] = useState(null);
  const [isCalculatingCoverage, setIsCalculatingCoverage] = useState(false);
  const [testerViewMode, setTesterViewMode] = useState('route'); // 'route' | 'coverage'

  // Memoized Indexed Graph for pure client-side routing
  const routingGraph = useMemo(() => {
    return buildGraph({ nodes, edges, places, levels: config.levels });
  }, [nodes, edges, places, config.levels]);

  // Filter States
  const [placeSearch, setPlaceSearch] = useState('');
  const [placeCategoryFilter, setPlaceCategoryFilter] = useState('all');

  // Modals State
  const [showPlaceModal, setShowPlaceModal] = useState(false);
  const [editingPlace, setEditingPlace] = useState(null);
  const [placeForm, setPlaceForm] = useState({
    name: '',
    aliases: '',
    category: 'venue',
    description: '',
    lat: '',
    lng: '',
    level: 0,
    status: 'open',
    statusReason: '',
    visibility: 'public',
    stepFree: false,
    accessibleWashroom: false,
    lift: false,
    ramp: false,
    accessibilityNotes: '',
  });

  const [showClosureModal, setShowClosureModal] = useState(false);
  const [closureTargetEdge, setClosureTargetEdge] = useState(null);
  const [closureReason, setClosureReason] = useState('Maintenance work in progress');
  const [closureUntil, setClosureUntil] = useState('');

  const [showConnectorModal, setShowConnectorModal] = useState(false);
  const [connectorSourceNode, setConnectorSourceNode] = useState(null);
  const [connectorTargetLevel, setConnectorTargetLevel] = useState(1);
  const [connectorKind, setConnectorKind] = useState('stairs');

  const [showOverlayModal, setShowOverlayModal] = useState(false);
  const [overlayForm, setOverlayForm] = useState({
    name: '',
    level: 0,
    opacity: 0.7,
    north: '',
    south: '',
    east: '',
    west: '',
    file: null,
  });

  const [showPublishModal, setShowPublishModal] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);

  // Initial Fetch
  const loadMapData = useCallback(async (force = false) => {
    const cached = mapDataCache.get(event._id);
    if (!force && cached && Date.now() - cached.time < MAP_CACHE_TTL) {
      if (cached.config) {
        setConfig((prev) => ({ ...prev, ...cached.config }));
        if (cached.config.defaultLevel !== undefined) {
          setCurrentLevel(cached.config.defaultLevel);
        }
      }
      if (cached.places) setPlaces(cached.places);
      if (cached.nodes && cached.edges) {
        setNodes(cached.nodes);
        setEdges(cached.edges);
        setHistory([{ nodes: cached.nodes, edges: cached.edges }]);
        setHistoryIndex(0);
        setIsGraphDirty(false);
      }
      if (cached.overlays) setOverlays(cached.overlays);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(false);
    try {
      const results = await Promise.allSettled([
        api.get(`/organizer/events/${event._id}/map/config`),
        api.get(`/organizer/events/${event._id}/map/places`),
        api.get(`/organizer/events/${event._id}/map/graph`),
        api.get(`/organizer/events/${event._id}/map/overlays`),
      ]);

      const [configRes, placesRes, graphRes, overlaysRes] = results;

      const loadedConfig = configRes.status === 'fulfilled' ? configRes.value.data?.data : null;
      const loadedPlaces = placesRes.status === 'fulfilled' && Array.isArray(placesRes.value.data?.data) ? placesRes.value.data.data : [];
      const loadedNodes = graphRes.status === 'fulfilled' && Array.isArray(graphRes.value.data?.data?.nodes) ? graphRes.value.data.data.nodes : [];
      const loadedEdges = graphRes.status === 'fulfilled' && Array.isArray(graphRes.value.data?.data?.edges) ? graphRes.value.data.data.edges : [];
      const loadedOverlays = overlaysRes.status === 'fulfilled' && Array.isArray(overlaysRes.value.data?.data) ? overlaysRes.value.data.data : [];

      if (loadedConfig) {
        setConfig((prev) => ({ ...prev, ...loadedConfig }));
        if (loadedConfig.defaultLevel !== undefined) {
          setCurrentLevel(loadedConfig.defaultLevel);
        }
      }
      if (loadedPlaces) {
        setPlaces(loadedPlaces);
      }
      if (loadedNodes.length || loadedEdges.length) {
        setNodes(loadedNodes);
        setEdges(loadedEdges);
        setHistory([{ nodes: loadedNodes, edges: loadedEdges }]);
        setHistoryIndex(0);
        setIsGraphDirty(false);
      }
      if (loadedOverlays) {
        setOverlays(loadedOverlays);
      }

      mapDataCache.set(event._id, {
        config: loadedConfig,
        places: loadedPlaces,
        nodes: loadedNodes,
        edges: loadedEdges,
        overlays: loadedOverlays,
        time: Date.now(),
      });

      const allFailed = results.every((r) => r.status === 'rejected');
      if (allFailed) {
        setLoadError(true);
      }
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [event._id]);

  useEffect(() => {
    loadMapData();
  }, [loadMapData]);

  // Prompt on browser close if unsaved graph
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (isGraphDirty) {
        e.preventDefault();
        e.returnValue = 'You have unsaved map graph changes. Leave anyway?';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isGraphDirty]);

  // Record graph state to history for undo / redo
  const pushGraphHistory = useCallback((newNodes, newEdges) => {
    setNodes(newNodes);
    setEdges(newEdges);
    setIsGraphDirty(true);
    setHistory((prev) => {
      const truncated = prev.slice(0, historyIndex + 1);
      return [...truncated, { nodes: newNodes, edges: newEdges }];
    });
    setHistoryIndex((prev) => prev + 1);
  }, [historyIndex]);

  const handleUndo = () => {
    if (historyIndex > 0) {
      const newIdx = historyIndex - 1;
      setHistoryIndex(newIdx);
      setNodes(history[newIdx].nodes);
      setEdges(history[newIdx].edges);
      setIsGraphDirty(true);
      toast.info('Undo graph change');
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const newIdx = historyIndex + 1;
      setHistoryIndex(newIdx);
      setNodes(history[newIdx].nodes);
      setEdges(history[newIdx].edges);
      setIsGraphDirty(true);
      toast.info('Redo graph change');
    }
  };

  // Keyboard shortcut for Undo/Redo
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          e.preventDefault();
          handleRedo();
        } else {
          e.preventDefault();
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [historyIndex, history]);

  // Save graph changes to server
  const handleSaveGraph = async () => {
    try {
      const res = await api.put(`/organizer/events/${event._id}/map/graph`, {
        nodes,
        edges,
      });
      if (res.data?.success) {
        toast.success(`Walkway graph saved successfully (${res.data.data.edgesCount} edges)`);
        setIsGraphDirty(false);
        // Refresh diagnostics
        runDiagnostics();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save graph');
    }
  };

  // Diagnostics check
  const runDiagnostics = async () => {
    setValidating(true);
    try {
      const res = await api.post(`/organizer/events/${event._id}/map/validate-graph`);
      if (res.data?.success) {
        setDiagnostics(res.data.data);
        if (res.data.data.valid) {
          toast.success('Graph validation passed with no blocking errors!');
        } else {
          toast.error(`Validation found ${res.data.data.errors.length} issue(s)`);
        }
      }
    } catch (err) {
      toast.error('Diagnostics failed: ' + (err.response?.data?.message || err.message));
    } finally {
      setValidating(false);
    }
  };

  // Click on map canvas
  const handleMapCanvasClick = (latlng) => {
    const roundedLat = Math.round(latlng.lat * 1000000) / 1000000;
    const roundedLng = Math.round(latlng.lng * 1000000) / 1000000;

    if (activeTool === 'add_place') {
      openAddPlaceModal(roundedLat, roundedLng);
    } else if (activeTool === 'draw_path') {
      // Create new node and connect if drawFromNode exists
      const newNodeId = 'node_' + Math.random().toString(36).substring(2, 9);
      const newNode = {
        nodeId: newNodeId,
        location: { lat: roundedLat, lng: roundedLng },
        level: currentLevel,
        kind: 'junction',
        name: `Node ${nodes.length + 1}`,
      };

      const updatedNodes = [...nodes, newNode];
      let updatedEdges = [...edges];

      if (drawFromNode) {
        const newEdgeId = `edge_${drawFromNode.nodeId}_${newNodeId}`;
        const newEdge = {
          edgeId: newEdgeId,
          from: drawFromNode.nodeId,
          to: newNodeId,
          bidirectional: true,
          accessible: true,
          kind: 'path',
          indoor: false,
          closed: { isClosed: false },
        };
        updatedEdges.push(newEdge);
      }

      pushGraphHistory(updatedNodes, updatedEdges);
      setDrawFromNode(newNode);
      toast.info(drawFromNode ? 'Path segment added' : 'Started new path. Click next point.');
    } else if (activeTool === 'select') {
      setSelectedItem(null);
    }
  };

  // Route Tester Handlers (Prompt 14)
  const handleCalculateRoute = useCallback(() => {
    if (!routeOriginId || !routeDestId) {
      toast.warning('Please select both origin and destination places.');
      return;
    }
    if (routeOriginId === routeDestId) {
      toast.warning('Origin and destination cannot be the same place.');
      return;
    }

    const originPlace = places.find((p) => p._id === routeOriginId || p.id === routeOriginId);
    const destPlace = places.find((p) => p._id === routeDestId || p.id === routeDestId);

    if (!originPlace || !destPlace) {
      toast.error('Selected place not found.');
      return;
    }

    const route = findRoute(routingGraph, originPlace, destPlace, { profile: routeProfile });
    setTestRouteResult(route);

    if (route.ok && route.path?.length > 0) {
      setFlyToTarget({ lat: route.path[0].lat, lng: route.path[0].lng, zoom: 18 });
    }
  }, [routeOriginId, routeDestId, routeProfile, routingGraph, places, toast]);

  const handleSwapRoutePoints = () => {
    const prevOrigin = routeOriginId;
    setRouteOriginId(routeDestId);
    setRouteDestId(prevOrigin);
    if (testRouteResult) {
      setTestRouteResult(null);
    }
  };

  const handleClearTestRoute = () => {
    setTestRouteResult(null);
  };

  const handleGenerateCoverage = useCallback(() => {
    setIsCalculatingCoverage(true);
    setTimeout(() => {
      try {
        const report = generateCoverageReport(routingGraph, places);
        setCoverageReport(report);
      } catch (err) {
        toast.error('Failed to compute coverage: ' + err.message);
      } finally {
        setIsCalculatingCoverage(false);
      }
    }, 50);
  }, [routingGraph, places, toast]);

  const handleSelectDetourOutlier = (outlier) => {
    const oId = outlier.from._id || outlier.from.id;
    const dId = outlier.to._id || outlier.to.id;
    setRouteOriginId(oId);
    setRouteDestId(dId);
    setTesterViewMode('route');
    const route = findRoute(routingGraph, outlier.from, outlier.to, { profile: 'default' });
    setTestRouteResult(route);
    setFlyToTarget({ lat: outlier.from.location.lat, lng: outlier.from.location.lng, zoom: 18 });
  };

  const handleSelectStairsOnlyPlace = (item) => {
    setFlyToTarget({ lat: item.place.location.lat, lng: item.place.location.lng, zoom: 19 });
    toast.info(`${item.place.name} has no step-free route (only accessible via stairs)`);
  };

  // Place Modal Helpers
  const openAddPlaceModal = (lat = null, lng = null) => {
    setEditingPlace(null);
    setPlaceForm({
      name: '',
      aliases: '',
      category: 'venue',
      description: '',
      lat: lat ?? config.center?.lat ?? 28.6139,
      lng: lng ?? config.center?.lng ?? 77.209,
      level: currentLevel,
      status: 'open',
      statusReason: '',
      visibility: 'public',
      stepFree: false,
      accessibleWashroom: false,
      lift: false,
      ramp: false,
      accessibilityNotes: '',
    });
    setShowPlaceModal(true);
  };

  const openEditPlaceModal = (place) => {
    setEditingPlace(place);
    setPlaceForm({
      name: place.name || '',
      aliases: Array.isArray(place.aliases) ? place.aliases.join(', ') : '',
      category: place.category || 'venue',
      description: place.description || '',
      lat: place.location?.lat ?? '',
      lng: place.location?.lng ?? '',
      level: place.level ?? currentLevel,
      status: place.status || 'open',
      statusReason: place.statusReason || '',
      visibility: place.visibility || 'public',
      stepFree: Boolean(place.accessibility?.stepFree),
      accessibleWashroom: Boolean(place.accessibility?.accessibleWashroom),
      lift: Boolean(place.accessibility?.lift),
      ramp: Boolean(place.accessibility?.ramp),
      accessibilityNotes: place.accessibility?.notes || '',
    });
    setShowPlaceModal(true);
  };

  const handleSavePlace = async (e) => {
    e.preventDefault();
    if (!placeForm.name.trim()) {
      toast.error('Place name is required');
      return;
    }
    const lat = parseFloat(placeForm.lat);
    const lng = parseFloat(placeForm.lng);
    if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      toast.error('Valid Latitude (-90..90) and Longitude (-180..180) are required');
      return;
    }

    const payload = {
      name: placeForm.name.trim(),
      aliases: placeForm.aliases ? placeForm.aliases.split(',').map((s) => s.trim()).filter(Boolean) : [],
      category: placeForm.category,
      description: placeForm.description.trim() || undefined,
      location: { lat: Math.round(lat * 1000000) / 1000000, lng: Math.round(lng * 1000000) / 1000000 },
      level: parseInt(placeForm.level, 10),
      status: placeForm.status,
      statusReason: placeForm.statusReason || undefined,
      visibility: placeForm.visibility,
      accessibility: {
        stepFree: placeForm.stepFree,
        accessibleWashroom: placeForm.accessibleWashroom,
        lift: placeForm.lift,
        ramp: placeForm.ramp,
        notes: placeForm.accessibilityNotes.trim() || undefined,
      },
    };

    try {
      if (editingPlace) {
        const res = await api.put(`/organizer/events/${event._id}/map/places/${editingPlace._id}`, payload);
        toast.success(`Place "${res.data.data.name}" updated`);
        setPlaces((prev) => prev.map((p) => (p._id === editingPlace._id ? res.data.data : p)));
      } else {
        const res = await api.post(`/organizer/events/${event._id}/map/places`, payload);
        toast.success(`Place "${res.data.data.name}" created`);
        setPlaces((prev) => [...prev, res.data.data]);
      }
      setShowPlaceModal(false);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save place');
    }
  };

  const handleDeletePlace = async (placeId) => {
    if (!window.confirm('Are you sure you want to delete this place?')) return;
    try {
      await api.delete(`/organizer/events/${event._id}/map/places/${placeId}`);
      toast.success('Place deleted');
      setPlaces((prev) => prev.filter((p) => p._id !== placeId));
      if (selectedItem?.data?._id === placeId) setSelectedItem(null);
    } catch (err) {
      toast.error('Failed to delete place');
    }
  };

  // Node & Edge Handlers
  const handleNodeClick = (node, e) => {
    if (e && e.originalEvent) e.originalEvent.stopPropagation();

    if (activeTool === 'select' || activeTool === 'edit_nodes') {
      setSelectedItem({ type: 'node', data: node });
    } else if (activeTool === 'draw_path') {
      if (!drawFromNode) {
        setDrawFromNode(node);
        toast.info(`Connecting from "${node.name || node.nodeId}". Click another node or map point.`);
      } else if (drawFromNode.nodeId !== node.nodeId) {
        // Connect existing nodes
        const edgeId = `edge_${drawFromNode.nodeId}_${node.nodeId}`;
        const newEdge = {
          edgeId,
          from: drawFromNode.nodeId,
          to: node.nodeId,
          bidirectional: true,
          accessible: true,
          kind: 'path',
          indoor: false,
          closed: { isClosed: false },
        };
        pushGraphHistory(nodes, [...edges, newEdge]);
        setDrawFromNode(node);
        toast.success('Connected nodes with path edge');
      }
    } else if (activeTool === 'add_connector') {
      setConnectorSourceNode(node);
      setConnectorTargetLevel(currentLevel === 0 ? 1 : 0);
      setShowConnectorModal(true);
    }
  };

  const handleNodeDragEnd = (nodeId, e) => {
    const latlng = e.target.getLatLng();
    const roundedLat = Math.round(latlng.lat * 1000000) / 1000000;
    const roundedLng = Math.round(latlng.lng * 1000000) / 1000000;

    const newNodes = nodes.map((n) =>
      n.nodeId === nodeId ? { ...n, location: { lat: roundedLat, lng: roundedLng } } : n
    );
    pushGraphHistory(newNodes, edges);
    toast.info('Node moved');
  };

  const handleDeleteNode = (nodeId) => {
    const newNodes = nodes.filter((n) => n.nodeId !== nodeId);
    const newEdges = edges.filter((e) => e.from !== nodeId && e.to !== nodeId);
    pushGraphHistory(newNodes, newEdges);
    setSelectedItem(null);
    toast.success('Node and connected edges removed');
  };

  // Path Edge Click
  const handleEdgeClick = (edge, e) => {
    if (e && e.originalEvent) e.originalEvent.stopPropagation();
    if (activeTool === 'toggle_closure') {
      setClosureTargetEdge(edge);
      setClosureReason(edge.closed?.reason || 'Maintenance work in progress');
      setClosureUntil(edge.closed?.until ? new Date(edge.closed.until).toISOString().slice(0, 16) : '');
      setShowClosureModal(true);
    } else if (activeTool === 'select') {
      setSelectedItem({ type: 'edge', data: edge });
    }
  };

  const handleToggleClosureConfirm = () => {
    if (!closureTargetEdge) return;
    const isCurrentlyClosed = Boolean(closureTargetEdge.closed?.isClosed);
    const updatedEdges = edges.map((e) => {
      if (e.edgeId === closureTargetEdge.edgeId) {
        return {
          ...e,
          closed: {
            isClosed: !isCurrentlyClosed,
            reason: !isCurrentlyClosed ? closureReason : undefined,
            until: !isCurrentlyClosed && closureUntil ? new Date(closureUntil).toISOString() : undefined,
          },
        };
      }
      return e;
    });

    pushGraphHistory(nodes, updatedEdges);
    toast.success(!isCurrentlyClosed ? 'Path closed with reason' : 'Path reopened');
    setShowClosureModal(false);
  };

  const handleDeleteEdge = (edgeId) => {
    const newEdges = edges.filter((e) => e.edgeId !== edgeId);
    pushGraphHistory(nodes, newEdges);
    setSelectedItem(null);
    toast.success('Path edge removed');
  };

  // Add Multi-level Connector (Stairs/Lift)
  const handleCreateConnector = () => {
    if (!connectorSourceNode) return;
    const group = `connector_${connectorKind}_${Math.random().toString(36).substring(2, 7)}`;
    const targetNodeId = `node_${connectorKind}_L${connectorTargetLevel}_${Math.random().toString(36).substring(2, 7)}`;

    // Update source node with connectorGroup and kind
    const updatedSource = {
      ...connectorSourceNode,
      kind: connectorKind,
      connectorGroup: group,
    };

    // Target node on target level at same coordinates
    const targetNode = {
      nodeId: targetNodeId,
      location: { ...connectorSourceNode.location },
      level: connectorTargetLevel,
      kind: connectorKind,
      name: `${NODE_KINDS[connectorKind]?.label || 'Connector'} (L${connectorTargetLevel})`,
      connectorGroup: group,
    };

    // Connecting edge across levels
    const connectorEdge = {
      edgeId: `edge_${connectorSourceNode.nodeId}_${targetNodeId}`,
      from: connectorSourceNode.nodeId,
      to: targetNodeId,
      bidirectional: true,
      accessible: connectorKind === 'lift' || connectorKind === 'ramp',
      kind: connectorKind,
      indoor: true,
      lengthMeters: 10, // fixed default vertical displacement length
      closed: { isClosed: false },
    };

    const newNodes = nodes.map((n) => (n.nodeId === connectorSourceNode.nodeId ? updatedSource : n));
    newNodes.push(targetNode);

    pushGraphHistory(newNodes, [...edges, connectorEdge]);
    toast.success(`Created ${connectorKind} connector linking Level ${connectorSourceNode.level} & ${connectorTargetLevel}`);
    setShowConnectorModal(false);
  };

  // Overlay Upload Handler
  const handleUploadOverlay = async (e) => {
    e.preventDefault();
    if (!overlayForm.file) {
      toast.error('Please choose an image file');
      return;
    }
    const north = parseFloat(overlayForm.north);
    const south = parseFloat(overlayForm.south);
    const east = parseFloat(overlayForm.east);
    const west = parseFloat(overlayForm.west);

    if (isNaN(north) || isNaN(south) || isNaN(east) || isNaN(west)) {
      toast.error('North, South, East, and West boundary coordinates are required');
      return;
    }

    const formData = new FormData();
    formData.append('name', overlayForm.name || 'Floor Plan Overlay');
    formData.append('level', overlayForm.level);
    formData.append('opacity', overlayForm.opacity);
    formData.append('north', north);
    formData.append('south', south);
    formData.append('east', east);
    formData.append('west', west);
    formData.append('file', overlayForm.file);

    try {
      const res = await api.post(`/organizer/events/${event._id}/map/overlays`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Floor-plan overlay uploaded');
      setOverlays((prev) => [...prev, res.data.data]);
      setShowOverlayModal(false);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload overlay');
    }
  };

  const handleDeleteOverlay = async (overlayId) => {
    if (!window.confirm('Delete this floor-plan overlay?')) return;
    try {
      await api.delete(`/organizer/events/${event._id}/map/overlays/${overlayId}`);
      toast.success('Overlay deleted');
      setOverlays((prev) => prev.filter((o) => o._id !== overlayId));
    } catch (err) {
      toast.error('Failed to delete overlay');
    }
  };

  // Publish Map Update
  const handlePublishMap = async () => {
    setPublishing(true);
    try {
      const res = await api.post(`/organizer/events/${event._id}/map/publish`);
      if (res.data?.success) {
        toast.success(`Map published! Pack Version: ${res.data.data.packVersion}`);
        setShowPublishModal(false);
        if (onMapPublished) onMapPublished(res.data.data);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to publish map');
    } finally {
      setPublishing(false);
    }
  };

  // GeoJSON Export
  const handleExportGeoJSON = async () => {
    try {
      const res = await api.get(`/organizer/events/${event._id}/map/geojson`);
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(res.data.data, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute('download', `${event.title || 'event'}-map.geojson`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      toast.success('Exported GeoJSON FeatureCollection');
    } catch (err) {
      toast.error('Failed to export GeoJSON');
    }
  };

  // GeoJSON Import
  const handleImportGeoJSONFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await api.post(`/organizer/events/${event._id}/map/geojson`, {
        geojson: parsed,
        level: currentLevel,
      });
      if (res.data?.success) {
        toast.success(`Imported ${res.data.data.importedPlaces} places and ${res.data.data.importedNodes} nodes`);
        loadMapData();
      }
    } catch (err) {
      toast.error('Invalid GeoJSON: ' + (err.response?.data?.message || err.message));
    }
  };

  // OSM Import
  const handleImportOSM = async () => {
    if (!window.confirm('Import nearby public walkways from OpenStreetMap into this event?')) return;
    try {
      const res = await api.post(`/organizer/events/${event._id}/map/osm-import`, {
        level: currentLevel,
      });
      if (res.data?.success) {
        toast.success(`Imported ${res.data.data.nodesCount} nodes and ${res.data.data.edgesCount} edges from OSM`);
        loadMapData();
      }
    } catch (err) {
      toast.error('OSM import failed: ' + (err.response?.data?.message || err.message));
    }
  };

  // Filtered views by level and search
  const visiblePlaces = useMemo(() => {
    return (Array.isArray(places) ? places : []).filter((p) => {
      const matchesLevel = String(p.level) === String(currentLevel);
      const matchesCategory = placeCategoryFilter === 'all' || p.category === placeCategoryFilter;
      const matchesSearch =
        !placeSearch.trim() ||
        p.name.toLowerCase().includes(placeSearch.toLowerCase()) ||
        (p.aliases && p.aliases.some((a) => a.toLowerCase().includes(placeSearch.toLowerCase())));
      return matchesLevel && matchesCategory && matchesSearch;
    });
  }, [places, currentLevel, placeCategoryFilter, placeSearch]);

  const levelNodes = useMemo(() => {
    return (Array.isArray(nodes) ? nodes : []).filter((n) => String(n.level) === String(currentLevel));
  }, [nodes, currentLevel]);

  // Nodes map for fast edge endpoint lookup
  const nodesMap = useMemo(() => {
    const m = new Map();
    (Array.isArray(nodes) ? nodes : []).forEach((n) => m.set(n.nodeId, n));
    return m;
  }, [nodes]);

  // Edges visible on current level (either both nodes on level or connector edges touching level)
  const levelEdges = useMemo(() => {
    return (Array.isArray(edges) ? edges : []).filter((e) => {
      const fromNode = nodesMap.get(e.from);
      const toNode = nodesMap.get(e.to);
      if (!fromNode || !toNode) return false;
      return String(fromNode.level) === String(currentLevel) || String(toNode.level) === String(currentLevel);
    });
  }, [edges, nodesMap, currentLevel]);

  const levelOverlays = useMemo(() => {
    return (Array.isArray(overlays) ? overlays : []).filter((o) => String(o.level) === String(currentLevel));
  }, [overlays, currentLevel]);

  // SVG Marker Helper for Places
  const createPlaceIcon = (place) => {
    const emoji = CATEGORY_EMOJIS[place.category] || '📍';
    const isClosed = place.status !== 'open';
    return L.divIcon({
      className: 'place-marker-icon',
      html: `
        <div style="
          display: flex;
          align-items: center;
          justify-content: center;
          width: 32px;
          height: 32px;
          border-radius: 50%;
          background: ${isClosed ? '#f87171' : '#3b82f6'};
          border: 2px solid #ffffff;
          box-shadow: 0 3px 8px rgba(0,0,0,0.25);
          font-size: 16px;
          cursor: pointer;
        ">
          ${emoji}
        </div>
      `,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });
  };

  // SVG Marker Helper for Nodes
  const createNodeIcon = (node) => {
    const isDrawStart = drawFromNode && drawFromNode.nodeId === node.nodeId;
    const isConnector = node.kind === 'stairs' || node.kind === 'lift' || node.kind === 'ramp';
    let bg = '#64748b';
    if (isConnector) bg = '#8b5cf6';
    if (node.kind === 'entrance') bg = '#10b981';
    if (isDrawStart) bg = '#f59e0b';

    return L.divIcon({
      className: 'walkway-node-icon',
      html: `
        <div style="
          width: ${isDrawStart ? '16px' : '12px'};
          height: ${isDrawStart ? '16px' : '12px'};
          border-radius: 50%;
          background: ${bg};
          border: 2px solid #ffffff;
          box-shadow: 0 1px 4px rgba(0,0,0,0.3);
          cursor: pointer;
          transition: transform 0.15s ease;
        "></div>
      `,
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });
  };

  if (loading) {
    return <SkeletonLoader count={4} type="row" />;
  }

  if (loadError) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center', background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
        <p style={{ color: '#dc2626', fontWeight: 600, marginBottom: '1rem' }}>
          Unable to load map configuration and entities.
        </p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={loadMapData}>
          🔄 Retry Loading Map
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%' }}>
      {/* Top Map Editor Controls Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          background: '#ffffff',
          padding: '1rem 1.25rem',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
              🗺️ Interactive Campus Map Editor
            </h2>
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '9999px',
                background: isGraphDirty ? '#fef3c7' : '#dcfce7',
                color: isGraphDirty ? '#b45309' : '#15803d',
              }}
            >
              {isGraphDirty ? '● Unsaved Graph Changes' : '✓ Graph Saved'}
            </span>
            <span
              style={{
                fontSize: '0.75rem',
                padding: '2px 8px',
                borderRadius: '9999px',
                background: '#f1f5f9',
                color: '#475569',
                fontWeight: 600,
              }}
            >
              Pack v{event.packVersion || 1}
            </span>
          </div>
          <p style={{ fontSize: '0.85rem', color: '#64748b', margin: '4px 0 0' }}>
            Draw walkway graphs, manage multi-level campus places, configure accessibility, and publish offline packs.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {venueLat != null && venueLng != null && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setFlyToTarget({ lat: venueLat, lng: venueLng, zoom: 18 });
                toast.info('Centered on venue coordinates');
              }}
              style={{
                background: '#eff6ff',
                borderColor: '#93c5fd',
                color: '#1d4ed8',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
              }}
              title="Center map on Venue location set in Details tab"
            >
              🎯 Locate Venue
            </button>
          )}
          {canManage && (
            <>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleUndo}
              disabled={historyIndex <= 0}
              title="Undo last graph edit (Ctrl+Z)"
            >
              ↩ Undo
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleRedo}
              disabled={historyIndex >= history.length - 1}
              title="Redo graph edit (Ctrl+Y)"
            >
              ↪ Redo
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleSaveGraph}
              disabled={!isGraphDirty}
              style={{ background: isGraphDirty ? '#2563eb' : undefined, color: isGraphDirty ? '#fff' : undefined }}
            >
              💾 Save Graph
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setShowPublishModal(true)}
              style={{ background: '#059669', borderColor: '#059669' }}
            >
              🚀 Publish Map Update
            </button>
            </>
          )}
        </div>
      </div>

      {/* Editor Toolbars & Level Switcher */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem',
          background: '#f8fafc',
          padding: '0.75rem 1rem',
          borderRadius: '10px',
          border: '1px solid #e2e8f0',
        }}
      >
        {/* Level Switcher */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#334155' }}>Floor Level:</span>
          <div style={{ display: 'flex', gap: '4px', background: '#e2e8f0', padding: '3px', borderRadius: '8px' }}>
            {config.levels.map((lvl) => (
              <button
                key={lvl.key}
                type="button"
                onClick={() => {
                  setCurrentLevel(lvl.key);
                  setDrawFromNode(null);
                  setSelectedItem(null);
                }}
                style={{
                  border: 'none',
                  padding: '4px 12px',
                  borderRadius: '6px',
                  fontSize: '0.8rem',
                  fontWeight: currentLevel === lvl.key ? 700 : 500,
                  background: currentLevel === lvl.key ? '#ffffff' : 'transparent',
                  color: currentLevel === lvl.key ? '#0f172a' : '#64748b',
                  boxShadow: currentLevel === lvl.key ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                  cursor: 'pointer',
                }}
              >
                {lvl.label || `Level ${lvl.key}`}
              </button>
            ))}
          </div>
        </div>

        {/* Editing Tools Bar */}
        {canManage && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
            {[
              { id: 'select', label: '👆 Select', desc: 'Inspect or delete items' },
              { id: 'add_place', label: '➕ Place', desc: 'Click map to add a POI' },
              { id: 'draw_path', label: '✏️ Draw Path', desc: 'Click to drop connected nodes' },
              { id: 'edit_nodes', label: '✋ Move Nodes', desc: 'Drag nodes to reposition' },
              { id: 'add_connector', label: '🪜 Connector', desc: 'Click node to link stairs/lift across levels' },
              { id: 'toggle_closure', label: '🚫 Close Path', desc: 'Click edge to close or reopen with reason' },
            ].map((tool) => (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  setActiveTool(tool.id);
                  setDrawFromNode(null);
                }}
                title={tool.desc}
                style={{
                  padding: '6px 12px',
                  borderRadius: '6px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  border: '1px solid',
                  cursor: 'pointer',
                  borderColor: activeTool === tool.id ? '#2563eb' : '#cbd5e1',
                  background: activeTool === tool.id ? '#eff6ff' : '#ffffff',
                  color: activeTool === tool.id ? '#1d4ed8' : '#334155',
                }}
              >
                {tool.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Workspace Grid: Map Canvas + Side Panel */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) 380px',
          gap: '1rem',
          minHeight: '620px',
        }}
      >
        {/* Left: Map Canvas Container */}
        <div
          style={{
            position: 'relative',
            borderRadius: '12px',
            overflow: 'hidden',
            border: '1px solid #cbd5e1',
            minHeight: '620px',
            background: '#e2e8f0',
          }}
        >
          {/* Active Tool Helper Banner */}
          {activeTool !== 'select' && (
            <div
              style={{
                position: 'absolute',
                top: '12px',
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 1000,
                background: 'rgba(15, 23, 42, 0.85)',
                color: '#ffffff',
                backdropFilter: 'blur(4px)',
                padding: '6px 16px',
                borderRadius: '20px',
                fontSize: '0.8rem',
                fontWeight: 600,
                pointerEvents: 'none',
              }}
            >
              {activeTool === 'add_place' && '📍 Click anywhere on map to add a Place'}
              {activeTool === 'draw_path' && (drawFromNode ? '🔗 Click next node/location to extend path' : '✏️ Click on map or node to start drawing path')}
              {activeTool === 'edit_nodes' && '✋ Drag any circle marker to move walkway node'}
              {activeTool === 'add_connector' && '🪜 Click a node to add stairs or lift to another level'}
              {activeTool === 'toggle_closure' && '🚫 Click any walkway line to close/reopen with reason'}
            </div>
          )}

          <MapContainer
            center={[config.center.lat, config.center.lng]}
            zoom={config.zoom || 17}
            style={{ width: '100%', height: '100%', minHeight: '620px' }}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            <MapController
              activeTool={activeTool}
              onMapClick={handleMapCanvasClick}
              flyToCoords={flyToTarget}
              onFlyComplete={() => setFlyToTarget(null)}
            />

            {/* Overlays for current level */}
            {levelOverlays.map((overlay) => (
              <ImageOverlay
                key={overlay._id}
                url={`/api/events/${event._id}/map/overlays/${overlay._id}/image`}
                bounds={[
                  [overlay.bounds.south, overlay.bounds.west],
                  [overlay.bounds.north, overlay.bounds.east],
                ]}
                opacity={overlay.opacity ?? 0.7}
              />
            ))}

            {/* Walkway Edges for current level */}
            {levelEdges.map((edge) => {
              const fromNode = nodesMap.get(edge.from);
              const toNode = nodesMap.get(edge.to);
              if (!fromNode || !toNode) return null;

              const isClosed = Boolean(edge.closed?.isClosed);
              const isConnector = edge.kind === 'stairs' || edge.kind === 'lift' || edge.kind === 'ramp';
              let color = '#2563eb';
              if (isClosed) color = '#dc2626';
              else if (isConnector) color = '#9333ea';
              else if (edge.accessible) color = '#16a34a';

              return (
                <Polyline
                  key={edge.edgeId}
                  positions={[
                    [fromNode.location.lat, fromNode.location.lng],
                    [toNode.location.lat, toNode.location.lng],
                  ]}
                  pathOptions={{
                    color,
                    weight: 4,
                    dashArray: isClosed ? '6, 6' : isConnector ? '3, 6' : undefined,
                  }}
                  eventHandlers={{
                    click: (e) => handleEdgeClick(edge, e),
                  }}
                >
                  <Tooltip sticky>
                    <div style={{ fontSize: '0.75rem' }}>
                      <strong>{isClosed ? '🚫 CLOSED: ' : 'Path: '}{edge.kind}</strong>
                      {isClosed && <div style={{ color: '#dc2626' }}>{edge.closed.reason}</div>}
                      <div>Length: {edge.lengthMeters ? `${edge.lengthMeters}m` : 'calc'}</div>
                      <div>{edge.accessible ? '♿ Step-free' : '⚠️ Steps / Inaccessible'}</div>
                    </div>
                  </Tooltip>
                </Polyline>
              );
            })}

            {/* Walkway Nodes for current level */}
            {levelNodes.map((node) => (
              <Marker
                key={node.nodeId}
                position={[node.location.lat, node.location.lng]}
                icon={createNodeIcon(node)}
                draggable={canManage && activeTool === 'edit_nodes'}
                eventHandlers={{
                  click: (e) => handleNodeClick(node, e),
                  dragend: (e) => handleNodeDragEnd(node.nodeId, e),
                }}
              >
                <Popup>
                  <div style={{ fontSize: '0.8rem', minWidth: '140px' }}>
                    <strong>{node.name || node.nodeId}</strong>
                    <div>Kind: {NODE_KINDS[node.kind]?.label || node.kind}</div>
                    <div>Level: {node.level}</div>
                    {node.connectorGroup && <div>Connector: {node.connectorGroup}</div>}
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleDeleteNode(node.nodeId)}
                        style={{
                          marginTop: '6px',
                          color: '#dc2626',
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          padding: 0,
                          fontSize: '0.75rem',
                          fontWeight: 600,
                        }}
                      >
                        🗑️ Delete Node
                      </button>
                    )}
                  </div>
                </Popup>
              </Marker>
            ))}

            {/* Places for current level */}
            {visiblePlaces.map((place) => (
              <Marker
                key={place._id}
                position={[place.location.lat, place.location.lng]}
                icon={createPlaceIcon(place)}
                eventHandlers={{
                  click: () => {
                    setSelectedItem({ type: 'place', data: place });
                  },
                }}
              >
                <Tooltip direction="top" offset={[0, -16]}>
                  <div style={{ fontWeight: 700, fontSize: '0.8rem' }}>
                    {place.name}
                  </div>
                </Tooltip>
              </Marker>
            ))}

            {/* Active Route Tester Polyline (Prompt 14) */}
            {testRouteResult?.ok && testRouteResult.path?.length > 1 && (
              <>
                <Polyline
                  positions={testRouteResult.path.map((p) => [p.lat, p.lng])}
                  pathOptions={{
                    color: '#312e81',
                    weight: 9,
                    opacity: 0.35,
                  }}
                />
                <Polyline
                  positions={testRouteResult.path.map((p) => [p.lat, p.lng])}
                  pathOptions={{
                    color: routeProfile === 'stepFree' ? '#059669' : '#4f46e5',
                    weight: 5,
                    opacity: 0.95,
                    dashArray: routeProfile === 'stepFree' ? '8, 8' : undefined,
                  }}
                >
                  <Tooltip sticky>
                    <div style={{ fontSize: '0.75rem' }}>
                      <strong>Active Test Route ({routeProfile})</strong>
                      <div>Distance: {testRouteResult.distanceMeters} m</div>
                      <div>Time: {Math.floor(testRouteResult.durationSeconds / 60)}m {testRouteResult.durationSeconds % 60}s</div>
                      {testRouteResult.warnings.length > 0 && (
                        <div style={{ color: '#d97706' }}>⚠️ {testRouteResult.warnings.join(', ')}</div>
                      )}
                    </div>
                  </Tooltip>
                </Polyline>
              </>
            )}
          </MapContainer>
        </div>

        {/* Right: Side Panel (Tabs: Places, Graph Tools, Route Tester, Diagnostics, Overlays) */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          {/* Side Panel Tabs Header */}
          <div
            style={{
              display: 'flex',
              borderBottom: '1px solid #e2e8f0',
              background: '#f8fafc',
            }}
          >
            {[
              { id: 'places', label: `Places (${visiblePlaces.length})` },
              { id: 'graph', label: 'Graph' },
              { id: 'route_tester', label: '🧭 Route Tester' },
              { id: 'diagnostics', label: `Diagnostics ${diagnostics?.errors?.length ? `(${diagnostics.errors.length})` : ''}` },
              { id: 'overlays', label: `Overlays (${levelOverlays.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSidebarTab(tab.id)}
                style={{
                  flex: 1,
                  padding: '10px 4px',
                  fontSize: '0.78rem',
                  fontWeight: activeSidebarTab === tab.id ? 700 : 500,
                  border: 'none',
                  borderBottom: activeSidebarTab === tab.id ? '2px solid #2563eb' : '2px solid transparent',
                  background: activeSidebarTab === tab.id ? '#ffffff' : 'transparent',
                  color: activeSidebarTab === tab.id ? '#1d4ed8' : '#64748b',
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Panel Body */}
          <div style={{ padding: '1rem', flex: 1, overflowY: 'auto', maxHeight: '560px' }}>
            {/* TAB 1: PLACES */}
            {activeSidebarTab === 'places' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                    Floor Level {currentLevel} Places
                  </span>
                  {canManage && (
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={() => (window.location.href = `/organizer/events/${event._id}/map/qr-sheet`)}
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: '0.75rem', padding: '4px 8px' }}
                      >
                        🖨️ QR Signs
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => openAddPlaceModal()}
                        style={{ fontSize: '0.75rem', padding: '4px 8px' }}
                      >
                        ➕ Add Place
                      </button>
                    </div>
                  )}
                </div>

                {/* Filter and Search */}
                <input
                  type="text"
                  placeholder="Search places by name or alias..."
                  value={placeSearch}
                  onChange={(e) => setPlaceSearch(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '6px 10px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.8rem',
                  }}
                />

                <select
                  value={placeCategoryFilter}
                  onChange={(e) => setPlaceCategoryFilter(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '6px 10px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.8rem',
                  }}
                >
                  <option value="all">All Categories</option>
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_EMOJIS[cat]} {cat}
                    </option>
                  ))}
                </select>

                {/* Places List */}
                {visiblePlaces.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#94a3b8', fontSize: '0.85rem' }}>
                    No places found on Level {currentLevel}. Click "+ Add Place" or click the map canvas in Add Place mode.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {visiblePlaces.map((place) => (
                      <div
                        key={place._id}
                        style={{
                          padding: '8px 10px',
                          borderRadius: '8px',
                          border: '1px solid #e2e8f0',
                          background: selectedItem?.data?._id === place._id ? '#eff6ff' : '#f8fafc',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span>{CATEGORY_EMOJIS[place.category] || '📍'}</span>
                            <strong style={{ fontSize: '0.85rem', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {place.name}
                            </strong>
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>
                            {place.category} • {place.visibility} {place.status !== 'open' && `• 🚫 ${place.status}`}
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <button
                            type="button"
                            title="Fly to place on map"
                            onClick={() => setFlyToTarget({ lat: place.location.lat, lng: place.location.lng, zoom: 19 })}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.9rem' }}
                          >
                            🎯
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                title="Edit place"
                                onClick={() => openEditPlaceModal(place)}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.9rem' }}
                              >
                                ✏️
                              </button>
                              <button
                                type="button"
                                title="Delete place"
                                onClick={() => handleDeletePlace(place._id)}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.9rem' }}
                              >
                                🗑️
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            

            {activeSidebarTab === 'graph' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
                    Walkway Network Statistics
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Total Nodes: <strong>{nodes.length}</strong></div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Nodes on Level {currentLevel}: <strong>{levelNodes.length}</strong></div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Total Edges: <strong>{edges.length}</strong></div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    Closed Edges: <strong style={{ color: '#dc2626' }}>{edges.filter((e) => e.closed?.isClosed).length}</strong>
                  </div>
                </div>

                {/* Selected Item Details */}
                {selectedItem && (
                  <div style={{ background: '#eff6ff', padding: '10px', borderRadius: '8px', border: '1px solid #bfdbfe' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: '0.82rem', color: '#1e40af' }}>
                        Selected {selectedItem.type.toUpperCase()}
                      </strong>
                      <button
                        type="button"
                        onClick={() => setSelectedItem(null)}
                        style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: '0.75rem' }}
                      >
                        ✕
                      </button>
                    </div>

                    {selectedItem.type === 'edge' && (
                      <div style={{ fontSize: '0.75rem', marginTop: '4px', color: '#1e3a8a' }}>
                        <div>ID: {selectedItem.data.edgeId}</div>
                        <div>Kind: {selectedItem.data.kind}</div>
                        <div>Length: {selectedItem.data.lengthMeters}m</div>
                        <div>Status: {selectedItem.data.closed?.isClosed ? `🚫 Closed (${selectedItem.data.closed.reason})` : '✓ Open'}</div>
                        {canManage && (
                          <div style={{ marginTop: '8px', display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setClosureTargetEdge(selectedItem.data);
                                setClosureReason(selectedItem.data.closed?.reason || 'Maintenance');
                                setShowClosureModal(true);
                              }}
                              style={{ fontSize: '0.72rem', padding: '2px 8px' }}
                            >
                              Toggle Closure
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => handleDeleteEdge(selectedItem.data.edgeId)}
                              style={{ fontSize: '0.72rem', padding: '2px 8px' }}
                            >
                              Delete Edge
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {selectedItem.type === 'node' && (
                      <div style={{ fontSize: '0.75rem', marginTop: '4px', color: '#1e3a8a' }}>
                        <div>Node: {selectedItem.data.name || selectedItem.data.nodeId}</div>
                        <div>Kind: {selectedItem.data.kind}</div>
                        <div>Level: {selectedItem.data.level}</div>
                        <div>Lat: {selectedItem.data.location.lat}, Lng: {selectedItem.data.location.lng}</div>
                        {selectedItem.data.connectorGroup && <div>Group: {selectedItem.data.connectorGroup}</div>}
                        {canManage && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDeleteNode(selectedItem.data.nodeId)}
                            style={{ fontSize: '0.72rem', padding: '2px 8px', marginTop: '6px' }}
                          >
                            Delete Node
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Import / Export Utilities */}
                {canManage && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                      GeoJSON & External Data
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleExportGeoJSON}
                    >
                      📥 Export Map as GeoJSON
                    </button>
                    <label
                      className="btn btn-secondary btn-sm"
                      style={{ textAlign: 'center', cursor: 'pointer' }}
                    >
                      📤 Import GeoJSON File
                      <input
                        type="file"
                        accept=".geojson,application/json"
                        style={{ display: 'none' }}
                        onChange={handleImportGeoJSONFile}
                      />
                    </label>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleImportOSM}
                    >
                      🌐 Import OpenStreetMap Walkways
                    </button>
                  </div>
                )}
              </div>
            )}

            

            {activeSidebarTab === 'diagnostics' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                    Graph Quality Diagnostics
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={runDiagnostics}
                    disabled={validating}
                    style={{ fontSize: '0.75rem', padding: '4px 8px' }}
                  >
                    {validating ? 'Checking...' : '🔄 Run Check'}
                  </button>
                </div>

                {!diagnostics ? (
                  <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#94a3b8', fontSize: '0.85rem' }}>
                    Click "Run Check" to analyze walkway graph reachability, snapping, and closures.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {/* Summary bar */}
                    <div
                      style={{
                        padding: '8px 10px',
                        borderRadius: '6px',
                        background: diagnostics.valid ? '#dcfce7' : '#fee2e2',
                        color: diagnostics.valid ? '#15803d' : '#b91c1c',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                      }}
                    >
                      {diagnostics.valid
                        ? '✓ Graph is fully connected & valid'
                        : `⚠️ Found ${diagnostics.errors?.length || 0} blocking issues`}
                    </div>

                    {/* Diagnostics List with Click-to-fly */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '420px', overflowY: 'auto' }}>
                      {diagnostics.errors && diagnostics.errors.map((err, i) => (
                        <div
                          key={`err-${i}`}
                          onClick={() => {
                            if (err.location) {
                              setFlyToTarget({ lat: err.location.lat, lng: err.location.lng, zoom: 19 });
                            }
                          }}
                          style={{
                            padding: '8px',
                            borderRadius: '6px',
                            background: '#fef2f2',
                            border: '1px solid #fecaca',
                            fontSize: '0.78rem',
                            cursor: err.location ? 'pointer' : 'default',
                          }}
                        >
                          <div style={{ fontWeight: 700, color: '#dc2626' }}>
                            🔴 {err.code}: {err.message}
                          </div>
                          {err.location && (
                            <div style={{ fontSize: '0.7rem', color: '#b91c1c', marginTop: '2px' }}>
                              📍 Click to view location [{err.location.lat}, {err.location.lng}]
                            </div>
                          )}
                        </div>
                      ))}

                      {diagnostics.warnings.map((warn, i) => (
                        <div
                          key={`warn-${i}`}
                          onClick={() => {
                            if (warn.location) {
                              setFlyToTarget({ lat: warn.location.lat, lng: warn.location.lng, zoom: 19 });
                            }
                          }}
                          style={{
                            padding: '8px',
                            borderRadius: '6px',
                            background: '#fffbeb',
                            border: '1px solid #fde68a',
                            fontSize: '0.78rem',
                            cursor: warn.location ? 'pointer' : 'default',
                          }}
                        >
                          <div style={{ fontWeight: 700, color: '#d97706' }}>
                            ⚠️ {warn.code}: {warn.message}
                          </div>
                          {warn.location && (
                            <div style={{ fontSize: '0.7rem', color: '#b45309', marginTop: '2px' }}>
                              📍 Click to view location [{warn.location.lat}, {warn.location.lng}]
                            </div>
                          )}
                        </div>
                      ))}

                      {diagnostics.info && diagnostics.info.map((inf, i) => (
                        <div
                          key={`info-${i}`}
                          style={{
                            padding: '6px 8px',
                            borderRadius: '6px',
                            background: '#f8fafc',
                            fontSize: '0.75rem',
                            color: '#475569',
                          }}
                        >
                          ℹ️ {inf.message}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            

            {activeSidebarTab === 'overlays' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                    Floor-Plan Overlays (L{currentLevel})
                  </span>
                  {canManage && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        setOverlayForm({
                          name: `Floor Plan L${currentLevel}`,
                          level: currentLevel,
                          opacity: 0.7,
                          north: (config.center.lat + 0.001).toFixed(6),
                          south: (config.center.lat - 0.001).toFixed(6),
                          east: (config.center.lng + 0.001).toFixed(6),
                          west: (config.center.lng - 0.001).toFixed(6),
                          file: null,
                        });
                        setShowOverlayModal(true);
                      }}
                      style={{ fontSize: '0.75rem', padding: '4px 8px' }}
                    >
                      ➕ Upload Overlay
                    </button>
                  )}
                </div>

                {levelOverlays.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#94a3b8', fontSize: '0.85rem' }}>
                    No floor-plan blueprints uploaded for Level {currentLevel}.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {levelOverlays.map((overlay) => (
                      <div
                        key={overlay._id}
                        style={{
                          padding: '8px 10px',
                          borderRadius: '8px',
                          border: '1px solid #e2e8f0',
                          background: '#f8fafc',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <div>
                          <strong style={{ fontSize: '0.85rem', color: '#0f172a' }}>{overlay.name}</strong>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            Opacity: {overlay.opacity * 100}% • Level {overlay.level}
                          </div>
                        </div>

                        {canManage && (
                          <button
                            type="button"
                            title="Delete overlay"
                            onClick={() => handleDeleteOverlay(overlay._id)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.9rem' }}
                          >
                            🗑️
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            

            

            {/* TAB 3: ROUTE TESTER & COVERAGE AUDIT (Prompt 14) */}
            {activeSidebarTab === 'route_tester' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {/* Sub-navigation pill toggle */}
                <div style={{ display: 'flex', background: '#f1f5f9', padding: '3px', borderRadius: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setTesterViewMode('route')}
                    style={{
                      flex: 1,
                      padding: '6px 8px',
                      fontSize: '0.78rem',
                      fontWeight: testerViewMode === 'route' ? 700 : 500,
                      border: 'none',
                      borderRadius: '6px',
                      background: testerViewMode === 'route' ? '#ffffff' : 'transparent',
                      color: testerViewMode === 'route' ? '#1d4ed8' : '#64748b',
                      boxShadow: testerViewMode === 'route' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                      cursor: 'pointer',
                    }}
                  >
                    🧭 Route Calculator
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTesterViewMode('coverage');
                      if (!coverageReport) handleGenerateCoverage();
                    }}
                    style={{
                      flex: 1,
                      padding: '6px 8px',
                      fontSize: '0.78rem',
                      fontWeight: testerViewMode === 'coverage' ? 700 : 500,
                      border: 'none',
                      borderRadius: '6px',
                      background: testerViewMode === 'coverage' ? '#ffffff' : 'transparent',
                      color: testerViewMode === 'coverage' ? '#1d4ed8' : '#64748b',
                      boxShadow: testerViewMode === 'coverage' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                      cursor: 'pointer',
                    }}
                  >
                    📊 Coverage & Outliers
                  </button>
                </div>

                {/* Subview 1: Route Calculator */}
                {testerViewMode === 'route' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {/* Origin selector */}
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#334155', marginBottom: '3px' }}>
                        Origin (Start Place)
                      </label>
                      <select
                        aria-label="Origin Place"
                        value={routeOriginId}
                        onChange={(e) => setRouteOriginId(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '6px 10px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.8rem',
                          background: '#ffffff',
                        }}
                      >
                        <option value="">-- Choose Origin Place --</option>
                        {places.map((p) => (
                          <option key={p._id || p.id} value={p._id || p.id}>
                            {CATEGORY_EMOJIS[p.category] || '📍'} {p.name} (L{p.level})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Swap button */}
                    <div style={{ display: 'flex', justifyContent: 'center' }}>
                      <button
                        type="button"
                        onClick={handleSwapRoutePoints}
                        title="Swap Origin and Destination"
                        style={{
                          background: '#f8fafc',
                          border: '1px solid #cbd5e1',
                          borderRadius: '50%',
                          width: '28px',
                          height: '28px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          fontSize: '0.85rem',
                        }}
                      >
                        ⇅
                      </button>
                    </div>

                    {/* Destination selector */}
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#334155', marginBottom: '3px' }}>
                        Destination (Target Place)
                      </label>
                      <select
                        aria-label="Destination Place"
                        value={routeDestId}
                        onChange={(e) => setRouteDestId(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '6px 10px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.8rem',
                          background: '#ffffff',
                        }}
                      >
                        <option value="">-- Choose Destination Place --</option>
                        {places.map((p) => (
                          <option key={p._id || p.id} value={p._id || p.id}>
                            {CATEGORY_EMOJIS[p.category] || '📍'} {p.name} (L{p.level}) {p.status !== 'open' ? `[${p.status}]` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Profile selector */}
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#334155', marginBottom: '3px' }}>
                        Routing Profile
                      </label>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        {[
                          { id: 'default', label: '🚶 Default', title: '1.3 m/s, stairs permitted' },
                          { id: 'stepFree', label: '♿ Step-Free', title: '1.0 m/s, lifts/ramps only' },
                          { id: 'avoidStairs', label: '🪜 Avoid Stairs', title: 'Prefers lifts/ramps' },
                        ].map((prof) => (
                          <button
                            key={prof.id}
                            type="button"
                            title={prof.title}
                            onClick={() => setRouteProfile(prof.id)}
                            style={{
                              flex: 1,
                              padding: '5px 4px',
                              borderRadius: '6px',
                              border: routeProfile === prof.id ? '2px solid #2563eb' : '1px solid #cbd5e1',
                              background: routeProfile === prof.id ? '#eff6ff' : '#ffffff',
                              color: routeProfile === prof.id ? '#1d4ed8' : '#475569',
                              fontSize: '0.72rem',
                              fontWeight: routeProfile === prof.id ? 700 : 500,
                              cursor: 'pointer',
                            }}
                          >
                            {prof.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Calculate and Clear Actions */}
                    <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={handleCalculateRoute}
                        style={{ flex: 1, padding: '7px 12px', fontSize: '0.8rem', fontWeight: 700 }}
                      >
                        🚀 Test Route
                      </button>
                      {testRouteResult && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={handleClearTestRoute}
                          style={{ padding: '7px 10px', fontSize: '0.8rem' }}
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    {/* ROUTE RESULT DISPLAY */}
                    {testRouteResult && (
                      <div style={{ marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                        {testRouteResult.ok ? (
                          <>
                            {/* Summary KPI Card */}
                            <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '10px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#166534' }}>
                                  ✓ Route Found
                                </span>
                                <span style={{ fontSize: '0.72rem', background: '#dcfce7', color: '#15803d', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                                  {routeProfile}
                                </span>
                              </div>
                              <div style={{ display: 'flex', gap: '12px', marginTop: '6px' }}>
                                <div>
                                  <div style={{ fontSize: '0.68rem', color: '#15803d', textTransform: 'uppercase' }}>Distance</div>
                                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#166534' }}>{testRouteResult.distanceMeters} m</div>
                                </div>
                                <div>
                                  <div style={{ fontSize: '0.68rem', color: '#15803d', textTransform: 'uppercase' }}>Walk Time</div>
                                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#166534' }}>
                                    {Math.floor(testRouteResult.durationSeconds / 60)}m {testRouteResult.durationSeconds % 60}s
                                  </div>
                                </div>
                                <div>
                                  <div style={{ fontSize: '0.68rem', color: '#15803d', textTransform: 'uppercase' }}>Turns</div>
                                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#166534' }}>{testRouteResult.steps.length}</div>
                                </div>
                              </div>

                              {testRouteResult.warnings.length > 0 && (
                                <div style={{ marginTop: '6px', fontSize: '0.72rem', color: '#b45309', background: '#fef3c7', padding: '4px 6px', borderRadius: '4px' }}>
                                  {testRouteResult.warnings.join(' • ')}
                                </div>
                              )}
                            </div>

                            {/* Step-by-step Turn Instructions */}
                            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '8px' }}>
                              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0f172a', marginBottom: '6px' }}>
                                Turn-by-Turn Directions
                              </div>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '200px', overflowY: 'auto' }}>
                                {testRouteResult.steps.map((st, idx) => (
                                  <div
                                    key={idx}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'flex-start',
                                      gap: '8px',
                                      fontSize: '0.75rem',
                                      padding: '4px 6px',
                                      borderRadius: '4px',
                                      background: idx % 2 === 0 ? '#f8fafc' : '#ffffff',
                                    }}
                                  >
                                    <span style={{ fontSize: '0.9rem' }}>
                                      {st.maneuver === 'depart' && '🚩'}
                                      {st.maneuver === 'straight' && '⬆️'}
                                      {st.maneuver === 'right' && '➡️'}
                                      {st.maneuver === 'left' && '⬅️'}
                                      {st.maneuver === 'slight-right' && '↗️'}
                                      {st.maneuver === 'slight-left' && '↖️'}
                                      {st.maneuver === 'sharp-right' && '↪️'}
                                      {st.maneuver === 'sharp-left' && '↩️'}
                                      {st.maneuver === 'u-turn' && '🔄'}
                                      {st.maneuver === 'lift' && '🛗'}
                                      {st.maneuver === 'stairs' && '🪜'}
                                      {st.maneuver === 'ramp' && '♿'}
                                      {st.maneuver === 'arrive' && '🏁'}
                                    </span>
                                    <div style={{ flex: 1 }}>
                                      <div style={{ color: '#1e293b', fontWeight: 500 }}>{st.instruction}</div>
                                      {st.distanceMeters > 0 && (
                                        <div style={{ fontSize: '0.68rem', color: '#64748b' }}>{st.distanceMeters} m</div>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </>
                        ) : (
                          /* Error / Blockage Fallback Card */
                          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '10px' }}>
                            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#b91c1c' }}>
                              🚫 Route Blocked / Unavailable
                            </div>
                            <div style={{ fontSize: '0.75rem', color: '#991b1b', marginTop: '3px' }}>
                              {testRouteResult.message}
                            </div>
                            {testRouteResult.closureReasons?.length > 0 && (
                              <div style={{ marginTop: '6px', fontSize: '0.72rem', background: '#fee2e2', padding: '4px 8px', borderRadius: '4px', color: '#7f1d1d' }}>
                                <strong>Closure details:</strong> {testRouteResult.closureReasons.join(', ')}
                              </div>
                            )}

                            {/* Fallback Straight-Line Compass Direction */}
                            {(() => {
                              const oP = places.find((p) => p._id === routeOriginId || p.id === routeOriginId);
                              const dP = places.find((p) => p._id === routeDestId || p.id === routeDestId);
                              if (oP?.location && dP?.location) {
                                const fb = getFallbackGuidance(oP.location, dP.location, dP.name);
                                return (
                                  <div style={{ marginTop: '8px', padding: '6px', background: '#ffffff', borderRadius: '6px', border: '1px dashed #f87171' }}>
                                    <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#b91c1c' }}>🧭 Straight-Line Fallback:</div>
                                    <div style={{ fontSize: '0.75rem', color: '#334155' }}>{fb.text} (Approximate bearing: {fb.bearing}°)</div>
                                  </div>
                                );
                              }
                              return null;
                            })()}
                          </div>
                        )}

                        {/* External Maps Links */}
                        {(() => {
                          const dP = places.find((p) => p._id === routeDestId || p.id === routeDestId);
                          if (dP?.location) {
                            const extLinks = buildExternalNavLinks({
                              lat: dP.location.lat,
                              lng: dP.location.lng,
                              name: dP.name,
                            });
                            return (
                              <div style={{ background: '#f8fafc', padding: '8px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                                <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                                  External Walking Navigation (Zero API Keys)
                                </div>
                                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                                  <a href={extLinks.google} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.68rem', padding: '3px 6px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '4px', textDecoration: 'none', color: '#2563eb' }}>
                                    Google Maps
                                  </a>
                                  <a href={extLinks.apple} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.68rem', padding: '3px 6px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '4px', textDecoration: 'none', color: '#2563eb' }}>
                                    Apple Maps
                                  </a>
                                  <a href={extLinks.osm} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.68rem', padding: '3px 6px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '4px', textDecoration: 'none', color: '#2563eb' }}>
                                    OpenStreetMap
                                  </a>
                                  <a href={extLinks.geo} style={{ fontSize: '0.68rem', padding: '3px 6px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '4px', textDecoration: 'none', color: '#2563eb' }}>
                                    Geo: URI
                                  </a>
                                </div>
                              </div>
                            );
                          }
                          return null;
                        })()}
                      </div>
                    )}
                  </div>
                )}

                {/* Subview 2: Coverage & Outliers Audit */}
                {testerViewMode === 'coverage' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a' }}>
                        Network Reachability & Outliers
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleGenerateCoverage}
                        disabled={isCalculatingCoverage}
                        style={{ fontSize: '0.75rem', padding: '4px 8px' }}
                      >
                        {isCalculatingCoverage ? 'Auditing...' : '🔄 Re-Audit'}
                      </button>
                    </div>

                    {coverageReport ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {/* Reachability Scorecard */}
                        <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Pairwise Reachability</span>
                            <span style={{ fontSize: '1.05rem', fontWeight: 800, color: coverageReport.reachabilityPercentage === 100 ? '#16a34a' : '#d97706' }}>
                              {coverageReport.reachabilityPercentage}%
                            </span>
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>
                            {coverageReport.reachablePairsCount} of {coverageReport.totalPairs} pairs connected ({coverageReport.totalPlaces} places)
                          </div>
                        </div>

                        {/* Detour Outliers Section */}
                        <div style={{ background: '#ffffff', padding: '8px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
                            ⚠️ Detour Outliers ({coverageReport.detourOutliers.length})
                          </div>
                          <div style={{ fontSize: '0.7rem', color: '#64748b', marginBottom: '6px' }}>
                            Routes where walking distance exceeds 3x straight-line distance.
                          </div>

                          {coverageReport.detourOutliers.length === 0 ? (
                            <div style={{ fontSize: '0.72rem', color: '#16a34a', padding: '6px' }}>
                              ✓ Excellent! No detour outliers found.
                            </div>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '160px', overflowY: 'auto' }}>
                              {coverageReport.detourOutliers.map((outlier, i) => (
                                <div
                                  key={i}
                                  onClick={() => handleSelectDetourOutlier(outlier)}
                                  style={{
                                    padding: '6px',
                                    borderRadius: '6px',
                                    background: '#fffbeb',
                                    border: '1px solid #fde68a',
                                    cursor: 'pointer',
                                    fontSize: '0.72rem',
                                  }}
                                  title="Click to view and fly to this route"
                                >
                                  <div style={{ fontWeight: 600, color: '#92400e' }}>
                                    {outlier.from.name} ➔ {outlier.to.name}
                                  </div>
                                  <div style={{ color: '#b45309', marginTop: '2px' }}>
                                    Walk: <strong>{outlier.routeMeters}m</strong> (Straight: {outlier.straightMeters}m) • <span style={{ fontWeight: 700 }}>{outlier.ratio}x Detour</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Stairs-Only Places Section */}
                        <div style={{ background: '#ffffff', padding: '8px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
                            ♿ Stairs-Only Inaccessible Places ({coverageReport.stairsOnlyPlaces.length})
                          </div>
                          <div style={{ fontSize: '0.7rem', color: '#64748b', marginBottom: '6px' }}>
                            Places reachable only via stairs (lacking lift or ramp access).
                          </div>

                          {coverageReport.stairsOnlyPlaces.length === 0 ? (
                            <div style={{ fontSize: '0.72rem', color: '#16a34a', padding: '6px' }}>
                              ✓ All reachable places have step-free access.
                            </div>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '140px', overflowY: 'auto' }}>
                              {coverageReport.stairsOnlyPlaces.map((st, i) => (
                                <div
                                  key={i}
                                  onClick={() => handleSelectStairsOnlyPlace(st)}
                                  style={{
                                    padding: '6px',
                                    borderRadius: '6px',
                                    background: '#fef2f2',
                                    border: '1px solid #fecaca',
                                    cursor: 'pointer',
                                    fontSize: '0.72rem',
                                  }}
                                  title="Click to fly to place"
                                >
                                  <div style={{ fontWeight: 600, color: '#991b1b' }}>
                                    {CATEGORY_EMOJIS[st.place.category] || '📍'} {st.place.name} (L{st.place.level})
                                  </div>
                                  <div style={{ color: '#dc2626', marginTop: '2px' }}>
                                    ⚠️ {st.reason}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div style={{ textAlign: 'center', padding: '1.5rem', color: '#94a3b8', fontSize: '0.8rem' }}>
                        Click "Re-Audit" to calculate network connectivity and detour metrics.
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MODAL 1: ADD / EDIT PLACE */}
      {showPlaceModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            background: 'rgba(15, 23, 42, 0.5)',
            backdropFilter: 'blur(3px)',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '12px',
              maxWidth: '540px',
              width: '100%',
              padding: '1.5rem',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 35px -5px rgba(15, 23, 42, 0.1)',
            }}
          >
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '1rem', color: '#0f172a' }}>
              {editingPlace ? 'Edit Campus Place' : 'Add New Campus Place'}
            </h3>

            <form onSubmit={handleSavePlace}>
              <FormField
                label="Place Name"
                required
                value={placeForm.name}
                onChange={(e) => setPlaceForm({ ...placeForm, name: e.target.value })}
                placeholder="e.g. Main Auditorium"
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <FormField
                  label="Category"
                  type="select"
                  value={placeForm.category}
                  onChange={(e) => setPlaceForm({ ...placeForm, category: e.target.value })}
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_EMOJIS[cat]} {cat}
                    </option>
                  ))}
                </FormField>

                <FormField
                  label="Floor Level"
                  type="select"
                  value={placeForm.level}
                  onChange={(e) => setPlaceForm({ ...placeForm, level: e.target.value })}
                >
                  {config.levels.map((lvl) => (
                    <option key={lvl.key} value={lvl.key}>
                      {lvl.label || `Level ${lvl.key}`}
                    </option>
                  ))}
                </FormField>
              </div>

              {/* Accessible Manual Coordinates Form Input */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <FormField
                  label="Latitude"
                  required
                  type="number"
                  step="0.000001"
                  value={placeForm.lat}
                  onChange={(e) => setPlaceForm({ ...placeForm, lat: e.target.value })}
                  placeholder="e.g. 28.6139"
                />
                <FormField
                  label="Longitude"
                  required
                  type="number"
                  step="0.000001"
                  value={placeForm.lng}
                  onChange={(e) => setPlaceForm({ ...placeForm, lng: e.target.value })}
                  placeholder="e.g. 77.2090"
                />
              </div>

              <FormField
                label="Search Aliases (comma-separated)"
                value={placeForm.aliases}
                onChange={(e) => setPlaceForm({ ...placeForm, aliases: e.target.value })}
                placeholder="e.g. Audi 1, Hall B, Stage"
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <FormField
                  label="Operational Status"
                  type="select"
                  value={placeForm.status}
                  onChange={(e) => setPlaceForm({ ...placeForm, status: e.target.value })}
                >
                  <option value="open">Open</option>
                  <option value="closed">Closed</option>
                  <option value="temporarily-closed">Temporarily Closed</option>
                </FormField>

                <FormField
                  label="Audience Visibility"
                  type="select"
                  value={placeForm.visibility}
                  onChange={(e) => setPlaceForm({ ...placeForm, visibility: e.target.value })}
                >
                  <option value="public">Public (All Attendees)</option>
                  <option value="registered-only">Registered Only</option>
                  <option value="staff-only">Staff Only (Restricted)</option>
                </FormField>
              </div>

              {placeForm.status !== 'open' && (
                <FormField
                  label="Status Reason / Notice"
                  value={placeForm.statusReason}
                  onChange={(e) => setPlaceForm({ ...placeForm, statusReason: e.target.value })}
                  placeholder="e.g. Closed for cleaning until 2:00 PM"
                />
              )}

              {/* Accessibility toggles */}
              <div style={{ marginTop: '0.75rem', padding: '0.75rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <strong style={{ fontSize: '0.8rem', color: '#1e293b' }}>♿ Accessibility Features</strong>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginTop: '0.5rem' }}>
                  <label style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <input
                      type="checkbox"
                      checked={placeForm.stepFree}
                      onChange={(e) => setPlaceForm({ ...placeForm, stepFree: e.target.checked })}
                    />
                    Step-Free Access
                  </label>
                  <label style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <input
                      type="checkbox"
                      checked={placeForm.accessibleWashroom}
                      onChange={(e) => setPlaceForm({ ...placeForm, accessibleWashroom: e.target.checked })}
                    />
                    Accessible Washroom
                  </label>
                  <label style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <input
                      type="checkbox"
                      checked={placeForm.lift}
                      onChange={(e) => setPlaceForm({ ...placeForm, lift: e.target.checked })}
                    />
                    Elevator / Lift Access
                  </label>
                  <label style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <input
                      type="checkbox"
                      checked={placeForm.ramp}
                      onChange={(e) => setPlaceForm({ ...placeForm, ramp: e.target.checked })}
                    />
                    Ramp Entrance
                  </label>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowPlaceModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  {editingPlace ? 'Update Place' : 'Create Place'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: PATH CLOSURE */}
      {showClosureModal && closureTargetEdge && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            background: 'rgba(15, 23, 42, 0.5)',
            backdropFilter: 'blur(3px)',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '12px',
              maxWidth: '440px',
              width: '100%',
              padding: '1.5rem',
            }}
          >
            <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '0.5rem', color: '#0f172a' }}>
              {closureTargetEdge.closed?.isClosed ? 'Reopen Walkway Path' : 'Close Walkway Path'}
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
              {closureTargetEdge.closed?.isClosed
                ? 'This path is currently closed to attendees. Reopening will restore routing across this segment.'
                : 'Closing this path will dynamically re-route attendees through open alternatives.'}
            </p>

            {!closureTargetEdge.closed?.isClosed && (
              <>
                <FormField
                  label="Closure Reason"
                  required
                  value={closureReason}
                  onChange={(e) => setClosureReason(e.target.value)}
                  placeholder="e.g. Flooding, construction, crowd bottleneck"
                />
                <FormField
                  label="Estimated Until (Optional)"
                  type="datetime-local"
                  value={closureUntil}
                  onChange={(e) => setClosureUntil(e.target.value)}
                />
              </>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowClosureModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`btn btn-${closureTargetEdge.closed?.isClosed ? 'primary' : 'danger'} btn-sm`}
                onClick={handleToggleClosureConfirm}
              >
                {closureTargetEdge.closed?.isClosed ? 'Reopen Walkway' : 'Confirm Path Closure'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: ADD MULTI-LEVEL CONNECTOR */}
      {showConnectorModal && connectorSourceNode && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            background: 'rgba(15, 23, 42, 0.5)',
            backdropFilter: 'blur(3px)',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '12px',
              maxWidth: '440px',
              width: '100%',
              padding: '1.5rem',
            }}
          >
            <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '0.5rem', color: '#0f172a' }}>
              Link Floor Levels with Connector
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
              Creates a matching vertical transition node on the target level sharing the same coordinates and links them with a vertical traversal edge.
            </p>

            <FormField
              label="Connector Type"
              type="select"
              value={connectorKind}
              onChange={(e) => setConnectorKind(e.target.value)}
            >
              <option value="stairs">🪜 Stairs (Standard)</option>
              <option value="lift">🛗 Elevator / Lift (Step-free)</option>
              <option value="ramp">♿ Ramp (Step-free)</option>
            </FormField>

            <FormField
              label="Target Floor Level"
              type="select"
              value={connectorTargetLevel}
              onChange={(e) => setConnectorTargetLevel(parseInt(e.target.value, 10))}
            >
              {config.levels
                .filter((lvl) => lvl.key !== connectorSourceNode.level)
                .map((lvl) => (
                  <option key={lvl.key} value={lvl.key}>
                    {lvl.label || `Level ${lvl.key}`}
                  </option>
                ))}
            </FormField>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowConnectorModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleCreateConnector}
              >
                Create Connector
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: UPLOAD OVERLAY */}
      {showOverlayModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            background: 'rgba(15, 23, 42, 0.5)',
            backdropFilter: 'blur(3px)',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '12px',
              maxWidth: '500px',
              width: '100%',
              padding: '1.5rem',
            }}
          >
            <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '0.5rem', color: '#0f172a' }}>
              Upload Floor-Plan Blueprint Overlay
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
              Images are stored through the hardened upload pipeline and rendered precisely at the specified geofenced boundaries.
            </p>

            <form onSubmit={handleUploadOverlay}>
              <FormField
                label="Overlay Title"
                required
                value={overlayForm.name}
                onChange={(e) => setOverlayForm({ ...overlayForm, name: e.target.value })}
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <FormField
                  label="Level"
                  type="select"
                  value={overlayForm.level}
                  onChange={(e) => setOverlayForm({ ...overlayForm, level: parseInt(e.target.value, 10) })}
                >
                  {config.levels.map((lvl) => (
                    <option key={lvl.key} value={lvl.key}>
                      {lvl.label || `Level ${lvl.key}`}
                    </option>
                  ))}
                </FormField>

                <FormField
                  label="Opacity (0.1 to 1.0)"
                  type="number"
                  step="0.05"
                  min="0.1"
                  max="1.0"
                  value={overlayForm.opacity}
                  onChange={(e) => setOverlayForm({ ...overlayForm, opacity: parseFloat(e.target.value) })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <FormField
                  label="North Bound"
                  type="number"
                  step="0.000001"
                  value={overlayForm.north}
                  onChange={(e) => setOverlayForm({ ...overlayForm, north: e.target.value })}
                />
                <FormField
                  label="South Bound"
                  type="number"
                  step="0.000001"
                  value={overlayForm.south}
                  onChange={(e) => setOverlayForm({ ...overlayForm, south: e.target.value })}
                />
                <FormField
                  label="East Bound"
                  type="number"
                  step="0.000001"
                  value={overlayForm.east}
                  onChange={(e) => setOverlayForm({ ...overlayForm, east: e.target.value })}
                />
                <FormField
                  label="West Bound"
                  type="number"
                  step="0.000001"
                  value={overlayForm.west}
                  onChange={(e) => setOverlayForm({ ...overlayForm, west: e.target.value })}
                />
              </div>

              <div style={{ marginTop: '0.75rem' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#0f172a', display: 'block', marginBottom: '4px' }}>
                  Blueprint Image (PNG / JPEG / WebP / SVG)
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={(e) => setOverlayForm({ ...overlayForm, file: e.target.files[0] })}
                  style={{ fontSize: '0.8rem' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowOverlayModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  Upload & Overlay
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: PUBLISH MAP CONFIRMATION */}
      {showPublishModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            background: 'rgba(15, 23, 42, 0.5)',
            backdropFilter: 'blur(3px)',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '12px',
              maxWidth: '480px',
              width: '100%',
              padding: '1.5rem',
            }}
          >
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '0.5rem', color: '#0f172a' }}>
              Publish Campus Map Update
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
              Publishing increments the signed offline pack version, generates an audit trail, and issues an immediate <strong>map-change</strong> update event.
            </p>

            <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.8rem', marginBottom: '1rem' }}>
              <div>Campus Places: <strong>{places.length}</strong></div>
              <div>Walkway Nodes: <strong>{nodes.length}</strong></div>
              <div>Walkway Edges: <strong>{edges.length}</strong></div>
              <div>Floor Overlays: <strong>{overlays.length}</strong></div>
              <div>Current Pack Version: <strong>{event.packVersion || 1}</strong> ➔ <strong>{(event.packVersion || 1) + 1}</strong></div>
            </div>

            {isGraphDirty && (
              <div style={{ background: '#fef3c7', color: '#b45309', padding: '8px', borderRadius: '6px', fontSize: '0.78rem', marginBottom: '1rem' }}>
                ⚠️ You have unsaved graph modifications. Save them before publishing to include latest edits in attendee packs!
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowPublishModal(false)}
                disabled={publishing}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handlePublishMap}
                disabled={publishing}
                style={{ background: '#059669', borderColor: '#059669' }}
              >
                {publishing ? 'Publishing...' : 'Confirm & Publish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
