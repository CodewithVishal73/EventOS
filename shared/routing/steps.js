/**
 * Human Step-by-Step Navigation & Maneuver Generation
 * Merges collinear segments, computes accurate turn directions in all quadrants,
 * generates level transitions, landmark references, and destination arrival sides.
 */

import {
  initialBearing,
  bearingDifference,
  haversineDistance,
  destinationArrivalSide,
} from './geometry.js';
import {
  STRAIGHT_ANGLE_THRESHOLD_DEG,
  SLIGHT_TURN_THRESHOLD_DEG,
  SHARP_TURN_THRESHOLD_DEG,
  U_TURN_THRESHOLD_DEG,
} from './constants.js';

/**
 * Returns a human compass direction for a bearing.
 * @param {number} bearing
 * @returns {string} E.g. 'north', 'north-east', 'east', etc.
 */
export function getCompassWord(bearing) {
  const normalized = (bearing + 360) % 360;
  if (normalized >= 337.5 || normalized < 22.5) return 'north';
  if (normalized >= 22.5 && normalized < 67.5) return 'north-east';
  if (normalized >= 67.5 && normalized < 112.5) return 'east';
  if (normalized >= 112.5 && normalized < 157.5) return 'south-east';
  if (normalized >= 157.5 && normalized < 202.5) return 'south';
  if (normalized >= 202.5 && normalized < 247.5) return 'south-west';
  if (normalized >= 247.5 && normalized < 292.5) return 'west';
  return 'north-west';
}

/**
 * Maps an angular bearing difference in [-180, 180] to a maneuver type.
 * @param {number} angleDiff
 * @returns {{ maneuver: string, actionText: string }}
 */
export function getManeuverFromAngle(angleDiff) {
  const absAngle = Math.abs(angleDiff);

  if (absAngle <= STRAIGHT_ANGLE_THRESHOLD_DEG) {
    return { maneuver: 'straight', actionText: 'Continue straight' };
  }

  if (absAngle >= U_TURN_THRESHOLD_DEG) {
    return { maneuver: 'u-turn', actionText: 'Make a U-turn' };
  }

  if (angleDiff > 0) {
    // Clockwise / Right Turns
    if (absAngle <= SLIGHT_TURN_THRESHOLD_DEG) {
      return { maneuver: 'slight-right', actionText: 'Turn slight right' };
    }
    if (absAngle <= SHARP_TURN_THRESHOLD_DEG) {
      return { maneuver: 'right', actionText: 'Turn right' };
    }
    return { maneuver: 'sharp-right', actionText: 'Turn sharp right' };
  } else {
    // Counter-Clockwise / Left Turns
    if (absAngle <= SLIGHT_TURN_THRESHOLD_DEG) {
      return { maneuver: 'slight-left', actionText: 'Turn slight left' };
    }
    if (absAngle <= SHARP_TURN_THRESHOLD_DEG) {
      return { maneuver: 'left', actionText: 'Turn left' };
    }
    return { maneuver: 'sharp-left', actionText: 'Turn sharp left' };
  }
}

/**
 * Generates turn-by-turn navigation steps for a given route.
 *
 * @param {{ path: Array<{ lat: number, lng: number, level: any, nodeId?: string }>, edges: Array }} route
 * @param {{ graph?: any, destinationPlace?: any }} [context]
 * @returns {Array<RouteStep>}
 */
