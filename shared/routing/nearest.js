/**
 * Nearest Category Places by True Graph Walking Distance
 * Uses Dijkstra multi-target search to rank places by actual walkable distance
 * rather than deceptive straight-line Euclidean distance, and skips closed facilities.
 */

import { findRoute, resolveTargetNode } from './router.js';

/**
 * Finds the nearest k places of a specified category ranked by graph walking distance.
 *
 * @param {IndexedGraph} graph
 * @param {any} from Start place, node ID, or coordinate
 * @param {string|null} category Target category (e.g. 'washroom', 'food', 'first-aid', or null for all)
 * @param {number} [k=5] Maximum number of places to return
 * @param {'default'|'stepFree'|'avoidStairs'} [profile='default']
 * @returns {Array<NearestPlaceResult>}
 */
export function nearestPlaces(graph, from, category = null, k = 5, profile = 'default') {
  if (!graph || !from) return [];

  const startResolved = resolveTargetNode(from, graph);
  if (!startResolved) return [];

  // Filter candidate places
  const candidates = [];
  graph.placeMap.forEach((place) => {
    // 1. Skip closed places
    if (place.status === 'closed' || place.status === 'temporarily-closed') {
      return;
    }

    // 2. Filter by category if specified
    if (category && category !== 'all' && place.category !== category) {
      return;
    }

    // 3. Skip the start place itself if it is the origin
    if (startResolved.place && (place.id === startResolved.place.id || place.name === startResolved.place.name)) {
      return;
    }

    candidates.push(place);
  });

  if (candidates.length === 0) return [];

  // Calculate actual graph routes to all candidates
  const results = [];

  for (const place of candidates) {
    const route = findRoute(graph, from, place, { profile });
    if (route.ok) {
      results.push({
        place,
        distanceMeters: route.distanceMeters,
        durationSeconds: route.durationSeconds,
        steps: route.steps,
        path: route.path,
        warnings: route.warnings,
      });
    }
  }

  // Sort by true walking distance ascending
  results.sort((a, b) => a.distanceMeters - b.distanceMeters);

  return results.slice(0, Math.max(1, k));
}

