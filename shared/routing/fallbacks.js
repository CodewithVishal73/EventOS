/**
 * Fallback Guidance & External Maps Navigation Links
 * Provides straight-line bearing guidance when no graph route exists,
 * and zero-dependency links to external map providers without API keys.
 */

import { haversineDistance, initialBearing } from './geometry.js';
import { getCompassWord } from './steps.js';

/**
 * Returns compass abbreviation for a bearing.
 * @param {number} bearing
 * @returns {string} E.g. 'N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'
 */
export function getCompassAbbr(bearing) {
  const normalized = (bearing + 360) % 360;
  if (normalized >= 337.5 || normalized < 22.5) return 'N';
  if (normalized >= 22.5 && normalized < 67.5) return 'NE';
  if (normalized >= 67.5 && normalized < 112.5) return 'E';
  if (normalized >= 112.5 && normalized < 157.5) return 'SE';
  if (normalized >= 157.5 && normalized < 202.5) return 'S';
  if (normalized >= 202.5 && normalized < 247.5) return 'SW';
  if (normalized >= 247.5 && normalized < 292.5) return 'W';
  return 'NW';
}

/**
 * Generates approximate straight-line guidance when graph route is unavailable.
 *
 * @param {{ lat: number, lng: number }} from Coordinate of origin
 * @param {{ lat: number, lng: number }} to Coordinate of destination
 * @param {string} [destinationName='destination']
 * @returns {FallbackGuidance}
 */
export function getFallbackGuidance(from, to, destinationName = 'destination') {
  if (!from || !to) {
    return {
      approximate: true,
      bearing: 0,
      compassWord: 'north',
      compassAbbr: 'N',
      distanceMeters: 0,
      exactDistanceMeters: 0,
      text: 'Destination direction unavailable',
      destinationName,
    };
  }

  const exactDist = haversineDistance(from, to);
  const bearing = Math.round(initialBearing(from, to));
  const compassWord = getCompassWord(bearing);
  const compassAbbr = getCompassAbbr(bearing);

  // Round distance humanly (e.g. 248m -> 250m)
  let roundedDist = Math.round(exactDist);
  if (roundedDist > 50) {
    roundedDist = Math.round(roundedDist / 10) * 10;
  }

  const text = `Head ${compassWord}, about ${roundedDist} m`;

  return {
    approximate: true,
    bearing,
    compassWord,
    compassAbbr,
    distanceMeters: roundedDist,
    exactDistanceMeters: Math.round(exactDist * 10) / 10,
    text,
    destinationName,
  };
}

/**
 * Builds external navigation links for third-party navigation apps.
 * Requires zero API keys and supports walking mode.
 *
 * @param {{ lat: number, lng: number, name?: string }} destination
 * @returns {{ google: string, apple: string, osm: string, geo: string }}
 */
export function buildExternalNavLinks({ lat, lng, name = '' }) {
  const safeLat = Number(lat);
  const safeLng = Number(lng);
  const safeName = String(name || '').trim();
  const encodedName = encodeURIComponent(safeName || 'Destination');

  // Google Maps Direction API (travelmode=walking)
  const google = `https://www.google.com/maps/dir/?api=1&destination=${safeLat},${safeLng}&travelmode=walking`;

  // Apple Maps (dirflg=w for walking)
  const apple = `https://maps.apple.com/?daddr=${safeLat},${safeLng}&dirflg=w&q=${encodedName}`;

  // OpenStreetMap Directions
  const osm = `https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=%3B${safeLat}%2C${safeLng}`;

  // Native Geo URI standard (RFC 5870)
  const geo = `geo:${safeLat},${safeLng}?q=${encodedName}`;

  return {
    google,
    apple,
    osm,
    geo,
  };
}

