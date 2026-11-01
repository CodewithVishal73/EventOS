/**
 * A* Routing Engine with Multi-Floor Navigation & Accessibility Profiles
 * Deterministic, offline-first, dependency-free.
 */

import { haversineDistance } from './geometry.js';
import {
  DEFAULT_WALK_SPEED_MPS,
  STEP_FREE_WALK_SPEED_MPS,
  STAIRS_SECONDS_PER_LEVEL,
  LIFT_WAIT_SECONDS,
  RAMP_SECONDS_PER_LEVEL,
} from './constants.js';
import { snapToGraph } from './graph.js';
import { generateSteps } from './steps.js';

/**
 * Lightweight Binary Min-Heap Priority Queue for A* search.
 */
class MinHeap {
  constructor() {
    this.heap = [];
  }

  size() {
    return this.heap.length;
  }

  push(item) {
    this.heap.push(item);
    this._bubbleUp(this.heap.length - 1);
  }

  pop() {
    if (this.heap.length === 0) return null;
    const top = this.heap[0];
    const bottom = this.heap.pop();
    if (this.heap.length > 0) {
      this.heap[0] = bottom;
      this._sinkDown(0);
    }
    return top;
  }

  _bubbleUp(index) {
    const item = this.heap[index];
    while (index > 0) {
      const parentIdx = (index - 1) >> 1;
      const parent = this.heap[parentIdx];
      if (item.priority >= parent.priority) break;
      this.heap[index] = parent;
      index = parentIdx;
    }
    this.heap[index] = item;
  }

  _sinkDown(index) {
    const length = this.heap.length;
    const item = this.heap[index];
    while (true) {
      const leftIdx = (index << 1) + 1;
      const rightIdx = leftIdx + 1;
      let swapIdx = null;

      if (leftIdx < length) {
        if (this.heap[leftIdx].priority < item.priority) {
          swapIdx = leftIdx;
        }
      }

      if (rightIdx < length) {
        if (
          (swapIdx === null && this.heap[rightIdx].priority < item.priority) ||
          (swapIdx !== null && this.heap[rightIdx].priority < this.heap[leftIdx].priority)
        ) {
          swapIdx = rightIdx;
        }
      }

      if (swapIdx === null) break;
      this.heap[index] = this.heap[swapIdx];
      index = swapIdx;
    }
    this.heap[index] = item;
  }
}

/**
 * Resolves an input target (Place ID, Place object, Node ID, or Coordinate) to a node on the graph.
 *
 * @param {any} target
 * @param {IndexedGraph} graph
 * @returns {{ nodeId: string, point: { lat: number, lng: number, level: any }, place?: object } | null}
 */
export function resolveTargetNode(target, graph) {
  if (!target || !graph) return null;

  // 1. Direct Place Object or Object with location: { lat, lng }
  if (typeof target === 'object' && target.location && typeof target.location.lat === 'number') {
    const id = target._id || target.id || target.name;
    const placeRecord = (id ? graph.placeMap.get(String(id)) : null) || target;
    if (placeRecord.nodeId && graph.nodeMap.has(placeRecord.nodeId)) {
      const node = graph.nodeMap.get(placeRecord.nodeId);
      return { nodeId: node.nodeId, point: node.location, place: placeRecord };
    }
    // Snap place coordinate
    const snap = snapToGraph(placeRecord.location, graph, { level: placeRecord.level });
    if (snap) {
      return { nodeId: snap.nodeId, point: snap.point, place: placeRecord };
    }
    return null;
  }

  // 2. Place ID (String)
  if (typeof target === 'string') {
    if (graph.placeMap.has(target)) {
      const p = graph.placeMap.get(target);
      if (p.nodeId && graph.nodeMap.has(p.nodeId)) {
        const node = graph.nodeMap.get(p.nodeId);
        return { nodeId: node.nodeId, point: node.location, place: p };
      }
      const snap = snapToGraph(p.location, graph, { level: p.level });
      if (snap) {
        return { nodeId: snap.nodeId, point: snap.point, place: p };
      }
    }
    // Node ID
    if (graph.nodeMap.has(target)) {
      const node = graph.nodeMap.get(target);
      return { nodeId: node.nodeId, point: node.location };
    }
  }

  // 3. Coordinate Object { lat, lng, level? }
  if (typeof target === 'object' && typeof target.lat === 'number' && typeof target.lng === 'number') {
    const snap = snapToGraph(target, graph, { level: target.level });
    if (snap) {
      return { nodeId: snap.nodeId, point: snap.point };
    }
  }

  return null;
}

/**
 * Calculates level transition cost in seconds.
 */
