/**
 * Campus Graph Representation & Snapping
 * Converts MapNodes, MapEdges, and Places into an indexed adjacency structure
 * optimized for A* heuristic search and spatial snapping.
 */

import { haversineDistance, projectPointOnSegment } from './geometry.js';
import { DEFAULT_SNAP_MAX_METERS } from './constants.js';

/**
 * Builds an indexed graph structure from map data.
 * Pure function, zero side-effects.
 *
 * @param {{ nodes: Array, edges: Array, places?: Array, levels?: Array }} mapData
 * @param {{ closedOverrides?: Record<string, { isClosed: boolean, reason?: string }> }} [options]
 * @returns {IndexedGraph}
 */
export function buildGraph(mapData = {}, options = {}) {
  const rawNodes = Array.isArray(mapData.nodes) ? mapData.nodes : [];
  const rawEdges = Array.isArray(mapData.edges) ? mapData.edges : [];
  const rawPlaces = Array.isArray(mapData.places) ? mapData.places : [];
  const rawLevels = Array.isArray(mapData.levels) ? mapData.levels : [];
  const closedOverrides = options.closedOverrides || {};

  // 1. Index Levels by key and order
  const levelMap = new Map();
  rawLevels.forEach((lvl, idx) => {
    const key = lvl.key !== undefined ? lvl.key : idx;
    levelMap.set(String(key), {
      key,
      label: lvl.label || `Level ${key}`,
      order: lvl.order !== undefined ? lvl.order : idx,
    });
  });

  // 2. Index Nodes by nodeId
  const nodeMap = new Map();
  rawNodes.forEach((n) => {
    if (!n || !n.nodeId || !n.location) return;
    const levelKey = n.level !== undefined ? n.level : 0;
    nodeMap.set(String(n.nodeId), {
      nodeId: String(n.nodeId),
      location: { lat: Number(n.location.lat), lng: Number(n.location.lng) },
      level: levelKey,
      kind: n.kind || 'junction',
      name: n.name || '',
      connectorGroup: n.connectorGroup || null,
    });
  });

  // 3. Build Adjacency List
  const adjacency = new Map();
  nodeMap.forEach((_, id) => {
    adjacency.set(id, []);
  });

  const edgeMap = new Map();

  rawEdges.forEach((e) => {
    if (!e || !e.from || !e.to) return;
    const fromId = String(e.from);
    const toId = String(e.to);

    // Verify both endpoints exist
    const nodeFrom = nodeMap.get(fromId);
    const nodeTo = nodeMap.get(toId);
    if (!nodeFrom || !nodeTo) return;

    const edgeId = e.edgeId || `${fromId}_${toId}`;
    
    // Compute length if missing or zero
    let lengthMeters = Number(e.lengthMeters);
    if (!lengthMeters || lengthMeters <= 0) {
      lengthMeters = haversineDistance(nodeFrom.location, nodeTo.location);
    }
    // Connector edges between floors may have zero haversine distance; give reasonable default
    if (lengthMeters <= 0 && nodeFrom.level !== nodeTo.level) {
      lengthMeters = 5.0; // standard vertical transition equivalent
    }

    // Apply closure override if present
    const override = closedOverrides[edgeId];
    const isClosed = override !== undefined
      ? Boolean(override.isClosed)
      : Boolean(e.closed?.isClosed);
    const closureReason = override?.reason || e.closed?.reason || '';

    const edgeRecord = {
      edgeId,
      from: fromId,
      to: toId,
      lengthMeters: Math.max(0.1, lengthMeters),
      bidirectional: e.bidirectional !== false,
      accessible: e.accessible !== false, // default true
      kind: e.kind || 'path',
      indoor: Boolean(e.indoor),
      closed: {
        isClosed,
        reason: closureReason,
        until: e.closed?.until || null,
      },
    };

    edgeMap.set(edgeId, edgeRecord);

    // Add forward edge
    if (adjacency.has(fromId)) {
      adjacency.get(fromId).push({
        targetId: toId,
        edgeId,
        lengthMeters: edgeRecord.lengthMeters,
        accessible: edgeRecord.accessible,
        kind: edgeRecord.kind,
        indoor: edgeRecord.indoor,
        closed: edgeRecord.closed,
        from: fromId,
        to: toId,
      });
    }

    // Add reverse edge if bidirectional
    if (edgeRecord.bidirectional && adjacency.has(toId)) {
      adjacency.get(toId).push({
        targetId: fromId,
        edgeId,
        lengthMeters: edgeRecord.lengthMeters,
        accessible: edgeRecord.accessible,
        kind: edgeRecord.kind,
        indoor: edgeRecord.indoor,
        closed: edgeRecord.closed,
        from: toId,
        to: fromId,
      });
    }
  });

  // 4. Index Places & Link with Nodes
  const placeMap = new Map();
  rawPlaces.forEach((p) => {
    if (!p) return;
    const id = String(p._id || p.id || p.name);
    const placeRecord = {
      id,
      name: p.name || 'Unnamed Place',
      aliases: Array.isArray(p.aliases) ? p.aliases : [],
      category: p.category || 'other',
      description: p.description || '',
      location: p.location ? { lat: Number(p.location.lat), lng: Number(p.location.lng) } : null,
      level: p.level !== undefined ? p.level : 0,
      nodeId: p.nodeId ? String(p.nodeId) : null,
      accessibility: p.accessibility || {},
      status: p.status || 'open',
      statusReason: p.statusReason || '',
      visibility: p.visibility || 'public',
      openingHours: p.openingHours || null,
    };

    // If place has no explicit nodeId or referenced node does not exist, snap to nearest node
    if (placeRecord.location && (!placeRecord.nodeId || !nodeMap.has(placeRecord.nodeId))) {
      let nearestNode = null;
      let minDistance = Infinity;

      nodeMap.forEach((n) => {
        if (n.level === placeRecord.level) {
          const d = haversineDistance(placeRecord.location, n.location);
          if (d < minDistance) {
            minDistance = d;
            nearestNode = n.nodeId;
          }
        }
      });

      if (nearestNode && minDistance <= DEFAULT_SNAP_MAX_METERS * 2) {
        placeRecord.nodeId = nearestNode;
        placeRecord.snapDistanceMeters = minDistance;
      }
    }

    placeMap.set(id, placeRecord);
  });

  return {
    nodeMap,
    edgeMap,
    adjacency,
    placeMap,
    levelMap,
    raw: {
      nodes: rawNodes,
      edges: rawEdges,
      places: rawPlaces,
      levels: rawLevels,
    },
  };
}

