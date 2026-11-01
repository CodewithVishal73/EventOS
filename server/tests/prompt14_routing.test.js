/**
 * Prompt 14: Comprehensive Routing Engine Test Suite
 * Tests all pure routing algorithms, heuristics, multi-floor transitions,
 * turn angles across all quadrants, off-route hysteresis, coverage audits,
 * and high-scale 5,000-node performance benchmarks.
 */

import { describe, it, expect } from 'vitest';
import {
  buildGraph,
  snapToGraph,
  findRoute,
  generateSteps,
  routeMultiStop,
  nearestPlaces,
  isOffRoute,
  progressAlong,
  getFallbackGuidance,
  buildExternalNavLinks,
  generateCoverageReport,
  bearingDifference,
  getManeuverFromAngle,
  haversineDistance,
  initialBearing,
} from '../../shared/routing/index.js';

describe('Prompt 14: Routing Engine Core Suite', () => {
  // Base campus coordinates: 28.6139° N, 77.2090° E
  const BASE_LAT = 28.6139;
  const BASE_LNG = 77.209;

  // Offset helper for ~111m per 0.001 deg lat, ~97m per 0.001 deg lng
  const coord = (dLatKm = 0, dLngKm = 0) => ({
    lat: BASE_LAT + dLatKm / 111.0,
    lng: BASE_LNG + dLngKm / (111.0 * Math.cos((BASE_LAT * Math.PI) / 180)),
  });

  // -------------------------------------------------------------
  // 1. SIMPLE GRID & BASIC A* ROUTING
  // -------------------------------------------------------------
  describe('1. Simple Grid & Basic Pathfinding', () => {
    // 3x3 Grid of nodes:
    // N00 -- N01 -- N02
    //  |      |      |
    // N10 -- N11 -- N12
    //  |      |      |
    // N20 -- N21 -- N22
    const nodes = [];
    const edges = [];

    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const id = `N_${r}_${c}`;
        nodes.push({
          nodeId: id,
          location: coord(r * 0.05, c * 0.05), // ~50m apart
          level: 0,
          kind: 'junction',
        });

        // Horizontal edge
        if (c > 0) {
          edges.push({
            edgeId: `H_${r}_${c - 1}_${c}`,
            from: `N_${r}_${c - 1}`,
            to: id,
            kind: 'path',
            accessible: true,
          });
        }
        // Vertical edge
        if (r > 0) {
          edges.push({
            edgeId: `V_${r - 1}_${r}_${c}`,
            from: `N_${r - 1}_${c}`,
            to: id,
            kind: 'path',
            accessible: true,
          });
        }
      }
    }

    const places = [
      { id: 'P_Start', name: 'West Gate', location: coord(0, 0), level: 0, nodeId: 'N_0_0' },
      { id: 'P_Dest', name: 'East Quad', location: coord(0.1, 0.1), level: 0, nodeId: 'N_2_2' },
    ];

    const graph = buildGraph({ nodes, edges, places });

    it('finds optimal route on 3x3 grid with correct distance and duration', () => {
      const result = findRoute(graph, 'P_Start', 'P_Dest');
      expect(result.ok).toBe(true);
      expect(result.path.length).toBe(5); // 4 hops: (0,0)->(0,1)->(0,2)->(1,2)->(2,2) or similar Manhattan path
      expect(result.distanceMeters).toBeGreaterThan(180);
      expect(result.distanceMeters).toBeLessThan(220); // ~200m
      expect(result.durationSeconds).toBeGreaterThan(140);
      expect(result.steps.length).toBeGreaterThanOrEqual(2);
    });
  });

  // -------------------------------------------------------------
  // 2. TWO LEVELS WITH STAIRS AND A LIFT (ACCESSIBILITY PROFILES)
  // -------------------------------------------------------------
  describe('2. Multi-Level Routing & Accessibility Profiles', () => {
    // Level 0: Ground Floor
    // Node L0_Entrance -> L0_Hub -> L0_Stairs -> (Stairs) -> L1_Stairs -> L1_Auditorium
    //                        |-> L0_Lift   -> (Lift)   -> L1_Lift   -> L1_Auditorium
    const nodes = [
      { nodeId: 'L0_Ent', location: coord(0, 0), level: 0, name: 'Ground Entrance' },
      { nodeId: 'L0_Hub', location: coord(0, 0.02), level: 0, name: 'Ground Foyer' },
      { nodeId: 'L0_Stairs', location: coord(0.02, 0.02), level: 0, name: 'Ground Stairs' },
      { nodeId: 'L0_Lift', location: coord(-0.02, 0.02), level: 0, name: 'Ground Elevator' },

      { nodeId: 'L1_Stairs', location: coord(0.02, 0.02), level: 1, name: 'First Floor Stairs' },
      { nodeId: 'L1_Lift', location: coord(-0.02, 0.02), level: 1, name: 'First Floor Elevator' },
      { nodeId: 'L1_Aud', location: coord(0, 0.04), level: 1, name: 'Main Auditorium' },
    ];

    const edges = [
      // Level 0 paths
      { edgeId: 'E_Ent_Hub', from: 'L0_Ent', to: 'L0_Hub', kind: 'path', lengthMeters: 20 },
      { edgeId: 'E_Hub_Stairs', from: 'L0_Hub', to: 'L0_Stairs', kind: 'path', lengthMeters: 20 },
      { edgeId: 'E_Hub_Lift', from: 'L0_Hub', to: 'L0_Lift', kind: 'path', lengthMeters: 20 },

      // Connectors between Level 0 and Level 1
      {
        edgeId: 'E_Stairs',
        from: 'L0_Stairs',
        to: 'L1_Stairs',
        kind: 'stairs',
        accessible: false,
        lengthMeters: 5,
      },
      {
        edgeId: 'E_Lift',
        from: 'L0_Lift',
        to: 'L1_Lift',
        kind: 'lift',
        accessible: true,
        lengthMeters: 5,
      },

      // Level 1 paths
      { edgeId: 'E_L1_Stairs_Aud', from: 'L1_Stairs', to: 'L1_Aud', kind: 'path', lengthMeters: 20 },
      { edgeId: 'E_L1_Lift_Aud', from: 'L1_Lift', to: 'L1_Aud', kind: 'path', lengthMeters: 20 },
    ];

    const places = [
      { id: 'Place_Entrance', name: 'Campus Entrance', location: coord(0, 0), level: 0, nodeId: 'L0_Ent' },
      { id: 'Place_Auditorium', name: 'Grand Auditorium', location: coord(0, 0.04), level: 1, nodeId: 'L1_Aud' },
    ];

    const levels = [
      { key: 0, label: 'Ground Floor (Level 0)', order: 0 },
      { key: 1, label: 'First Floor (Level 1)', order: 1 },
    ];

    const graph = buildGraph({ nodes, edges, places, levels });

    it('default profile prefers stairs when time cost is lower', () => {
      const defaultRoute = findRoute(graph, 'Place_Entrance', 'Place_Auditorium', { profile: 'default' });
      expect(defaultRoute.ok).toBe(true);
      const usedStairs = defaultRoute.path.some((p) => p.nodeId === 'L0_Stairs' || p.nodeId === 'L1_Stairs');
      expect(usedStairs).toBe(true);
      expect(defaultRoute.warnings).toContain('Route includes stairs.');
    });

    it('stepFree profile strictly takes the lift and differs from default', () => {
      const stepFreeRoute = findRoute(graph, 'Place_Entrance', 'Place_Auditorium', { profile: 'stepFree' });
      expect(stepFreeRoute.ok).toBe(true);

      // Must NOT use stairs
      const usedStairs = stepFreeRoute.path.some((p) => p.nodeId === 'L0_Stairs' || p.nodeId === 'L1_Stairs');
      expect(usedStairs).toBe(false);

      // Must use lift
      const usedLift = stepFreeRoute.path.some((p) => p.nodeId === 'L0_Lift' || p.nodeId === 'L1_Lift');
      expect(usedLift).toBe(true);

      // Lift instruction in steps
      const liftStep = stepFreeRoute.steps.find((s) => s.maneuver === 'lift');
      expect(liftStep).toBeDefined();
      expect(liftStep.instruction).toContain('Take the lift to First Floor (Level 1)');
    });
  });

  // -------------------------------------------------------------
  // 3. CLOSED EDGES & DETOURS
  // -------------------------------------------------------------
  describe('3. Closures, Detours & Blockages', () => {
    // Path A -> B -> C is short (40m)
    // Detour A -> D -> C is longer (100m)
    const nodes = [
      { nodeId: 'Node_A', location: coord(0, 0), level: 0 },
      { nodeId: 'Node_B', location: coord(0, 0.02), level: 0 },
      { nodeId: 'Node_C', location: coord(0, 0.04), level: 0 },
      { nodeId: 'Node_D', location: coord(0.04, 0.02), level: 0 },
    ];

    const edges = [
      { edgeId: 'Edge_A_B', from: 'Node_A', to: 'Node_B', lengthMeters: 20 },
      { edgeId: 'Edge_B_C', from: 'Node_B', to: 'Node_C', lengthMeters: 20 },
      { edgeId: 'Edge_A_D', from: 'Node_A', to: 'Node_D', lengthMeters: 50 },
      { edgeId: 'Edge_D_C', from: 'Node_D', to: 'Node_C', lengthMeters: 50 },
    ];

    it('routes via direct edge when open', () => {
      const graph = buildGraph({ nodes, edges });
      const route = findRoute(graph, 'Node_A', 'Node_C');
      expect(route.ok).toBe(true);
      expect(route.distanceMeters).toBe(40);
      expect(route.path.map((p) => p.nodeId)).toEqual(['Node_A', 'Node_B', 'Node_C']);
    });

    it('closed edge forces a detour around closure', () => {
      const closedEdges = edges.map((e) =>
        e.edgeId === 'Edge_A_B'
          ? { ...e, closed: { isClosed: true, reason: 'Pavement tiling repair' } }
          : e
      );

      const graph = buildGraph({ nodes, edges: closedEdges });
      const route = findRoute(graph, 'Node_A', 'Node_C');
      expect(route.ok).toBe(true);
      expect(route.distanceMeters).toBe(100);
      expect(route.path.map((p) => p.nodeId)).toEqual(['Node_A', 'Node_D', 'Node_C']);
    });

    it('reports blocked-by-closure when closed edges block the only path', () => {
      // Remove detour edges, only A -> B -> C exists and A_B is closed
      const onlyDirectEdges = [
        {
          edgeId: 'Edge_A_B',
          from: 'Node_A',
          to: 'Node_B',
          lengthMeters: 20,
          closed: { isClosed: true, reason: 'Construction zone' },
        },
        { edgeId: 'Edge_B_C', from: 'Node_B', to: 'Node_C', lengthMeters: 20 },
      ];

      const graph = buildGraph({ nodes, edges: onlyDirectEdges });
      const route = findRoute(graph, 'Node_A', 'Node_C');

      expect(route.ok).toBe(false);
      expect(route.reason).toBe('blocked-by-closure');
      expect(route.closedEdges).toContain('Edge_A_B');
      expect(route.closureReasons).toContain('Construction zone');
    });
  });

  // -------------------------------------------------------------
  // 4. CLOSED DESTINATIONS & DISCONNECTED COMPONENTS
  // -------------------------------------------------------------
  describe('4. Destination Status & Disconnected Graph', () => {
    const nodes = [
      { nodeId: 'Main_1', location: coord(0, 0), level: 0 },
      { nodeId: 'Main_2', location: coord(0, 0.05), level: 0 },
      { nodeId: 'Island_1', location: coord(0.5, 0.5), level: 0 }, // Disconnected island
    ];

    const edges = [
      { edgeId: 'Main_Edge', from: 'Main_1', to: 'Main_2', lengthMeters: 50 },
    ];

    const places = [
      {
        id: 'Place_Open',
        name: 'Main Quad',
        location: coord(0, 0),
        level: 0,
        nodeId: 'Main_1',
        status: 'open',
      },
      {
        id: 'Place_Closed',
        name: 'VIP Lounge',
        location: coord(0, 0.05),
        level: 0,
        nodeId: 'Main_2',
        status: 'temporarily-closed',
        statusReason: 'Private symposium in session',
      },
      {
        id: 'Place_Island',
        name: 'Remote Sports Field',
        location: coord(0.5, 0.5),
        level: 0,
        nodeId: 'Island_1',
        status: 'open',
      },
    ];

    const graph = buildGraph({ nodes, edges, places });

    it('rejects routing to a closed destination with exact reason', () => {
      const route = findRoute(graph, 'Place_Open', 'Place_Closed');
      expect(route.ok).toBe(false);
      expect(route.reason).toBe('destination-closed');
      expect(route.statusReason).toBe('Private symposium in session');
      expect(route.message).toContain('temporarily-closed');
    });

    it('reports no-path between disconnected graph components', () => {
      const route = findRoute(graph, 'Place_Open', 'Place_Island');
      expect(route.ok).toBe(false);
      expect(route.reason).toBe('no-path');
    });
  });

  // -------------------------------------------------------------
  // 5. SNAPPING ACCURACY & THRESHOLDS
  // -------------------------------------------------------------
  describe('5. Graph Snapping Thresholds & Projections', () => {
    const nodes = [
      { nodeId: 'Snap_A', location: { lat: 28.6139, lng: 77.209 }, level: 0 },
      { nodeId: 'Snap_B', location: { lat: 28.6149, lng: 77.209 }, level: 0 }, // ~111m North
    ];
    const edges = [
      { edgeId: 'Snap_Edge', from: 'Snap_A', to: 'Snap_B', lengthMeters: 111 },
    ];
    const graph = buildGraph({ nodes, edges });

    it('snaps node within maxMeters', () => {
      // 10m away from Snap_A
      const ptNear = { lat: 28.61399, lng: 77.209 };
      const snap = snapToGraph(ptNear, graph, { maxMeters: 50 });
      expect(snap).not.toBeNull();
      expect(snap.distanceMeters).toBeLessThan(15);
    });

    it('returns null when beyond maxMeters', () => {
      // 200m away
      const ptFar = { lat: 28.62, lng: 77.209 };
      const snap = snapToGraph(ptFar, graph, { maxMeters: 50 });
      expect(snap).toBeNull();
    });

    it('snaps along edge projection', () => {
      // Midpoint between Snap_A and Snap_B, offset 5m East
      const ptMidOffset = { lat: 28.6144, lng: 77.20905 };
      const snap = snapToGraph(ptMidOffset, graph, { maxMeters: 50 });
      expect(snap).not.toBeNull();
      expect(snap.snappedTo).toBe('edge');
      expect(snap.edgeId).toBe('Snap_Edge');
      expect(snap.distanceMeters).toBeLessThan(10);
    });
  });

  // -------------------------------------------------------------
  // 6. TURN TEXT IN ALL 4 QUADRANTS
  // -------------------------------------------------------------
  describe('6. Turn Directions & Orientation Signs in All Quadrants', () => {
    it('accurately verifies clockwise right turns across all quadrants', () => {
      // Traveling North (0°), turn East (90°)
      const nToE = bearingDifference(0, 90);
      expect(nToE).toBe(90);
      expect(getManeuverFromAngle(nToE).maneuver).toBe('right');

      // Traveling East (90°), turn South (180°)
      const eToS = bearingDifference(90, 180);
      expect(eToS).toBe(90);
      expect(getManeuverFromAngle(eToS).maneuver).toBe('right');

      // Traveling South (180°), turn West (270°)
      const sToW = bearingDifference(180, 270);
      expect(sToW).toBe(90);
      expect(getManeuverFromAngle(sToW).maneuver).toBe('right');

      // Traveling West (270°), turn North (0°)
      const wToN = bearingDifference(270, 0);
      expect(wToN).toBe(90);
      expect(getManeuverFromAngle(wToN).maneuver).toBe('right');
    });

    it('accurately verifies counter-clockwise left turns across all quadrants', () => {
      // Traveling North (0°), turn West (270°)
      const nToW = bearingDifference(0, 270);
      expect(nToW).toBe(-90);
      expect(getManeuverFromAngle(nToW).maneuver).toBe('left');

      // Traveling West (270°), turn South (180°)
      const wToS = bearingDifference(270, 180);
      expect(wToS).toBe(-90);
      expect(getManeuverFromAngle(wToS).maneuver).toBe('left');

      // Traveling South (180°), turn East (90°)
      const sToE = bearingDifference(180, 90);
      expect(sToE).toBe(-90);
      expect(getManeuverFromAngle(sToE).maneuver).toBe('left');

      // Traveling East (90°), turn North (0°)
      const eToN = bearingDifference(90, 0);
      expect(eToN).toBe(-90);
      expect(getManeuverFromAngle(eToN).maneuver).toBe('left');
    });

    it('handles slight turns, sharp turns, u-turns, and straight segments', () => {
      expect(getManeuverFromAngle(15).maneuver).toBe('straight');
      expect(getManeuverFromAngle(-15).maneuver).toBe('straight');
      expect(getManeuverFromAngle(35).maneuver).toBe('slight-right');
      expect(getManeuverFromAngle(-35).maneuver).toBe('slight-left');
      expect(getManeuverFromAngle(150).maneuver).toBe('sharp-right');
      expect(getManeuverFromAngle(-150).maneuver).toBe('sharp-left');
      expect(getManeuverFromAngle(175).maneuver).toBe('u-turn');
      expect(getManeuverFromAngle(-178).maneuver).toBe('u-turn');
    });
  });

  // -------------------------------------------------------------
  // 7. MULTI-STOP ROUTING
  // -------------------------------------------------------------
  describe('7. Multi-Stop Route Execution', () => {
    const nodes = [
      { nodeId: 'Stop_1', location: coord(0, 0), level: 0 },
      { nodeId: 'Stop_2', location: coord(0, 0.05), level: 0 },
      { nodeId: 'Stop_3', location: coord(0.05, 0.05), level: 0 },
      { nodeId: 'Stop_4', location: coord(0.05, 0), level: 0 },
    ];
    const edges = [
      { edgeId: 'E_1_2', from: 'Stop_1', to: 'Stop_2', lengthMeters: 50 },
      { edgeId: 'E_2_3', from: 'Stop_2', to: 'Stop_3', lengthMeters: 50 },
      { edgeId: 'E_3_4', from: 'Stop_3', to: 'Stop_4', lengthMeters: 50 },
    ];
    const graph = buildGraph({ nodes, edges });

    it('preserves order and calculates per-leg and total statistics', () => {
      const multi = routeMultiStop(graph, ['Stop_1', 'Stop_2', 'Stop_3', 'Stop_4']);
      expect(multi.ok).toBe(true);
      expect(multi.legs.length).toBe(3);
      expect(multi.totalDistanceMeters).toBe(150);
      expect(multi.combinedPath.length).toBe(4);
      expect(multi.legs[0].distanceMeters).toBe(50);
      expect(multi.legs[1].distanceMeters).toBe(50);
      expect(multi.legs[2].distanceMeters).toBe(50);
    });
  });

  // -------------------------------------------------------------
  // 8. NEAREST PLACES BY GRAPH DISTANCE
  // -------------------------------------------------------------
  describe('8. Nearest Places Ranking by Walking Distance (Not Straight-Line)', () => {
    // Origin at Center (0, 0)
    // Washroom A: straight line 40m, but walkway requires 250m detour around building
    // Washroom B: straight line 70m, direct walkway 75m
    // Washroom C: straight line 20m, but status is 'closed'
    const nodes = [
      { nodeId: 'Origin_Node', location: coord(0, 0), level: 0 },
      { nodeId: 'Node_Direct', location: coord(0, 0.07), level: 0 },
      { nodeId: 'Node_Detour_1', location: coord(0.2, 0), level: 0 },
      { nodeId: 'Node_Detour_2', location: coord(0.2, 0.04), level: 0 },
      { nodeId: 'Node_Detour_End', location: coord(0, 0.04), level: 0 },
    ];

    const edges = [
      // Direct path to Washroom B
      { edgeId: 'E_Direct', from: 'Origin_Node', to: 'Node_Direct', lengthMeters: 75 },
      // Detour path to Washroom A
      { edgeId: 'E_Detour_1', from: 'Origin_Node', to: 'Node_Detour_1', lengthMeters: 100 },
      { edgeId: 'E_Detour_2', from: 'Node_Detour_1', to: 'Node_Detour_2', lengthMeters: 50 },
      { edgeId: 'E_Detour_3', from: 'Node_Detour_2', to: 'Node_Detour_End', lengthMeters: 100 },
    ];

    const places = [
      {
        id: 'Washroom_A',
        name: 'Courtyard Washroom',
        category: 'washroom',
        location: coord(0, 0.04),
        level: 0,
        nodeId: 'Node_Detour_End',
        status: 'open',
      },
      {
        id: 'Washroom_B',
        name: 'Science Wing Washroom',
        category: 'washroom',
        location: coord(0, 0.07),
        level: 0,
        nodeId: 'Node_Direct',
        status: 'open',
      },
      {
        id: 'Washroom_C',
        name: 'Foyer Washroom (Closed)',
        category: 'washroom',
        location: coord(0, 0.02),
        level: 0,
        nodeId: 'Origin_Node',
        status: 'closed',
      },
    ];

    const graph = buildGraph({ nodes, edges, places });

    it('ranks Washroom B first based on true walking distance and skips closed Washroom C', () => {
      const nearest = nearestPlaces(graph, 'Origin_Node', 'washroom', 5);
      expect(nearest.length).toBe(2);

      // First result must be Washroom B (75m), NOT Washroom A (250m)
      expect(nearest[0].place.id).toBe('Washroom_B');
      expect(nearest[0].distanceMeters).toBe(75);

      // Second result must be Washroom A (250m)
      expect(nearest[1].place.id).toBe('Washroom_A');
      expect(nearest[1].distanceMeters).toBe(250);

      // Closed Washroom C must NOT appear
      const foundClosed = nearest.some((r) => r.place.id === 'Washroom_C');
      expect(foundClosed).toBe(false);
    });
  });

  // -------------------------------------------------------------
  // 9. OFF-ROUTE DETECTION & PROGRESS
  // -------------------------------------------------------------
  describe('9. Off-Route Detection with Hysteresis & Route Progress', () => {
    const route = {
      path: [
        { lat: 28.6139, lng: 77.209, level: 0 },
        { lat: 28.6149, lng: 77.209, level: 0 }, // ~111m North
      ],
      distanceMeters: 111,
    };

    it('requires consecutive off-route readings before triggering off-route alert', () => {
      const state = { consecutiveOffCount: 0 };
      const threshold = 20;
      const hysteresis = 3;

      // Reading 1: 5m away (on route)
      const r1 = isOffRoute({ lat: 28.6142, lng: 77.20904 }, route, threshold, hysteresis, state);
      expect(r1.isOffRoute).toBe(false);
      expect(r1.consecutiveOffCount).toBe(0);

      // Reading 2: 40m away (diverged, count 1)
      const r2 = isOffRoute({ lat: 28.6142, lng: 77.2094 }, route, threshold, hysteresis, state);
      expect(r2.isOffRoute).toBe(false);
      expect(r2.consecutiveOffCount).toBe(1);

      // Reading 3: 40m away (diverged, count 2)
      const r3 = isOffRoute({ lat: 28.6143, lng: 77.2094 }, route, threshold, hysteresis, state);
      expect(r3.isOffRoute).toBe(false);
      expect(r3.consecutiveOffCount).toBe(2);

      // Reading 4: 40m away (diverged, count 3 >= hysteresis) -> TRIGGER!
      const r4 = isOffRoute({ lat: 28.6144, lng: 77.2094 }, route, threshold, hysteresis, state);
      expect(r4.isOffRoute).toBe(true);
      expect(r4.consecutiveOffCount).toBe(3);

      // Reading 5: back on route (count resets to 0)
      const r5 = isOffRoute({ lat: 28.6145, lng: 77.20901 }, route, threshold, hysteresis, state);
      expect(r5.isOffRoute).toBe(false);
      expect(r5.consecutiveOffCount).toBe(0);
    });

    it('tracks progress along polyline accurately', () => {
      // User is at 50% along the path
      const userPos = { lat: 28.6144, lng: 77.209 };
      const prog = progressAlong(userPos, route);
      expect(prog.fractionComplete).toBeGreaterThan(0.45);
      expect(prog.fractionComplete).toBeLessThan(0.55);
      expect(prog.distanceTraveledMeters).toBeGreaterThan(50);
      expect(prog.distanceRemainingMeters).toBeGreaterThan(50);
    });
  });

  // -------------------------------------------------------------
  // 10. FALLBACK GUIDANCE & EXTERNAL NAV LINKS
  // -------------------------------------------------------------
  describe('10. Fallbacks & External Navigation Links', () => {
    it('produces approximate bearing and distance when unrouted', () => {
      const from = { lat: 28.6139, lng: 77.209 };
      const to = { lat: 28.6159, lng: 77.211 }; // ~280m North-East
      const fallback = getFallbackGuidance(from, to, 'Sports Complex');

      expect(fallback.approximate).toBe(true);
      expect(fallback.compassAbbr).toBe('NE');
      expect(fallback.compassWord).toBe('north-east');
      expect(fallback.text).toMatch(/Head north-east, about \d+ m/);
    });

    it('builds valid external map links without API keys', () => {
      const links = buildExternalNavLinks({
        lat: 28.6139,
        lng: 77.209,
        name: 'Auditorium Gate 2',
      });

      expect(links.google).toContain('https://www.google.com/maps/dir/?api=1');
      expect(links.google).toContain('travelmode=walking');
      expect(links.google).toContain('destination=28.6139,77.209');

      expect(links.apple).toContain('https://maps.apple.com/?daddr=28.6139,77.209');
      expect(links.apple).toContain('dirflg=w');
      expect(links.apple).toContain('q=Auditorium%20Gate%202');

      expect(links.osm).toContain('https://www.openstreetmap.org/directions');
      expect(links.geo).toBe('geo:28.6139,77.209?q=Auditorium%20Gate%202');
    });
  });

  // -------------------------------------------------------------
  // 11. COVERAGE AUDIT & DETOUR OUTLIERS
  // -------------------------------------------------------------
  describe('11. Coverage Report & Detour Outliers', () => {
    // Create 3 places:
    // P1 <-> P2 has direct 20m path (straight = 20m, route = 20m)
    // P1 <-> P3 has 100m path around lake (straight = 20m, route = 100m -> ratio 5.0x > 3.0x outlier!)
    const nodes = [
      { nodeId: 'N1', location: coord(0, 0), level: 0 },
      { nodeId: 'N2', location: coord(0, 0.02), level: 0 },
      { nodeId: 'N3', location: coord(0.02, 0), level: 0 },
      { nodeId: 'N_Lake_1', location: coord(0.1, 0), level: 0 },
      { nodeId: 'N_Lake_2', location: coord(0.1, 0.02), level: 0 },
    ];
    const edges = [
      { edgeId: 'E_1_2', from: 'N1', to: 'N2', lengthMeters: 20 },
      { edgeId: 'E_1_L1', from: 'N1', to: 'N_Lake_1', lengthMeters: 50 },
      { edgeId: 'E_L1_L2', from: 'N_Lake_1', to: 'N_Lake_2', lengthMeters: 20 },
      { edgeId: 'E_L2_3', from: 'N_Lake_2', to: 'N3', lengthMeters: 50 },
    ];
    const places = [
      { id: 'Place_1', name: 'Plaza', location: coord(0, 0), level: 0, nodeId: 'N1' },
      { id: 'Place_2', name: 'Cafe', location: coord(0, 0.02), level: 0, nodeId: 'N2' },
      { id: 'Place_3', name: 'Pavilion', location: coord(0.02, 0), level: 0, nodeId: 'N3' },
    ];
    const graph = buildGraph({ nodes, edges, places });

    it('detects detour outliers exceeding 3x straight-line distance', () => {
      const report = generateCoverageReport(graph, places);
      expect(report.reachabilityPercentage).toBe(100);
      expect(report.detourOutliers.length).toBeGreaterThanOrEqual(1);

      const lakeDetour = report.detourOutliers.find(
        (o) => (o.from.id === 'Place_1' && o.to.id === 'Place_3') || (o.from.id === 'Place_3' && o.to.id === 'Place_1')
      );
      expect(lakeDetour).toBeDefined();
      expect(lakeDetour.ratio).toBeGreaterThan(3.0);
    });
  });

  // -------------------------------------------------------------
  // 12. HIGH-SCALE PERFORMANCE BENCHMARK (5,000 NODES)
  // -------------------------------------------------------------
  describe('12. High-Scale Synthetic Graph Benchmark (5,000 Nodes)', () => {
    it('routes across a 5,000-node graph in well under 200ms', () => {
      // 50 x 100 Grid = 5,000 Nodes
      const ROWS = 50;
      const COLS = 100;
      const syntheticNodes = [];
      const syntheticEdges = [];

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const id = `S_${r}_${c}`;
          syntheticNodes.push({
            nodeId: id,
            location: { lat: 28.6 + r * 0.0002, lng: 77.2 + c * 0.0002 },
            level: 0,
            kind: 'junction',
          });

          if (c > 0) {
            syntheticEdges.push({
              edgeId: `SE_H_${r}_${c}`,
              from: `S_${r}_${c - 1}`,
              to: id,
              lengthMeters: 20,
              accessible: true,
            });
          }
          if (r > 0) {
            syntheticEdges.push({
              edgeId: `SE_V_${r}_${c}`,
              from: `S_${r - 1}_${c}`,
              to: id,
              lengthMeters: 20,
              accessible: true,
            });
          }
        }
      }

      expect(syntheticNodes.length).toBe(5000);

      const graph = buildGraph({ nodes: syntheticNodes, edges: syntheticEdges });

      // Route from top-left (0,0) to bottom-right (49, 99)
      const t0 = performance.now();
      const route = findRoute(graph, 'S_0_0', 'S_49_99');
      const durationMs = performance.now() - t0;

      // Real number reporting
      console.log(`[PERFORMANCE BENCHMARK] 5,000-node graph route computed in: ${durationMs.toFixed(2)} ms`);

      expect(route.ok).toBe(true);
      expect(route.path.length).toBe(ROWS + COLS - 1); // 50 + 100 - 1 = 149 hops
      expect(durationMs).toBeLessThan(200); // Requirement: well under 200 ms
    });
  });

  // -------------------------------------------------------------
  // 13. SEEDED DEMO CAMPUS ACCEPTANCE (3 CANONICAL ROUTES)
  // -------------------------------------------------------------
  describe('13. Seeded Demo Campus Canonical Routes', () => {
    // Seeded Demo Campus Graph Configuration
    const demoNodes = [
      { nodeId: 'n-main-gate', location: { lat: 28.5435, lng: 77.1920 }, level: '0', kind: 'entrance', name: 'Main South Gate' },
      { nodeId: 'n-reg-desk', location: { lat: 28.5440, lng: 77.1920 }, level: '0', kind: 'door', name: 'Registration Desk' },
      { nodeId: 'n-auditorium', location: { lat: 28.5450, lng: 77.1915 }, level: '0', kind: 'entrance', name: 'Main Auditorium' },
      { nodeId: 'n-junc-center', location: { lat: 28.5450, lng: 77.1920 }, level: '0', kind: 'junction', name: 'Central Quad' },
      { nodeId: 'n-lift-g', location: { lat: 28.5450, lng: 77.1925 }, level: '0', kind: 'lift', name: 'Central Lift Ground' },
      { nodeId: 'n-coffee', location: { lat: 28.5452, lng: 77.1922 }, level: '0', kind: 'junction', name: 'Coffee Kiosk' },
      { nodeId: 'n-hacking-lab', location: { lat: 28.5455, lng: 77.1930 }, level: '0', kind: 'entrance', name: 'Hacking Arena' },
      { nodeId: 'n-stairs-g', location: { lat: 28.5453, lng: 77.1932 }, level: '0', kind: 'stairs', name: 'East Stairs Ground' },
      { nodeId: 'n-g-path-5', location: { lat: 28.5458, lng: 77.1926 }, level: '0', kind: 'junction', name: 'East Courtyard' },
      { nodeId: 'n-junc-north', location: { lat: 28.5462, lng: 77.1920 }, level: '0', kind: 'junction', name: 'North Corridor' },
      { nodeId: 'n-north-gate', location: { lat: 28.5468, lng: 77.1910 }, level: '0', kind: 'entrance', name: 'North Gate' },

      // Level 1 Nodes
      { nodeId: 'n-lift-l1', location: { lat: 28.5450, lng: 77.1925 }, level: '1', kind: 'lift', name: 'Central Lift L1' },
      { nodeId: 'n-stairs-l1', location: { lat: 28.5453, lng: 77.1932 }, level: '1', kind: 'stairs', name: 'East Stairs L1' },
      { nodeId: 'n-l1-corridor-2', location: { lat: 28.5450, lng: 77.1928 }, level: '1', kind: 'junction', name: 'East Corridor L1' },
      { nodeId: 'n-l1-lab', location: { lat: 28.5455, lng: 77.1930 }, level: '1', kind: 'door', name: 'Innovation Lab 101' },
    ];

    const demoEdges = [
      { edgeId: 'e_aud_center', from: 'n-auditorium', to: 'n-junc-center', lengthMeters: 48, accessible: true, kind: 'path' },
      { edgeId: 'e_center_lift_g', from: 'n-junc-center', to: 'n-lift-g', lengthMeters: 48, accessible: true, kind: 'path' },
      { edgeId: 'e_center_coffee', from: 'n-junc-center', to: 'n-coffee', lengthMeters: 30, accessible: true, kind: 'path' },
      { edgeId: 'e_coffee_hack', from: 'n-coffee', to: 'n-hacking-lab', lengthMeters: 80, accessible: true, kind: 'path' },
      { edgeId: 'e_hack_stairs_g', from: 'n-hacking-lab', to: 'n-stairs-g', lengthMeters: 25, accessible: true, kind: 'path' },

      // Closed path between Hacking Arena and East Courtyard
      {
        edgeId: 'e_hack_closed',
        from: 'n-hacking-lab',
        to: 'n-g-path-5',
        lengthMeters: 40,
        accessible: true,
        kind: 'path',
        closed: {
          isClosed: true,
          reason: 'Walkway resurfacing and high-voltage fiber optic installation',
        },
      },
      // Alternative open detour path
      { edgeId: 'e_coffee_path5', from: 'n-coffee', to: 'n-g-path-5', lengthMeters: 75, accessible: true, kind: 'path' },
      { edgeId: 'e_path5_junc_north', from: 'n-g-path-5', to: 'n-junc-north', lengthMeters: 55, accessible: true, kind: 'path' },
      { edgeId: 'e_north_gate', from: 'n-junc-north', to: 'n-north-gate', lengthMeters: 100, accessible: true, kind: 'path' },

      // Connectors
      { edgeId: 'conn_lift', from: 'n-lift-g', to: 'n-lift-l1', lengthMeters: 4.5, accessible: true, kind: 'lift' },
      { edgeId: 'conn_stairs', from: 'n-stairs-g', to: 'n-stairs-l1', lengthMeters: 8.0, accessible: false, kind: 'stairs' },

      // Level 1 Edges
      { edgeId: 'e_l1_lift_corr', from: 'n-lift-l1', to: 'n-l1-corridor-2', lengthMeters: 30, accessible: true, kind: 'path' },
      { edgeId: 'e_l1_corr_stairs', from: 'n-l1-corridor-2', to: 'n-stairs-l1', lengthMeters: 40, accessible: true, kind: 'path' },
      { edgeId: 'e_l1_corr_lab', from: 'n-l1-corridor-2', to: 'n-l1-lab', lengthMeters: 55, accessible: true, kind: 'path' },
    ];

    const demoPlaces = [
      { id: 'p_audi', name: 'Main Auditorium', location: { lat: 28.5450, lng: 77.1915 }, level: '0', nodeId: 'n-auditorium' },
      { id: 'p_hack', name: 'Hacking Arena & Work Lab', location: { lat: 28.5455, lng: 77.1930 }, level: '0', nodeId: 'n-hacking-lab' },
      { id: 'p_north', name: 'North Campus Gate', location: { lat: 28.5468, lng: 77.1910 }, level: '0', nodeId: 'n-north-gate' },
      { id: 'p_lab', name: 'Advanced Innovation Lab 101', location: { lat: 28.5455, lng: 77.1930 }, level: '1', nodeId: 'n-l1-lab' },
    ];

    const levels = [
      { key: '0', label: 'Ground Floor (Level 0)', order: 0 },
      { key: '1', label: 'First Floor (Level 1)', order: 1 },
    ];

    const demoGraph = buildGraph({ nodes: demoNodes, edges: demoEdges, places: demoPlaces, levels });

    it('1. routes default profile via East Wing Stairs shortcut', () => {
      const route = findRoute(demoGraph, 'p_hack', 'p_lab', { profile: 'default' });
      expect(route.ok).toBe(true);
      expect(route.path.some((p) => p.nodeId === 'n-stairs-g')).toBe(true);
      expect(route.path.some((p) => p.nodeId === 'n-stairs-l1')).toBe(true);
      expect(route.steps.some((s) => s.maneuver === 'stairs')).toBe(true);
      expect(route.warnings).toContain('Route includes stairs.');
    });

    it('2. routes step-free profile strictly via Central Quad Elevator', () => {
      const route = findRoute(demoGraph, 'p_audi', 'p_lab', { profile: 'stepFree' });
      expect(route.ok).toBe(true);
      // Zero stairs
      expect(route.path.some((p) => p.nodeId === 'n-stairs-g')).toBe(false);
      expect(route.path.some((p) => p.nodeId === 'n-stairs-l1')).toBe(false);
      // Used elevator
      expect(route.path.some((p) => p.nodeId === 'n-lift-g')).toBe(true);
      expect(route.path.some((p) => p.nodeId === 'n-lift-l1')).toBe(true);
      const liftStep = route.steps.find((s) => s.maneuver === 'lift');
      expect(liftStep).toBeDefined();
      expect(liftStep.instruction).toContain('Take the lift to First Floor (Level 1)');
    });

    it('3. routes around the temporarily closed path via coffee kiosk detour', () => {
      const route = findRoute(demoGraph, 'p_hack', 'p_north', { profile: 'default' });
      expect(route.ok).toBe(true);
      // Did NOT traverse the closed edge
      const closedEdgeInvolved = route.path.some((p, i) => {
        const next = route.path[i + 1];
        return (
          next &&
          ((p.nodeId === 'n-hacking-lab' && next.nodeId === 'n-g-path-5') ||
            (p.nodeId === 'n-g-path-5' && next.nodeId === 'n-hacking-lab'))
        );
      });
      expect(closedEdgeInvolved).toBe(false);

      // Traversed open detour via coffee kiosk
      expect(route.path.some((p) => p.nodeId === 'n-coffee')).toBe(true);
      expect(route.path.some((p) => p.nodeId === 'n-g-path-5')).toBe(true);
    });
  });
});