function getLevelChangeSeconds(fromLevel, toLevel, edgeKind) {
  if (fromLevel === toLevel) return 0;
  const levelDiff = Math.abs(Number(toLevel) - Number(fromLevel)) || 1;

  switch (edgeKind) {
    case 'lift':
      return LIFT_WAIT_SECONDS;
    case 'stairs':
      return levelDiff * STAIRS_SECONDS_PER_LEVEL;
    case 'ramp':
      return levelDiff * RAMP_SECONDS_PER_LEVEL;
    default:
      return levelDiff * 20;
  }
}

/**
 * Core A* path search internal function.
 */
function runAStar(graph, startNodeId, targetNodeId, options = {}) {
  const {
    walkSpeed = DEFAULT_WALK_SPEED_MPS,
    profile = 'default',
    ignoreClosed = false,
    avoidEdges = new Set(),
  } = options;

  const targetNode = graph.nodeMap.get(targetNodeId);
  if (!targetNode) return null;

  const openSet = new MinHeap();
  const gScore = new Map(); // nodeId -> cost in seconds
  const fScore = new Map();
  const cameFrom = new Map(); // nodeId -> { fromNodeId, edge }

  gScore.set(startNodeId, 0);
  const startNode = graph.nodeMap.get(startNodeId);
  const startH = haversineDistance(startNode.location, targetNode.location) / walkSpeed;
  fScore.set(startNodeId, startH);

  openSet.push({ nodeId: startNodeId, priority: startH });

  const visited = new Set();

  while (openSet.size() > 0) {
    const current = openSet.pop();
    const currId = current.nodeId;

    if (currId === targetNodeId) {
      // Reconstruct path
      const pathNodes = [];
      const edgesUsed = [];
      let traceId = targetNodeId;

      while (traceId !== startNodeId) {
        const stepInfo = cameFrom.get(traceId);
        if (!stepInfo) break;
        pathNodes.unshift(graph.nodeMap.get(traceId));
        edgesUsed.unshift(stepInfo.edge);
        traceId = stepInfo.fromNodeId;
      }
      pathNodes.unshift(graph.nodeMap.get(startNodeId));

      return {
        pathNodes,
        edgesUsed,
        totalCostSeconds: gScore.get(targetNodeId),
      };
    }

    if (visited.has(currId)) continue;
    visited.add(currId);

    const neighbors = graph.adjacency.get(currId) || [];
    const currNode = graph.nodeMap.get(currId);

    for (const edge of neighbors) {
      const neighborId = edge.targetId;
      if (visited.has(neighborId)) continue;

      // Filter: Avoided edges
      if (avoidEdges.has(edge.edgeId)) continue;

      // Filter: Closed edges
      if (!ignoreClosed && edge.closed?.isClosed) continue;

      // Profile: Step-Free accessibility
      if (profile === 'stepFree') {
        if (!edge.accessible || edge.kind === 'stairs') {
          continue;
        }
      }

      // Compute edge time cost
      const neighborNode = graph.nodeMap.get(neighborId);
      const levelCost = getLevelChangeSeconds(currNode.level, neighborNode.level, edge.kind);
      let edgeCostSeconds = (edge.lengthMeters / walkSpeed) + levelCost;

      // Profile: Avoid stairs (heavy penalty)
      if (profile === 'avoidStairs' && edge.kind === 'stairs') {
        edgeCostSeconds += 300; // 5-minute equivalent penalty
      }

      const tentativeG = (gScore.get(currId) ?? Infinity) + edgeCostSeconds;

      if (tentativeG < (gScore.get(neighborId) ?? Infinity)) {
        cameFrom.set(neighborId, { fromNodeId: currId, edge });
        gScore.set(neighborId, tentativeG);

        const h = haversineDistance(neighborNode.location, targetNode.location) / walkSpeed;
        const f = tentativeG + h;
        fScore.set(neighborId, f);
        openSet.push({ nodeId: neighborId, priority: f });
      }
    }
  }

  return null; // No path found
}

/**
 * Finds a route between two points, places, or nodes.
 *
 * @param {IndexedGraph} graph
 * @param {any} from Start place, node ID, or coordinate
 * @param {any} to Destination place, node ID, or coordinate
 * @param {{ profile?: 'default'|'stepFree'|'avoidStairs', avoidEdges?: string[] }} [options]
 * @returns {RouteResult}
 */
