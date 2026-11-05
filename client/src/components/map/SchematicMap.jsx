import { useMemo, useState, useRef } from 'react';

/**
 * SchematicMap: Pure SVG renderer for campus floor-plans, walkway graph, and wayfinding.
 * Used automatically when map tiles are unavailable (offline, tileerror) or user toggles it.
 */
export default function SchematicMap({
  places = [],
  nodes = [],
  edges = [],
  overlay = null,
  route = null,
  startPoint = null,
  destPoint = null,
  selectedPlaceId = null,
  onSelectPlace = () => {},
  userLocation = null,
  currentLevel = '0',
  className = '',
}) {
  const svgRef = useRef(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  // Filter elements to current level
  const levelPlaces = useMemo(
    () => places.filter((p) => String(p.level ?? '0') === String(currentLevel)),
    [places, currentLevel]
  );

  const levelNodes = useMemo(
    () => nodes.filter((n) => String(n.level ?? '0') === String(currentLevel)),
    [nodes, currentLevel]
  );

  const nodeMap = useMemo(() => {
    const map = new Map();
    nodes.forEach((n) => map.set(String(n._id || n.nodeId), n));
    return map;
  }, [nodes]);

  const levelEdges = useMemo(() => {
    return edges.filter((e) => {
      const fromNode = nodeMap.get(String(e.from));
      const toNode = nodeMap.get(String(e.to));
      if (!fromNode || !toNode) return false;
      return (
        String(fromNode.level ?? '0') === String(currentLevel) ||
        String(toNode.level ?? '0') === String(currentLevel)
      );
    });
  }, [edges, nodeMap, currentLevel]);

  // Compute coordinate bounding box
  const bbox = useMemo(() => {
    const lats = [];
    const lngs = [];

    levelPlaces.forEach((p) => {
      if (p.location?.lat && p.location?.lng) {
        lats.push(p.location.lat);
        lngs.push(p.location.lng);
      }
    });

    levelNodes.forEach((n) => {
      if (n.location?.lat && n.location?.lng) {
        lats.push(n.location.lat);
        lngs.push(n.location.lng);
      }
    });

    if (overlay?.bounds) {
      lats.push(overlay.bounds.north, overlay.bounds.south);
      lngs.push(overlay.bounds.east, overlay.bounds.west);
    }

    if (startPoint?.lat && startPoint?.lng) {
      lats.push(startPoint.lat);
      lngs.push(startPoint.lng);
    }
    if (destPoint?.lat && destPoint?.lng) {
      lats.push(destPoint.lat);
      lngs.push(destPoint.lng);
    }

    if (lats.length === 0 || lngs.length === 0) {
      places.forEach((p) => {
        if (p.location?.lat && p.location?.lng) {
          lats.push(p.location.lat);
          lngs.push(p.location.lng);
        }
      });
    }

    if (lats.length === 0 || lngs.length === 0) {
      return { minLat: 28.544, maxLat: 28.546, minLng: 77.191, maxLng: 77.193 };
    }

    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);

    // Add 10% padding
    const latSpan = Math.max(maxLat - minLat, 0.0004);
    const lngSpan = Math.max(maxLng - minLng, 0.0004);

    return {
      minLat: minLat - latSpan * 0.1,
      maxLat: maxLat + latSpan * 0.1,
      minLng: minLng - lngSpan * 0.1,
      maxLng: maxLng + lngSpan * 0.1,
    };
  }, [levelPlaces, levelNodes, overlay, startPoint, destPoint]);

  const SVG_WIDTH = 900;
  const SVG_HEIGHT = 600;

  // Coordinate mapping helper: lat/lng -> SVG x/y
  const geoToSvg = (lat, lng) => {
    const x = ((lng - bbox.minLng) / (bbox.maxLng - bbox.minLng)) * SVG_WIDTH;
    const y = ((bbox.maxLat - lat) / (bbox.maxLat - bbox.minLat)) * SVG_HEIGHT;
    return { x, y };
  };

  // Convert route path on current level to SVG polyline points
  const routePoints = useMemo(() => {
    if (!route || !Array.isArray(route.path) || route.path.length === 0) return '';
    return route.path
      .filter((p) => String(p.level ?? '0') === String(currentLevel))
      .map((p) => {
        const pt = geoToSvg(p.lat, p.lng);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ');
  }, [route, currentLevel, bbox]);

  // Pan & Zoom handlers
  const handleMouseDown = (e) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - panOffset.x, y: e.clientY - panOffset.y });
  };

  const handleMouseMove = (e) => {
    if (!isDragging) return;
    setPanOffset({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
  };

  const handleMouseUp = () => setIsDragging(false);

  const resetView = () => {
    setZoomLevel(1);
    setPanOffset({ x: 0, y: 0 });
  };

  return (
    <div
      className={`schematic-container ${className}`}
      style={{
        position: 'relative',
        width: '100%',
        height: '520px',
        background: '#f8fafc',
        borderRadius: '16px',
        overflow: 'hidden',
        border: '1px solid #e2e8f0',
        boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
        userSelect: 'none',
      }}
    >
      {/* Zoom / Pan Controls Overlay */}
      <div
        style={{
          position: 'absolute',
          top: '12px',
          right: '12px',
          zIndex: 10,
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          background: 'rgba(255, 255, 255, 0.92)',
          backdropFilter: 'blur(8px)',
          padding: '6px',
          borderRadius: '8px',
          border: '1px solid #cbd5e1',
          boxShadow: '0 2px 4px rgba(0,0,0,0.06)',
        }}
      >
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => setZoomLevel((z) => Math.min(z + 0.25, 3))}
          style={{ width: '32px', height: '32px', fontWeight: 800, fontSize: '1.1rem', cursor: 'pointer' }}
        >
          +
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => setZoomLevel((z) => Math.max(z - 0.25, 0.75))}
          style={{ width: '32px', height: '32px', fontWeight: 800, fontSize: '1.1rem', cursor: 'pointer' }}
        >
          −
        </button>
        <button
          type="button"
          aria-label="Reset zoom"
          onClick={resetView}
          title="Reset View"
          style={{ width: '32px', height: '32px', fontSize: '0.8rem', cursor: 'pointer' }}
        >
          🎯
        </button>
      </div>

      {/* SVG Canvas */}
      <svg
        ref={svgRef}
        role="img"
        aria-label={`Campus schematic map floor ${currentLevel}`}
        viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
        style={{
          width: '100%',
          height: '100%',
          cursor: isDragging ? 'grabbing' : 'grab',
          transform: `scale(${zoomLevel}) translate(${panOffset.x / zoomLevel}px, ${panOffset.y / zoomLevel}px)`,
          transformOrigin: 'center center',
          transition: isDragging ? 'none' : 'transform 0.15s ease-out',
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <defs>
          <pattern id="schematic-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#f1f5f9" strokeWidth="1" />
          </pattern>
          <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Background Grid */}
        <rect width={SVG_WIDTH} height={SVG_HEIGHT} fill="#f8fafc" />
        <rect width={SVG_WIDTH} height={SVG_HEIGHT} fill="url(#schematic-grid)" />

        {/* Floor Plan Overlay (if present for this level) */}
        {overlay?.imageUrl && overlay?.bounds && (
          <image
            href={overlay.imageUrl}
            x={geoToSvg(overlay.bounds.north, overlay.bounds.west).x}
            y={geoToSvg(overlay.bounds.north, overlay.bounds.west).y}
            width={Math.abs(geoToSvg(overlay.bounds.north, overlay.bounds.east).x - geoToSvg(overlay.bounds.north, overlay.bounds.west).x)}
            height={Math.abs(geoToSvg(overlay.bounds.south, overlay.bounds.west).y - geoToSvg(overlay.bounds.north, overlay.bounds.west).y)}
            opacity={overlay.opacity ?? 0.65}
            preserveAspectRatio="none"
          />
        )}

        {/* Walkway Graph Edges */}
        <g className="schematic-edges">
          {levelEdges.map((edge) => {
            const f = nodeMap.get(String(edge.from));
            const t = nodeMap.get(String(edge.to));
            if (!f || !t) return null;
            const p1 = geoToSvg(f.location.lat, f.location.lng);
            const p2 = geoToSvg(t.location.lat, t.location.lng);
            const isStairs = edge.kind === 'stairs';
            const isLift = edge.kind === 'lift';

            return (
              <line
                key={edge._id || `${edge.from}-${edge.to}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={isStairs ? '#f59e0b' : isLift ? '#8b5cf6' : '#cbd5e1'}
                strokeWidth={isStairs || isLift ? 3 : 2}
                strokeDasharray={isStairs ? '4 3' : edge.indoor ? '6 3' : 'none'}
                strokeLinecap="round"
              />
            );
          })}
        </g>

        {/* Walkway Graph Nodes (intersections / connectors) */}
        <g className="schematic-nodes">
          {levelNodes.map((node) => {
            const pt = geoToSvg(node.location.lat, node.location.lng);
            const isConnector = node.kind === 'lift' || node.kind === 'stairs';
            return (
              <circle
                key={node._id || node.nodeId}
                cx={pt.x}
                cy={pt.y}
                r={isConnector ? 5 : 2.5}
                fill={node.kind === 'lift' ? '#8b5cf6' : node.kind === 'stairs' ? '#f59e0b' : '#94a3b8'}
              >
                <title>{node.name || `${node.kind} node`}</title>
              </circle>
            );
          })}
        </g>

        {/* Active Route Polyline */}
        {routePoints && (
          <g className="schematic-route" filter="url(#glow)">
            <polyline
              points={routePoints}
              fill="none"
              stroke="#2563eb"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="8 4"
            />
          </g>
        )}

        {/* Places / Points of Interest */}
        <g className="schematic-places">
          {levelPlaces.map((place) => {
            if (!place.location?.lat || !place.location?.lng) return null;
            const pt = geoToSvg(place.location.lat, place.location.lng);
            const isSelected = selectedPlaceId === place._id;
            const isClosed = place.status === 'closed' || place.status === 'temporarily-closed';

            return (
              <g
                key={place._id}
                transform={`translate(${pt.x}, ${pt.y})`}
                onClick={() => onSelectPlace(place)}
                style={{ cursor: 'pointer' }}
                tabIndex={0}
                role="button"
                aria-label={`${place.name} (${place.category})`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectPlace(place);
                  }
                }}
              >
                {/* Highlight ring for selected place */}
                {isSelected && (
                  <circle
                    r="20"
                    fill="rgba(37, 99, 235, 0.18)"
                    stroke="#2563eb"
                    strokeWidth="2"
                    strokeDasharray="4 2"
                  />
                )}

                {/* Marker background circle */}
                <circle
                  r="13"
                  fill={isClosed ? '#fee2e2' : isSelected ? '#1d4ed8' : '#ffffff'}
                  stroke={isClosed ? '#ef4444' : isSelected ? '#ffffff' : '#2563eb'}
                  strokeWidth="2"
                />

                {/* Text Label */}
                <text
                  y="26"
                  textAnchor="middle"
                  fill="#0f172a"
                  fontSize="11"
                  fontWeight="600"
                  style={{
                    paintOrder: 'stroke',
                    stroke: '#ffffff',
                    strokeWidth: '3px',
                    strokeLinejoin: 'round',
                  }}
                >
                  {place.name}
                </text>
              </g>
            );
          })}
        </g>

        {/* Start Point Pin (Green) */}
        {startPoint?.lat && startPoint?.lng && (
          <g
            transform={`translate(${geoToSvg(startPoint.lat, startPoint.lng).x}, ${geoToSvg(startPoint.lat, startPoint.lng).y})`}
          >
            <circle r="15" fill="rgba(16, 185, 129, 0.25)" />
            <circle r="7" fill="#10b981" stroke="#ffffff" strokeWidth="2" />
            <text y="-12" textAnchor="middle" fill="#047857" fontSize="10" fontWeight="700">
              START
            </text>
          </g>
        )}

        {/* Destination Point Pin (Red) */}
        {destPoint?.lat && destPoint?.lng && (
          <g
            transform={`translate(${geoToSvg(destPoint.lat, destPoint.lng).x}, ${geoToSvg(destPoint.lat, destPoint.lng).y})`}
          >
            <circle r="15" fill="rgba(239, 68, 68, 0.25)" />
            <circle r="7" fill="#ef4444" stroke="#ffffff" strokeWidth="2" />
            <text y="-12" textAnchor="middle" fill="#b91c1c" fontSize="10" fontWeight="700">
              DEST
            </text>
          </g>
        )}

        {/* Live User Geolocation Dot (Blue) */}
        {userLocation?.lat && userLocation?.lng && (
          <g
            transform={`translate(${geoToSvg(userLocation.lat, userLocation.lng).x}, ${geoToSvg(userLocation.lat, userLocation.lng).y})`}
          >
            <circle r="18" fill="rgba(59, 130, 246, 0.2)" />
            <circle r="6" fill="#3b82f6" stroke="#ffffff" strokeWidth="2" />
          </g>
        )}
      </svg>
    </div>
  );
}
