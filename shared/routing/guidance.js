/**
 * Live Navigation Guidance Helpers
 * Real-time off-route detection with hysteresis count filtering and progress tracking.
 */

import { haversineDistance, projectPointOnSegment } from './geometry.js';
import { OFF_ROUTE_THRESHOLD_METERS, OFF_ROUTE_HYSTERESIS_COUNT } from './constants.js';

/**
 * Checks if a participant's live position is off the computed route.
 * Employs hysteresis count to prevent GPS noise and drift from spuriously triggering reroutes.
 *
 * @param {{ lat: number, lng: number, level?: any }} position Current device position
 * @param {{ path: Array<{ lat: number, lng: number, level?: any }> }} route Computed route object
 * @param {number} [thresholdMeters=OFF_ROUTE_THRESHOLD_METERS] Max acceptable distance from route
 * @param {number} [hysteresisCount=OFF_ROUTE_HYSTERESIS_COUNT] Number of consecutive off-route readings required
 * @param {{ consecutiveOffCount?: number }} [state={ consecutiveOffCount: 0 }] Mutable or persistent state
 * @returns {{ isOffRoute: boolean, distanceMeters: number, consecutiveOffCount: number }}
 */
export function isOffRoute(
  position,
  route,
  thresholdMeters = OFF_ROUTE_THRESHOLD_METERS,
  hysteresisCount = OFF_ROUTE_HYSTERESIS_COUNT,
  state = { consecutiveOffCount: 0 }
) {
  if (!position || !route || !Array.isArray(route.path) || route.path.length < 2) {
    return {
      isOffRoute: false,
      distanceMeters: 0,
      consecutiveOffCount: state.consecutiveOffCount || 0,
    };
  }

  let minDistance = Infinity;

  for (let i = 0; i < route.path.length - 1; i++) {
    const segA = route.path[i];
    const segB = route.path[i + 1];

    // If level is specified, prioritize segments matching the user's floor level
    if (position.level !== undefined && segA.level !== undefined && String(position.level) !== String(segA.level)) {
      continue;
    }

    const proj = projectPointOnSegment(position, segA, segB);
    if (proj.distanceMeters < minDistance) {
      minDistance = proj.distanceMeters;
    }
  }

  // If level filtering eliminated all segments, recompute without level filter
  if (minDistance === Infinity) {
    for (let i = 0; i < route.path.length - 1; i++) {
      const proj = projectPointOnSegment(position, route.path[i], route.path[i + 1]);
      if (proj.distanceMeters < minDistance) {
        minDistance = proj.distanceMeters;
      }
    }
  }

  const roundedDistance = Math.round(minDistance * 10) / 10;
  const isCurrentlyDiverged = roundedDistance > thresholdMeters;

  let currentCount = state.consecutiveOffCount || 0;

  if (isCurrentlyDiverged) {
    currentCount += 1;
  } else {
    currentCount = 0;
  }

  state.consecutiveOffCount = currentCount;

  return {
    isOffRoute: currentCount >= hysteresisCount,
    distanceMeters: roundedDistance,
    consecutiveOffCount: currentCount,
  };
}

/**
 * Computes progress and distance traveled/remaining along a route.
 *
 * @param {{ lat: number, lng: number }} position Current user position
 * @param {{ path: Array<{ lat: number, lng: number }>, distanceMeters?: number }} route
 * @returns {{ distanceTraveledMeters: number, distanceRemainingMeters: number, fractionComplete: number, nearestPoint: { lat: number, lng: number }, distanceFromRouteMeters: number }}
 */
export function progressAlong(position, route) {
  if (!position || !route || !Array.isArray(route.path) || route.path.length < 2) {
    return {
      distanceTraveledMeters: 0,
      distanceRemainingMeters: 0,
      fractionComplete: 0,
      nearestPoint: position || { lat: 0, lng: 0 },
      distanceFromRouteMeters: 0,
    };
  }

  const path = route.path;
  let bestDist = Infinity;
  let bestProj = null;
  let bestSegIndex = 0;

  // Find nearest segment projection
  for (let i = 0; i < path.length - 1; i++) {
    const proj = projectPointOnSegment(position, path[i], path[i + 1]);
    if (proj.distanceMeters < bestDist) {
      bestDist = proj.distanceMeters;
      bestProj = proj;
      bestSegIndex = i;
    }
  }

  // Calculate accumulated distance up to the projected point
  let traveledMeters = 0;
  for (let i = 0; i < bestSegIndex; i++) {
    traveledMeters += haversineDistance(path[i], path[i + 1]);
  }
  traveledMeters += haversineDistance(path[bestSegIndex], bestProj.point);

  // Total polyline length
  let totalLength = 0;
  for (let i = 0; i < path.length - 1; i++) {
    totalLength += haversineDistance(path[i], path[i + 1]);
  }

  const remainingMeters = Math.max(0, totalLength - traveledMeters);
  const fraction = totalLength > 0 ? Math.min(1.0, Math.max(0.0, traveledMeters / totalLength)) : 1.0;

  return {
    distanceTraveledMeters: Math.round(traveledMeters * 10) / 10,
    distanceRemainingMeters: Math.round(remainingMeters * 10) / 10,
    fractionComplete: Math.round(fraction * 100) / 100,
    nearestPoint: bestProj.point,
    distanceFromRouteMeters: Math.round(bestDist * 10) / 10,
  };
}