export function findRoute(graph, from, to, options = {}) {
  const profile = options.profile || 'default';
  const avoidEdges = new Set(options.avoidEdges || []);
  const walkSpeed = profile === 'stepFree' ? STEP_FREE_WALK_SPEED_MPS : DEFAULT_WALK_SPEED_MPS;

  // 1. Resolve Start & Target Nodes
  const startResolved = resolveTargetNode(from, graph);
  const targetResolved = resolveTargetNode(to, graph);

  if (!startResolved) {
    return {
      ok: false,
      reason: 'start-not-on-graph',
      message: 'Start location could not be located on the walkway network.',
      distanceMeters: 0,
      durationSeconds: 0,
      path: [],
      steps: [],
      warnings: ['Start point is too far from campus walkways.'],
    };
  }

  if (!targetResolved) {
    return {
      ok: false,
      reason: 'start-not-on-graph',
      message: 'Destination location could not be located on the walkway network.',
      distanceMeters: 0,
      durationSeconds: 0,
      path: [],
      steps: [],
      warnings: ['Destination is not reachable via mapped walkways.'],
    };
  }

  // 2. Check if destination place is explicitly closed
  if (targetResolved.place && (targetResolved.place.status === 'closed' || targetResolved.place.status === 'temporarily-closed')) {
    const reasonText = targetResolved.place.statusReason
      ? ` (${targetResolved.place.statusReason})`
      : '';
    return {
      ok: false,
      reason: 'destination-closed',
      message: `Destination ${targetResolved.place.name} is currently ${targetResolved.place.status}${reasonText}.`,
      status: targetResolved.place.status,
      statusReason: targetResolved.place.statusReason,
      distanceMeters: 0,
      durationSeconds: 0,
      path: [],
      steps: [],
      warnings: [`Destination is marked ${targetResolved.place.status}.`],
    };
  }

  // 3. Check level connectivity when levels differ
  const startNode = graph.nodeMap.get(startResolved.nodeId);
  const targetNode = graph.nodeMap.get(targetResolved.nodeId);

  if (startNode.level !== targetNode.level) {
    // Check if graph has any connector edge that can bridge levels
    let hasConnector = false;
    graph.edgeMap.forEach((e) => {
      const fn = graph.nodeMap.get(e.from);
      const tn = graph.nodeMap.get(e.to);
      if (fn && tn && fn.level !== tn.level) {
        if (profile === 'stepFree' && (!e.accessible || e.kind === 'stairs')) {
          return;
        }
        hasConnector = true;
      }
    });

    if (!hasConnector) {
      return {
        ok: false,
        reason: 'level-mismatch',
        message: `No ${profile === 'stepFree' ? 'accessible (lift/ramp)' : 'level connector (stairs/lift)'} exists between Floor Level ${startNode.level} and Floor Level ${targetNode.level}.`,
        distanceMeters: 0,
        durationSeconds: 0,
        path: [],
        steps: [],
        warnings: ['Different building levels with no bridging connectors.'],
      };
    }
  }

  // 4. Run Standard A* Pathfinding
  const result = runAStar(graph, startResolved.nodeId, targetResolved.nodeId, {
    walkSpeed,
    profile,
    ignoreClosed: false,
    avoidEdges,
  });

  if (result) {
    // Path found successfully!
    let totalDistanceMeters = 0;
    const warnings = [];

    result.edgesUsed.forEach((e) => {
      totalDistanceMeters += e.lengthMeters;
      if (e.kind === 'stairs') {
        warnings.push('Route includes stairs.');
      }
    });

    const uniqueWarnings = Array.from(new Set(warnings));

    // Construct path coordinates
    const path = result.pathNodes.map((n) => ({
      lat: n.location.lat,
      lng: n.location.lng,
      level: n.level,
      nodeId: n.nodeId,
    }));

    // Generate human steps
    const steps = generateSteps(
      { path, edges: result.edgesUsed },
      { graph, destinationPlace: targetResolved.place }
    );

    return {
      ok: true,
      reason: null,
      distanceMeters: Math.round(totalDistanceMeters * 10) / 10,
      durationSeconds: Math.round(result.totalCostSeconds),
      path,
      steps,
      warnings: uniqueWarnings,
      profile,
    };
  }

  // 5. If no path found, check whether closed edges caused the blockage
  const testOpenResult = runAStar(graph, startResolved.nodeId, targetResolved.nodeId, {
    walkSpeed,
    profile,
    ignoreClosed: true,
    avoidEdges,
  });

  if (testOpenResult) {
    // Path would exist if closed edges were open!
    const closedEdges = testOpenResult.edgesUsed.filter((e) => e.closed?.isClosed);
    const closureReasons = closedEdges.map(
      (e) => e.closed?.reason || `Path segment ${e.edgeId} is closed`
    );

    return {
      ok: false,
      reason: 'blocked-by-closure',
      message: `The walkway to ${targetResolved.place?.name || 'destination'} is blocked by closed paths.`,
      closedEdges: closedEdges.map((e) => e.edgeId),
      closureReasons,
      distanceMeters: 0,
      durationSeconds: 0,
      path: [],
      steps: [],
      warnings: closureReasons,
    };
  }

  // 6. Completely disconnected graph components
  return {
    ok: false,
    reason: 'no-path',
    message: `No walkway connects to ${targetResolved.place?.name || 'the destination'}.`,
    distanceMeters: 0,
    durationSeconds: 0,
    path: [],
    steps: [],
    warnings: ['No connected walkway exists between these two locations.'],
  };
}
