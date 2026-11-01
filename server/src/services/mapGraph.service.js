/**
 * server/src/services/mapGraph.service.js
 * Comprehensive map algorithms, graph validation, GeoJSON processing, and OSM integration.
 */

const EARTH_RADIUS_METERS = 6371000;

/**
 * Calculates great-circle distance between two coordinates using the Haversine formula.
 * @param {number} lat1
 * @param {number} lon1
 * @param {number} lat2
 * @param {number} lon2
 * @returns {number} Distance in meters rounded to 2 decimal places
 */
export function haversineDistance(lat1, lon1, lat2, lon2) {
  if (lat1 === lat2 && lon1 === lon2) return 0;

  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const rLat1 = toRad(lat1);
  const rLat2 = toRad(lat2);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rLat1) * Math.cos(rLat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  const distance = EARTH_RADIUS_METERS * c;
  return Math.round(distance * 100) / 100;
}

/**
 * Validates a walkway graph and checks connectivity, snapped places, and anomalies.
 * @param {Array} nodes Array of MapNode objects
 * @param {Array} edges Array of MapEdge objects
 * @param {Array} places Array of Place objects
 * @returns {object} Validation report
 */
export function validateWalkwayGraph(nodes = [], edges = [], places = []) {
  const nodeMap = new Map();
  nodes.forEach((n) => {
    const id = String(n.nodeId || n._id);
    nodeMap.set(id, n);
  });

  const errors = [];
  const warnings = [];

  // 1. Edge integrity check
  const zeroLengthEdges = [];
  const veryLongEdges = [];
  const closedEdges = [];
  const validEdges = [];
  const edgePairSet = new Set();

  for (const edge of edges) {
    const fromId = String(edge.from);
    const toId = String(edge.to);
    const edgeId = edge.edgeId || `${fromId}->${toId}`;

    if (fromId === toId) {
      errors.push(`Self-loop detected on edge ${edgeId} (from: ${fromId}, to: ${toId})`);
      continue;
    }

    if (!nodeMap.has(fromId)) {
      errors.push(`Dangling edge ${edgeId}: from node '${fromId}' does not exist`);
      continue;
    }

    if (!nodeMap.has(toId)) {
      errors.push(`Dangling edge ${edgeId}: to node '${toId}' does not exist`);
      continue;
    }

    const pairKey = [fromId, toId].sort().join('<->');
    if (edgePairSet.has(pairKey)) {
      warnings.push(`Duplicate edge detected between node '${fromId}' and '${toId}'`);
    } else {
      edgePairSet.add(pairKey);
    }

    const length = Number(edge.lengthMeters) || 0;
    if (length < 0.1) {
      zeroLengthEdges.push({ edgeId, from: fromId, to: toId, length });
      warnings.push(`Edge ${edgeId} has near-zero length (${length}m)`);
    } else if (length > 500) {
      veryLongEdges.push({ edgeId, from: fromId, to: toId, length });
      warnings.push(`Edge ${edgeId} has very long length (${length}m). Verify coordinates.`);
    }

    if (edge.closed?.isClosed) {
      closedEdges.push({
        edgeId,
        from: fromId,
        to: toId,
        reason: edge.closed.reason || 'Closed',
        until: edge.closed.until,
      });
    }

    validEdges.push(edge);
  }

  // 2. Connected components calculation (undirected graph)
  const adj = new Map();
  for (const id of nodeMap.keys()) {
    adj.set(id, []);
  }

  for (const edge of validEdges) {
    const u = String(edge.from);
    const v = String(edge.to);
    adj.get(u)?.push(v);
    if (edge.bidirectional !== false) {
      adj.get(v)?.push(u);
    }
  }

  const visited = new Set();
  const connectedComponents = [];

  for (const id of nodeMap.keys()) {
    if (!visited.has(id)) {
      const component = [];
      const queue = [id];
      visited.add(id);

      while (queue.length > 0) {
        const curr = queue.shift();
        component.push(curr);

        const neighbors = adj.get(curr) || [];
        for (const next of neighbors) {
          if (!visited.has(next)) {
            visited.add(next);
            queue.push(next);
          }
        }
      }

      connectedComponents.push(component);
    }
  }

  if (connectedComponents.length > 1 && nodes.length > 0) {
    warnings.push(
      `Walkway graph has ${connectedComponents.length} disconnected components. Some parts of the campus cannot be navigated to.`
    );
  }

  // 3. Unsnapped places check & nearest node recommendation
  const unsnappedPlaces = [];
  const nodeArray = Array.from(nodeMap.values());

  for (const place of places) {
    const isSnapped = place.nodeId && nodeMap.has(String(place.nodeId));
    if (!isSnapped) {
      let nearestNode = null;
      let minDistance = Infinity;

      if (place.location?.lat != null && place.location?.lng != null) {
        for (const node of nodeArray) {
          if (node.level === place.level) {
            const dist = haversineDistance(
              place.location.lat,
              place.location.lng,
              node.location.lat,
              node.location.lng
            );
            if (dist < minDistance) {
              minDistance = dist;
              nearestNode = {
                nodeId: String(node.nodeId || node._id),
                name: node.name || `Node ${node.nodeId}`,
                distanceMeters: dist,
              };
            }
          }
        }
      }

      unsnappedPlaces.push({
        placeId: String(place._id || place.id || place.name),
        name: place.name,
        level: place.level,
        suggestedNode: nearestNode,
      });

      warnings.push(`Place '${place.name}' is not snapped to a walkway graph node.`);
    }
  }

  // 4. Reachability from entrances
  const entranceNodeIds = [];
  for (const node of nodeArray) {
    if (node.kind === 'entrance') {
      entranceNodeIds.push(String(node.nodeId || node._id));
    }
  }
  for (const place of places) {
    if (['gate', 'accessible-entrance'].includes(place.category) && place.nodeId && nodeMap.has(String(place.nodeId))) {
      entranceNodeIds.push(String(place.nodeId));
    }
  }

  const reachableFromEntrance = new Set();
  const entranceQueue = [...entranceNodeIds];
  entranceQueue.forEach((id) => reachableFromEntrance.add(id));

  while (entranceQueue.length > 0) {
    const curr = entranceQueue.shift();
    const neighbors = adj.get(curr) || [];
    for (const next of neighbors) {
      if (!reachableFromEntrance.has(next)) {
        reachableFromEntrance.add(next);
        entranceQueue.push(next);
      }
    }
  }

  const unreachablePlaces = [];
  if (entranceNodeIds.length > 0) {
    for (const place of places) {
      if (place.nodeId && nodeMap.has(String(place.nodeId))) {
        if (!reachableFromEntrance.has(String(place.nodeId))) {
          unreachablePlaces.push({
            placeId: String(place._id || place.id),
            name: place.name,
            nodeId: String(place.nodeId),
          });
          warnings.push(`Place '${place.name}' is unreachable from any main entrance/gate.`);
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: {
      nodesCount: nodes.length,
      edgesCount: edges.length,
      placesCount: places.length,
      componentsCount: connectedComponents.length,
    },
    connectedComponents: connectedComponents.map((c, i) => ({
      componentIndex: i + 1,
      size: c.length,
      nodeIds: c,
    })),
    unsnappedPlaces,
    unreachablePlaces,
    zeroLengthEdges,
    veryLongEdges,
    closedEdges,
  };
}

/**
 * Builds GeoJSON FeatureCollection from places, nodes, and edges.
 */
export function buildGeoJSON(places = [], nodes = [], edges = []) {
  const features = [];

  // 1. Places as Points
  for (const p of places) {
    if (p.location?.lat != null && p.location?.lng != null) {
      features.push({
        type: 'Feature',
        id: `place-${p._id || p.name}`,
        geometry: {
          type: 'Point',
          coordinates: [p.location.lng, p.location.lat],
        },
        properties: {
          featureType: 'place',
          id: String(p._id || ''),
          name: p.name,
          category: p.category,
          level: p.level || '0',
          status: p.status || 'open',
          visibility: p.visibility || 'public',
          stepFree: p.accessibility?.stepFree || false,
          nodeId: p.nodeId || null,
        },
      });
    }
  }

  // 2. Nodes as Points
  const nodeCoordMap = new Map();
  for (const n of nodes) {
    const id = String(n.nodeId || n._id);
    if (n.location?.lat != null && n.location?.lng != null) {
      nodeCoordMap.set(id, [n.location.lng, n.location.lat]);
      features.push({
        type: 'Feature',
        id: `node-${id}`,
        geometry: {
          type: 'Point',
          coordinates: [n.location.lng, n.location.lat],
        },
        properties: {
          featureType: 'node',
          nodeId: id,
          name: n.name || '',
          level: n.level || '0',
          kind: n.kind || 'junction',
          connectorGroup: n.connectorGroup || null,
        },
      });
    }
  }

  // 3. Edges as LineStrings
  for (const e of edges) {
    const fromCoord = nodeCoordMap.get(String(e.from));
    const toCoord = nodeCoordMap.get(String(e.to));
    if (fromCoord && toCoord) {
      features.push({
        type: 'Feature',
        id: `edge-${e.edgeId || e._id}`,
        geometry: {
          type: 'LineString',
          coordinates: [fromCoord, toCoord],
        },
        properties: {
          featureType: 'edge',
          edgeId: e.edgeId,
          from: String(e.from),
          to: String(e.to),
          lengthMeters: e.lengthMeters,
          accessible: e.accessible !== false,
          kind: e.kind || 'path',
          indoor: Boolean(e.indoor),
          isClosed: Boolean(e.closed?.isClosed),
        },
      });
    }
  }

  return {
    type: 'FeatureCollection',
    features,
  };
}

/**
 * Parses and sanitizes an incoming GeoJSON FeatureCollection.
 * Allows only Point and LineString geometries.
 */
export function parseGeoJSON(geojson) {
  if (!geojson || geojson.type !== 'FeatureCollection' || !Array.isArray(geojson.features)) {
    throw new Error('Invalid GeoJSON: must be a FeatureCollection');
  }

  if (geojson.features.length > 5000) {
    throw new Error('GeoJSON exceeds maximum limit of 5,000 features');
  }

  const places = [];
  const nodes = [];
  const edges = [];

  let nodeCounter = 1;
  let edgeCounter = 1;

  for (const f of geojson.features) {
    if (!f.geometry || !['Point', 'LineString'].includes(f.geometry.type)) {
      continue; // Skip unsupported geometry types
    }

    const props = f.properties || {};

    if (f.geometry.type === 'Point') {
      const [lng, lat] = f.geometry.coordinates || [];
      if (typeof lat !== 'number' || typeof lng !== 'number' || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        continue; // Discard invalid coordinates
      }

      if (props.featureType === 'node' || (!props.featureType && !props.category)) {
        nodes.push({
          nodeId: String(props.nodeId || f.id || `n-${nodeCounter++}`),
          location: { lat, lng },
          level: String(props.level || '0'),
          kind: ['junction', 'entrance', 'stairs', 'lift', 'ramp', 'door', 'access'].includes(props.kind)
            ? props.kind
            : 'junction',
          name: String(props.name || '').slice(0, 100),
          connectorGroup: props.connectorGroup ? String(props.connectorGroup).slice(0, 50) : null,
        });
      } else {
        places.push({
          name: String(props.name || 'Unnamed Place').slice(0, 200),
          category: props.category || 'other',
          location: { lat, lng },
          level: String(props.level || '0'),
          description: String(props.description || '').slice(0, 1000),
          status: ['open', 'closed', 'temporarily-closed'].includes(props.status) ? props.status : 'open',
          visibility: ['public', 'registered-only', 'staff-only'].includes(props.visibility)
            ? props.visibility
            : 'public',
          accessibility: {
            stepFree: Boolean(props.stepFree || props.accessibility?.stepFree),
          },
        });
      }
    } else if (f.geometry.type === 'LineString') {
      const coords = f.geometry.coordinates;
      if (Array.isArray(coords) && coords.length >= 2) {
        // Create edges between adjacent coordinate vertices
        for (let i = 0; i < coords.length - 1; i++) {
          const [lng1, lat1] = coords[i];
          const [lng2, lat2] = coords[i + 1];

          if (
            typeof lat1 === 'number' &&
            typeof lng1 === 'number' &&
            typeof lat2 === 'number' &&
            typeof lng2 === 'number'
          ) {
            const fromNodeId = `osm-n-${nodeCounter++}`;
            const toNodeId = `osm-n-${nodeCounter++}`;

            nodes.push({
              nodeId: fromNodeId,
              location: { lat: lat1, lng: lng1 },
              level: String(props.level || '0'),
              kind: 'junction',
            });
            nodes.push({
              nodeId: toNodeId,
              location: { lat: lat2, lng: lng2 },
              level: String(props.level || '0'),
              kind: 'junction',
            });

            const lengthMeters = haversineDistance(lat1, lng1, lat2, lng2);
            edges.push({
              edgeId: `e-${edgeCounter++}`,
              from: fromNodeId,
              to: toNodeId,
              lengthMeters,
              accessible: props.accessible !== false,
              kind: props.kind || 'path',
              indoor: Boolean(props.indoor),
              bidirectional: props.bidirectional !== false,
            });
          }
        }
      }
    }
  }

  return { places, nodes, edges };
}

