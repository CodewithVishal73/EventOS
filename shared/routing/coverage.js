/**
 * Network Coverage & Accessibility Audit Engine
 * Analyzes all-pairs place reachability, flags detour outliers (> 3x straight-line),
 * and detects places that are only accessible via stairs.
 */

import { haversineDistance } from './geometry.js';
import { findRoute } from './router.js';
import { DETOUR_OUTLIER_RATIO } from './constants.js';

/**
 * Generates an exhaustive network coverage and accessibility audit report.
 *
 * @param {IndexedGraph} graph
 * @param {Array<any>} [placesList] Optional list of places to audit (defaults to all graph places)
 * @param {{ detourRatio?: number }} [options]
 * @returns {CoverageReport}
 */
export function generateCoverageReport(graph, placesList = null, options = {}) {
  const detourThresholdRatio = options.detourRatio || DETOUR_OUTLIER_RATIO;

  // Collect places with valid locations
  const places = (placesList || Array.from(graph.placeMap.values())).filter(
    (p) => p && p.location && typeof p.location.lat === 'number' && typeof p.location.lng === 'number'
  );

  const totalPlaces = places.length;
  if (totalPlaces < 2) {
    return {
      totalPlaces,
      totalPairs: 0,
      reachablePairsCount: 0,
      reachabilityPercentage: 100,
      detourOutliers: [],
      stairsOnlyPlaces: [],
      unreachablePairs: [],
      summaryText: 'Need at least 2 places to generate a pairwise coverage report.',
    };
  }

  let totalPairs = 0;
  let reachablePairsCount = 0;
  const detourOutliers = [];
  const unreachablePairs = [];

  // Pairwise connectivity and detour analysis
  for (let i = 0; i < places.length; i++) {
    for (let j = 0; j < places.length; j++) {
      if (i === j) continue;
      totalPairs += 1;

      const fromPlace = places[i];
      const toPlace = places[j];

      // Skip closed destination places from unreachable count
      if (toPlace.status === 'closed' || toPlace.status === 'temporarily-closed') {
        totalPairs -= 1; // Do not penalize network for intentionally closed destinations
        continue;
      }

      const route = findRoute(graph, fromPlace, toPlace, { profile: 'default' });

      if (route.ok) {
        reachablePairsCount += 1;
        const straightDist = haversineDistance(fromPlace.location, toPlace.location);
        
        // Detour check: only consider pairs with straight-line distance >= 15m to avoid micro noise
        if (straightDist >= 15 && route.distanceMeters > 0) {
          const ratio = route.distanceMeters / straightDist;
          if (ratio >= detourThresholdRatio) {
            detourOutliers.push({
              from: fromPlace,
              to: toPlace,
              straightMeters: Math.round(straightDist),
              routeMeters: Math.round(route.distanceMeters),
              ratio: Math.round(ratio * 10) / 10,
            });
          }
        }
      } else {
        unreachablePairs.push({
          from: fromPlace,
          to: toPlace,
          reason: route.reason,
        });
      }
    }
  }

  // Detect Stairs-Only places:
  // Find places that are reachable via 'default' profile but become completely unreachable
  // under 'stepFree' profile (e.g. only connected via stairs, no lift or ramp)
  const stairsOnlyPlaces = [];

  // Identify a baseline reference place (entrance, gate, or first place on ground level)
  const referencePlace =
    places.find((p) => p.category === 'entrance' || p.category === 'gate') ||
    places.find((p) => p.level === 0 || p.level === '0') ||
    places[0];

  if (referencePlace) {
    for (const place of places) {
      if (place.id === referencePlace.id) continue;
      if (place.status === 'closed' || place.status === 'temporarily-closed') continue;

      const defaultRoute = findRoute(graph, referencePlace, place, { profile: 'default' });
      if (defaultRoute.ok) {
        const stepFreeRoute = findRoute(graph, referencePlace, place, { profile: 'stepFree' });
        if (!stepFreeRoute.ok) {
          stairsOnlyPlaces.push({
            place,
            reason: stepFreeRoute.reason || 'Missing step-free (lift/ramp) route',
          });
        }
      }
    }
  }

  const reachabilityPercentage = totalPairs > 0
    ? Math.round((reachablePairsCount / totalPairs) * 1000) / 10
    : 100;

  // Sort detour outliers by highest detour ratio first
  detourOutliers.sort((a, b) => b.ratio - a.ratio);

  return {
    totalPlaces,
    totalPairs,
    reachablePairsCount,
    reachabilityPercentage,
    detourOutliers,
    stairsOnlyPlaces,
    unreachablePairs,
    summaryText: `${reachabilityPercentage}% of place pairs are reachable (${reachablePairsCount}/${totalPairs}). ${detourOutliers.length} detour outliers, ${stairsOnlyPlaces.length} stairs-only places.`,
  };
}

