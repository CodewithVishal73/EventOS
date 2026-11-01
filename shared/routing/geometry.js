/**
 * Geodesy and Geometric Utilities for Campus Routing
 * Zero-dependency pure functions for Haversine distance, bearings,
 * turn angles, point-to-segment projections, and orientation cross products.
 */

import { EARTH_RADIUS_METERS } from './constants.js';

const toRad = (deg) => (deg * Math.PI) / 180;
const toDeg = (rad) => (rad * 180) / Math.PI;

/**
 * Great-circle distance between two coordinates in meters via Haversine formula.
 * @param {{ lat: number, lng: number }} c1
 * @param {{ lat: number, lng: number }} c2
 * @returns {number} Distance in meters
 */
export function haversineDistance(c1, c2) {
  if (!c1 || !c2) return 0;
  if (c1.lat === c2.lat && c1.lng === c2.lng) return 0;

  const lat1 = toRad(c1.lat);
  const lat2 = toRad(c2.lat);
  const dLat = lat2 - lat1;
  const dLng = toRad(c2.lng - c1.lng);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return EARTH_RADIUS_METERS * c;
}

/**
 * Initial compass bearing from point 1 to point 2 in degrees [0, 360).
 * 0° = North, 90° = East, 180° = South, 270° = West.
 * @param {{ lat: number, lng: number }} from
 * @param {{ lat: number, lng: number }} to
 * @returns {number} Bearing in degrees [0, 360)
 */
export function initialBearing(from, to) {
  if (!from || !to) return 0;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  const brng = toDeg(Math.atan2(y, x));
  return (brng + 360) % 360;
}

/**
 * Difference between two bearings in degrees, normalized to [-180, 180].
 * Positive value = Clockwise turn (RIGHT).
 * Negative value = Counter-clockwise turn (LEFT).
 *
 * Example in all 4 quadrants:
 * - Traveling North (0°), turn East (90°): +90° (Right)
 * - Traveling East (90°), turn South (180°): +90° (Right)
 * - Traveling South (180°), turn West (270°): +90° (Right)
 * - Traveling West (270°), turn North (0°): +90° (Right)
 *
 * - Traveling North (0°), turn West (270°): -90° (Left)
 * - Traveling West (270°), turn South (180°): -90° (Left)
 * - Traveling South (180°), turn East (90°): -90° (Left)
 * - Traveling East (90°), turn North (0°): -90° (Left)
 *
 * @param {number} b1 Initial bearing (0..360)
 * @param {number} b2 New bearing (0..360)
 * @returns {number} Turn angle in [-180, 180]
 */
export function bearingDifference(b1, b2) {
  const diff = (b2 - b1 + 540) % 360 - 180;
  return diff === -180 ? 180 : diff;
}

/**
 * Project a coordinate onto a line segment [segA, segB].
 * Clamps to endpoints if projection falls outside.
 * Uses local metric equirectangular approximation around segment midpoint.
 *
 * @param {{ lat: number, lng: number }} point
 * @param {{ lat: number, lng: number }} segA
 * @param {{ lat: number, lng: number }} segB
 * @returns {{ point: { lat: number, lng: number }, distanceMeters: number, fraction: number }}
 */
export function projectPointOnSegment(point, segA, segB) {
  const segDist = haversineDistance(segA, segB);
  if (segDist < 1e-4) {
    return {
      point: { lat: segA.lat, lng: segA.lng },
      distanceMeters: haversineDistance(point, segA),
      fraction: 0,
    };
  }

  const midLat = toRad((segA.lat + segB.lat) / 2);
  const cosLat = Math.cos(midLat);

  // Local metric coords relative to segA
  const ax = 0;
  const ay = 0;
  const bx = (toRad(segB.lng - segA.lng) * EARTH_RADIUS_METERS) * cosLat;
  const by = toRad(segB.lat - segA.lat) * EARTH_RADIUS_METERS;

  const px = (toRad(point.lng - segA.lng) * EARTH_RADIUS_METERS) * cosLat;
  const py = toRad(point.lat - segA.lat) * EARTH_RADIUS_METERS;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;

  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));

  // Compute projected coordinate
  const projLat = segA.lat + t * (segB.lat - segA.lat);
  const projLng = segA.lng + t * (segB.lng - segA.lng);
  const projPoint = { lat: projLat, lng: projLng };

  const distanceMeters = haversineDistance(point, projPoint);

  return {
    point: projPoint,
    distanceMeters,
    fraction: t,
  };
}

/**
 * Determine which side the destination lies on relative to the final approach vector.
 * Returns 'left', 'right', or 'ahead'.
 *
 * @param {{ lat: number, lng: number }} prevPoint Penultimate node on route
 * @param {{ lat: number, lng: number }} lastPoint Final node on route
 * @param {{ lat: number, lng: number }} destPoint Destination place coordinate
 * @returns {'left' | 'right' | 'ahead'}
 */
export function destinationArrivalSide(prevPoint, lastPoint, destPoint) {
  if (!prevPoint || !lastPoint || !destPoint) return 'ahead';

  const approachBearing = initialBearing(prevPoint, lastPoint);
  const destBearing = initialBearing(lastPoint, destPoint);
  const angleDiff = bearingDifference(approachBearing, destBearing);

  // If the destination is within 25° of the approach vector, it is straight ahead
  if (Math.abs(angleDiff) <= 25) {
    return 'ahead';
  }

  // Positive angleDiff = clockwise = RIGHT; Negative = LEFT
  return angleDiff > 0 ? 'right' : 'left';
}

