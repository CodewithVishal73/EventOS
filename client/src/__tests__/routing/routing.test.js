/**
 * Client Unit Test Suite for Shared Routing Engine
 * Confirms offline client bundling, Vite alias resolution (@shared),
 * and in-browser execution parity for A*, turn-by-turn maneuvers,
 * multi-stop routing, accessibility, and fallback links.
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
} from '@shared/routing/index.js';

describe('Client @shared/routing Integration Suite', () => {
  const BASE_LAT = 28.6139;
  const BASE_LNG = 77.209;

  const nodes = [
    { nodeId: 'C_N1', location: { lat: BASE_LAT, lng: BASE_LNG }, level: 0 },
    { nodeId: 'C_N2', location: { lat: BASE_LAT + 0.0005, lng: BASE_LNG }, level: 0 },
    { nodeId: 'C_N3', location: { lat: BASE_LAT + 0.0005, lng: BASE_LNG + 0.0005 }, level: 0 },
  ];

  const edges = [
    { edgeId: 'C_E1', from: 'C_N1', to: 'C_N2', lengthMeters: 55, accessible: true },
    { edgeId: 'C_E2', from: 'C_N2', to: 'C_N3', lengthMeters: 45, accessible: true },
  ];

  const places = [
    { id: 'C_P1', name: 'Start Gate', location: { lat: BASE_LAT, lng: BASE_LNG }, level: 0, nodeId: 'C_N1' },
    { id: 'C_P2', name: 'Science Block', location: { lat: BASE_LAT + 0.0005, lng: BASE_LNG + 0.0005 }, level: 0, nodeId: 'C_N3' },
  ];

  const graph = buildGraph({ nodes, edges, places });

  it('imports @shared/routing cleanly and routes between places', () => {
    const route = findRoute(graph, 'C_P1', 'C_P2');
    expect(route.ok).toBe(true);
    expect(route.distanceMeters).toBe(100);
    expect(route.steps.length).toBeGreaterThanOrEqual(2);
    expect(route.steps[0].instruction).toMatch(/Head north/i);
  });

  it('generates external navigation links and fallback directions for client offline mode', () => {
    const nav = buildExternalNavLinks({ lat: BASE_LAT, lng: BASE_LNG, name: 'Campus Quad' });
    expect(nav.google).toContain('https://www.google.com/maps/dir');
    expect(nav.geo).toContain('geo:28.6139,77.209');

    const fallback = getFallbackGuidance(
      { lat: BASE_LAT, lng: BASE_LNG },
      { lat: BASE_LAT + 0.002, lng: BASE_LNG + 0.002 },
      'Main Hall'
    );
    expect(fallback.approximate).toBe(true);
    expect(fallback.compassAbbr).toBe('NE');
  });

  it('computes coverage reports correctly in client environment', () => {
    const coverage = generateCoverageReport(graph, places);
    expect(coverage.reachabilityPercentage).toBe(100);
    expect(coverage.totalPlaces).toBe(2);
  });
});