/**
 * Snaps a coordinate point to the nearest node or edge on the graph.
 *
 * @param {{ lat: number, lng: number, level?: any }} point
 * @param {IndexedGraph} graph
 * @param {{ maxMeters?: number, level?: any }} [options]
 * @returns {{ nodeId: string, point: { lat: number, lng: number, level: any }, distanceMeters: number, edgeId?: string, snappedTo: 'node'|'edge' } | null}
 */
export function snapToGraph(point, graph, options = {}) {
  if (!point || typeof point.lat !== 'number' || typeof point.lng !== 'number' || !graph) {
    return null;
  }

  const maxMeters = options.maxMeters !== undefined ? options.maxMeters : DEFAULT_SNAP_MAX_METERS;
  const targetLevel = options.level !== undefined && options.level !== null
    ? options.level
    : (point.level !== undefined && point.level !== null ? point.level : null);

  let bestMatch = null;
  let minDistance = maxMeters;

  // 1. Check direct node distances
  graph.nodeMap.forEach((node) => {
    if (targetLevel !== null && String(node.level) !== String(targetLevel)) {
      return;
    }
    const d = haversineDistance(point, node.location);
    if (d <= minDistance) {
      minDistance = d;
      bestMatch = {
        nodeId: node.nodeId,
        point: { lat: node.location.lat, lng: node.location.lng, level: node.level },
        distanceMeters: d,
        snappedTo: 'node',
      };
    }
  });

  // 2. Check edge projections (allows snapping along a path between distant nodes)
  graph.edgeMap.forEach((edge) => {
    const fromNode = graph.nodeMap.get(edge.from);
    const toNode = graph.nodeMap.get(edge.to);
    if (!fromNode || !toNode) return;

    if (targetLevel !== null) {
      if (String(fromNode.level) !== String(targetLevel) && String(toNode.level) !== String(targetLevel)) {
        return;
      }
    }

    const proj = projectPointOnSegment(point, fromNode.location, toNode.location);
    if (proj.distanceMeters < minDistance) {
      minDistance = proj.distanceMeters;
      // Pick the closer endpoint node to navigate from
      const closerNodeId = proj.fraction <= 0.5 ? fromNode.nodeId : toNode.nodeId;
      const closerNode = graph.nodeMap.get(closerNodeId);
      bestMatch = {
        nodeId: closerNodeId,
        point: { ...proj.point, level: closerNode?.level ?? fromNode.level },
        distanceMeters: proj.distanceMeters,
        edgeId: edge.edgeId,
        snappedTo: 'edge',
      };
    }
  });

  return bestMatch;
}

