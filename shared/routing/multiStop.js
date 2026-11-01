/**
 * Multi-Stop Ordered Route Planning
 * Sequentially routes across a list of stops and provides per-leg and aggregate totals.
 */

import { findRoute } from './router.js';

/**
 * Computes an ordered multi-stop route.
 *
 * @param {IndexedGraph} graph
 * @param {Array<any>} stops Array of places, node IDs, or coordinates
 * @param {object} [options] Routing options (profile, avoidEdges)
 * @returns {MultiStopResult}
 */
export function routeMultiStop(graph, stops = [], options = {}) {
  if (!Array.isArray(stops) || stops.length < 2) {
    return {
      ok: false,
      reason: 'insufficient-stops',
      message: 'At least two stops are required for multi-stop routing.',
      legs: [],
      totalDistanceMeters: 0,
      totalDurationSeconds: 0,
      combinedPath: [],
      combinedSteps: [],
      warnings: ['Provide at least two stops.'],
    };
  }

  const legs = [];
  let totalDistanceMeters = 0;
  let totalDurationSeconds = 0;
  const combinedPath = [];
  const combinedSteps = [];
  const allWarnings = [];

  for (let i = 0; i < stops.length - 1; i++) {
    const fromStop = stops[i];
    const toStop = stops[i + 1];

    const legResult = findRoute(graph, fromStop, toStop, options);

    legs.push({
      legIndex: i,
      from: fromStop,
      to: toStop,
      ...legResult,
    });

    if (!legResult.ok) {
      return {
        ok: false,
        failedLegIndex: i,
        reason: legResult.reason,
        message: `Leg ${i + 1} failed: ${legResult.message || legResult.reason}`,
        legs,
        totalDistanceMeters,
        totalDurationSeconds,
        combinedPath,
        combinedSteps,
        warnings: [...allWarnings, ...(legResult.warnings || [])],
      };
    }

    totalDistanceMeters += legResult.distanceMeters;
    totalDurationSeconds += legResult.durationSeconds;

    if (legResult.warnings?.length) {
      allWarnings.push(...legResult.warnings);
    }

    // Append path without duplicating boundary waypoint
    if (combinedPath.length === 0) {
      combinedPath.push(...legResult.path);
    } else {
      combinedPath.push(...legResult.path.slice(1));
    }

    combinedSteps.push(...legResult.steps);
  }

  return {
    ok: true,
    legs,
    totalDistanceMeters: Math.round(totalDistanceMeters * 10) / 10,
    totalDurationSeconds: Math.round(totalDurationSeconds),
    combinedPath,
    combinedSteps,
    warnings: Array.from(new Set(allWarnings)),
  };
}