export function generateSteps(route, context = {}) {
  const { path = [], edges = [] } = route;
  if (!path || path.length < 2) {
    return [];
  }

  const graph = context.graph;
  const destPlace = context.destinationPlace;
  const steps = [];

  // 1. Initial departure step
  const startBearing = initialBearing(path[0], path[1]);
  const startCompass = getCompassWord(startBearing);
  const firstEdge = edges[0];
  const firstEdgeDist = firstEdge ? firstEdge.lengthMeters : haversineDistance(path[0], path[1]);

  // First raw segments list to condense
  const rawSegments = [];

  for (let i = 0; i < path.length - 1; i++) {
    const fromPt = path[i];
    const toPt = path[i + 1];
    const edge = edges[i];
    const dist = edge ? edge.lengthMeters : haversineDistance(fromPt, toPt);
    const bearing = initialBearing(fromPt, toPt);
    const isLevelChange = String(fromPt.level) !== String(toPt.level);

    rawSegments.push({
      fromIndex: i,
      toIndex: i + 1,
      fromPt,
      toPt,
      edge,
      distanceMeters: dist,
      bearing,
      isLevelChange,
    });
  }

  // 2. Merge collinear segments and condense instructions
  let currentGroup = {
    maneuver: 'depart',
    actionText: `Head ${startCompass}`,
    distanceMeters: rawSegments[0].distanceMeters,
    startPt: rawSegments[0].fromPt,
    endPt: rawSegments[0].toPt,
    bearing: rawSegments[0].bearing,
    level: rawSegments[0].fromPt.level,
    edgeKind: rawSegments[0].edge?.kind || 'path',
    atNodeId: rawSegments[0].fromPt.nodeId,
  };

  for (let s = 1; s < rawSegments.length; s++) {
    const seg = rawSegments[s];
    const prevSeg = rawSegments[s - 1];

    // Check if this segment represents a level change
    if (seg.isLevelChange) {
      // Finalize current straight/walking group before transition
      if (currentGroup.distanceMeters > 0) {
        steps.push(formatStep(currentGroup, graph));
      }

      // Add Level Transition Step
      const fromLevelLabel = getLevelLabel(seg.fromPt.level, graph);
      const toLevelLabel = getLevelLabel(seg.toPt.level, graph);
      const isUp = Number(seg.toPt.level) > Number(seg.fromPt.level);
      const edgeKind = seg.edge?.kind || 'stairs';

      let transitionText = '';
      if (edgeKind === 'lift') {
        transitionText = `Take the lift to ${toLevelLabel}`;
      } else if (edgeKind === 'stairs') {
        transitionText = `Take the stairs ${isUp ? 'up' : 'down'} to ${toLevelLabel}`;
      } else if (edgeKind === 'ramp') {
        transitionText = `Take the ramp ${isUp ? 'up' : 'down'} to ${toLevelLabel}`;
      } else {
        transitionText = `Change level to ${toLevelLabel}`;
      }

      steps.push({
        maneuver: edgeKind,
        instruction: transitionText,
        distanceMeters: Math.round(seg.distanceMeters * 10) / 10,
        level: seg.toPt.level,
        fromLevel: seg.fromPt.level,
        toLevel: seg.toPt.level,
        coordinates: { lat: seg.toPt.lat, lng: seg.toPt.lng },
      });

      // Reset group after level change
      if (s + 1 < rawSegments.length) {
        const nextSeg = rawSegments[s + 1];
        const nextCompass = getCompassWord(nextSeg.bearing);
        currentGroup = {
          maneuver: 'straight',
          actionText: `Continue ${nextCompass}`,
          distanceMeters: 0,
          startPt: seg.toPt,
          endPt: seg.toPt,
          bearing: nextSeg.bearing,
          level: seg.toPt.level,
          edgeKind: nextSeg.edge?.kind || 'path',
          atNodeId: seg.toPt.nodeId,
        };
      } else {
        currentGroup = null;
      }
      continue;
    }

    // Check angular difference with previous segment
    const angleDiff = bearingDifference(prevSeg.bearing, seg.bearing);
    const isCollinear = Math.abs(angleDiff) <= STRAIGHT_ANGLE_THRESHOLD_DEG;

    if (isCollinear && currentGroup) {
      // Continue along same straight direction
      currentGroup.distanceMeters += seg.distanceMeters;
      currentGroup.endPt = seg.toPt;
    } else {
      // Flush previous step
      if (currentGroup) {
        steps.push(formatStep(currentGroup, graph));
      }

      // Start new maneuver step
      const { maneuver, actionText } = getManeuverFromAngle(angleDiff);
      const junctionNode = graph?.nodeMap?.get(seg.fromPt.nodeId);
      const junctionName = junctionNode?.name;

      currentGroup = {
        maneuver,
        actionText: junctionName ? `${actionText} at ${junctionName}` : actionText,
        distanceMeters: seg.distanceMeters,
        startPt: seg.fromPt,
        endPt: seg.toPt,
        bearing: seg.bearing,
        level: seg.fromPt.level,
        edgeKind: seg.edge?.kind || 'path',
        atNodeId: seg.fromPt.nodeId,
      };
    }
  }

  // Push final remaining walking group
  if (currentGroup && currentGroup.distanceMeters > 0) {
    steps.push(formatStep(currentGroup, graph));
  }

  // 3. Final Arrival Step
  const lastIndex = path.length - 1;
  const penultimate = path[Math.max(0, lastIndex - 1)];
  const lastPt = path[lastIndex];

  let arrivalSide = 'ahead';
  if (destPlace?.location) {
    arrivalSide = destinationArrivalSide(penultimate, lastPt, destPlace.location);
  }

  const destName = destPlace?.name || 'your destination';
  let arrivalText = `Arrive at ${destName}`;
  if (arrivalSide === 'left') {
    arrivalText += '. Destination is on your left.';
  } else if (arrivalSide === 'right') {
    arrivalText += '. Destination is on your right.';
  } else {
    arrivalText += '. Destination is straight ahead.';
  }

  steps.push({
    maneuver: 'arrive',
    instruction: arrivalText,
    distanceMeters: 0,
    level: lastPt.level,
    side: arrivalSide,
    coordinates: { lat: lastPt.lat, lng: lastPt.lng },
  });

  return steps;
}

/**
 * Formats a navigation step with human text and meters.
 */
function formatStep(group, graph) {
  const roundedDist = Math.round(group.distanceMeters);
  const distText = roundedDist > 0 ? ` for ${roundedDist} m` : '';
  const instruction = `${group.actionText}${distText}.`;

  return {
    maneuver: group.maneuver,
    instruction,
    distanceMeters: roundedDist,
    level: group.level,
    coordinates: { lat: group.startPt.lat, lng: group.startPt.lng },
  };
}

function getLevelLabel(levelKey, graph) {
  if (graph?.levelMap?.has(String(levelKey))) {
    return graph.levelMap.get(String(levelKey)).label;
  }
  return `Level ${levelKey}`;
}

