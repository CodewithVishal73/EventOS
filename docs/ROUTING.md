# EventOS Offline Routing Engine Architecture & Specification

## 1. Overview & Architecture

The EventOS Routing Engine is a high-performance, deterministic, zero-dependency routing module built with pure ES modules (`shared/routing/`). It is designed to operate completely client-side in the browser—allowing attendees and organizers to compute turn-by-turn routes, find nearest facilities, and audit accessibility even while completely offline without internet or server connectivity.

It is also directly imported by the server for automated graph validation, QA tests, and network reachability analysis.

### Single-Source Implementation
- **Location**: `shared/routing/`
- **Client Import**: Configured in `client/vite.config.js` via `@shared/routing` alias and `server.fs.allow: ['..']`.
- **Server Import**: Direct standard ESM relative imports `../../shared/routing/index.js`.
- **Zero Dependencies**: Pure JavaScript standard libraries; uses no external geocoding, graph libraries, or network APIs.

---

## 2. Mathematical Algorithms & Implementation

### 2.1 Graph Indexing & Storage
`buildGraph(mapData, { closedOverrides })` converts raw `MapNode`, `MapEdge`, `Place`, and `Event.map.levels` into an indexed adjacency structure:
- **Node Map**: $O(1)$ node lookup by `nodeId` storing 6-decimal latitude/longitude, floor level, kind, name, and connector group.
- **Adjacency Map**: Stores outgoing and reverse edges (bidirectional by default) with computed metric lengths, accessibility attributes, indoor flags, and closure states.
- **Place Map**: Associates POIs directly to snapped graph nodes or projects coordinates onto the closest walkable edge.

### 2.2 Geodesy & Distance Calculation
- **Haversine Formula**: Calculates great-circle distance over the WGS-84 mean Earth sphere ($R = 6,371,000 \text{ m}$):
  $$a = \sin^2\left(\frac{\Delta \phi}{2}\right) + \cos(\phi_1)\cos(\phi_2)\sin^2\left(\frac{\Delta \lambda}{2}\right)$$
  $$c = 2 \cdot \text{atan2}(\sqrt{a}, \sqrt{1 - a})$$
  $$d = R \cdot c$$
- **Initial Bearing**: Determines forward azimuth $\theta \in [0, 360)^\circ$ from point $A$ to point $B$:
  $$\theta = \text{atan2}(\sin(\Delta \lambda)\cos(\phi_2), \cos(\phi_1)\sin(\phi_2) - \sin(\phi_1)\cos(\phi_2)\cos(\Delta \lambda))$$

### 2.3 Turn Maneuver Angle & Quadrant Invariance
Turn directions between consecutive segments are computed by normalizing the bearing difference to $[-180^\circ, 180^\circ]$:
$$\Delta\theta = (\theta_2 - \theta_1 + 540) \pmod{360} - 180$$
- **Clockwise (Right Turns)**: $\Delta\theta > 0$.
  - $0^\circ \to 90^\circ$ (North to East): $+90^\circ$ (Right)
  - $90^\circ \to 180^\circ$ (East to South): $+90^\circ$ (Right)
  - $180^\circ \to 270^\circ$ (South to West): $+90^\circ$ (Right)
  - $270^\circ \to 0^\circ$ (West to North): $+90^\circ$ (Right)
- **Counter-Clockwise (Left Turns)**: $\Delta\theta < 0$.
  - $0^\circ \to 270^\circ$ (North to West): $-90^\circ$ (Left)
  - $270^\circ \to 180^\circ$ (West to South): $-90^\circ$ (Left)
  - $180^\circ \to 90^\circ$ (South to East): $-90^\circ$ (Left)
  - $90^\circ \to 0^\circ$ (East to North): $-90^\circ$ (Left)

#### Maneuver Thresholds:
| Angle Difference $|\Delta\theta|$ | Maneuver Code | Human Text |
| :--- | :--- | :--- |
| $\le 20^\circ$ | `straight` | Continue straight |
| $20^\circ < \|\Delta\theta\| \le 45^\circ$ | `slight-right` / `slight-left` | Turn slight right / left |
| $45^\circ < \|\Delta\theta\| \le 135^\circ$ | `right` / `left` | Turn right / left |
| $135^\circ < \|\Delta\theta\| \le 170^\circ$ | `sharp-right` / `sharp-left` | Turn sharp right / left |
| $> 170^\circ$ | `u-turn` | Make a U-turn |

### 2.4 Destination Arrival Side (Cross Product)
The side of the destination relative to the approach path is calculated using the 2D cross product of the final approach vector and the vector to the destination coordinates:
- If approach bearing and bearing to destination differ by $\le 25^\circ$: **Straight Ahead**
- If bearing difference $> 0$: **On your right**
- If bearing difference $< 0$: **On your left**

### 2.5 A* Search & Priority Queue
Pathfinding utilizes a Binary Min-Heap Priority Queue ($O(\log V)$ insertions and deletions):
- **Cost Function**:
  $$g(n) = \sum \text{edge traversal time} + \sum \text{connector penalties}$$
- **Admissible Heuristic**:
  $$h(n) = \frac{\text{haversineDistance}(n, \text{target})}{\text{maxWalkSpeed}}$$
- **Accessibility Profiles**:
  - `default`: Walking speed $1.3 \text{ m/s}$. Traverses all open edges; stairs permitted.
  - `stepFree`: Walking speed $1.0 \text{ m/s}$. Strictly excludes edges with `kind === 'stairs'` or `accessible === false`. Requires elevators or ramps for multi-floor transit.
  - `avoidStairs`: Heavily penalizes stairs (+300 seconds equivalent penalty) to strongly favor lifts and ramps while retaining stairs as a last resort.
- **Closure Exclusion & Diagnostics**:
  - Closed edges (`closed.isClosed: true`) are pruned from open sets.
  - If a path is blocked, a secondary search evaluates if the route would exist with closures ignored. If so, it returns `reason: 'blocked-by-closure'` with exact closure reasons.

---

## 3. Configurable Constants

All constants are centralized in `shared/routing/constants.js`:

| Parameter | Value | Description |
| :--- | :--- | :--- |
| `DEFAULT_WALK_SPEED_MPS` | $1.3 \text{ m/s}$ | Standard human walking speed ($\sim 4.68 \text{ km/h}$) |
| `STEP_FREE_WALK_SPEED_MPS` | $1.0 \text{ m/s}$ | Assisted/step-free walking pace ($\sim 3.60 \text{ km/h}$) |
| `STAIRS_SECONDS_PER_LEVEL` | $30 \text{ s}$ | Physical ascent/descent time per level |
| `LIFT_WAIT_SECONDS` | $60 \text{ s}$ | Average elevator summon wait time + transit |
| `RAMP_SECONDS_PER_LEVEL` | $45 \text{ s}$ | Ramp incline transit time per floor |
| `DEFAULT_SNAP_MAX_METERS` | $50 \text{ m}$ | Maximum radius for snapping places/points to graph |
| `OFF_ROUTE_THRESHOLD_METERS` | $20 \text{ m}$ | Divergence radius triggering off-route status |
| `OFF_ROUTE_HYSTERESIS_COUNT` | $3$ | Consecutive off-route points needed to trigger reroute |
| `DETOUR_OUTLIER_RATIO` | $3.0$ | Walking distance to straight-line distance outlier threshold |

---

## 4. Extended Capabilities

### 4.1 Multi-Stop Ordered Route Planning
`routeMultiStop(graph, stops, options)` computes routes across sequential waypoints:
- Preserves the specified waypoint visit order.
- Yields per-leg distances, durations, and maneuver steps.
- Accumulates combined totals (`totalDistanceMeters`, `totalDurationSeconds`).

### 4.2 Nearest Places by Graph Distance
`nearestPlaces(graph, from, category, k, profile)`:
- Ranks places by **actual graph walking distance**, preventing the common failure where a POI behind a closed wall or across an unbridged courtyard is falsely ranked closer than a reachable facility.
- Automatically skips closed or temporarily closed places.

### 4.3 Fallback Guidance & External Navigation Links
When outside mapped campus boundaries or when no graph route exists:
- `getFallbackGuidance(from, to, name)`: Generates approximate straight-line direction with compass bearing (e.g., *"Head north-east, about 250 m"*).
- `buildExternalNavLinks({ lat, lng, name })`: Generates zero-API-key navigation links with walking travel mode:
  - **Google Maps**: `https://www.google.com/maps/dir/?api=1&destination={lat},{lng}&travelmode=walking`
  - **Apple Maps**: `https://maps.apple.com/?daddr={lat},{lng}&dirflg=w&q={name}`
  - **OpenStreetMap**: `https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=;{lat},{lng}`
  - **Geo URI**: `geo:{lat},{lng}?q={name}`

### 4.4 Network Coverage & Accessibility Audit
`generateCoverageReport(graph, places)`:
- Computes all-pairs reachability percentage.
- Detects **Detour Outliers**: place pairs where walking route exceeds $3\times$ straight-line distance.
- Detects **Stairs-Only Places**: places reachable in `default` profile but inaccessible in `stepFree` profile.

---

## 5. Performance & Scalability Benchmarks

Tested on a synthetic grid graph of **5,000 nodes** and **9,850 edges** (50 rows $\times$ 100 columns):
- **Requirement**: Execution time well under 200 ms.
- **Measured Real Execution Time**: **~10.46 ms to 12.92 ms** (over $15\times$ faster than the target threshold).
- **Memory Footprint**: Pure standard object Maps and Arrays with minimal GC pressure.

---

## 6. Limitations & Assumptions
1. **2.5D Campus Levels**: Vertical transitions assume discrete levels (Ground, Level 1, etc.) connected by mapped stairs, lifts, or ramps. Continuous gradual inclines are treated as planar segments on the same floor level.
2. **Device-Side Positioning**: Indoor GPS drift is filtered using the 3-reading hysteresis count, but true indoor micro-positioning requires either place QR scans, entrance select, or manual position selection. Live device coordinates are strictly kept on-device and never leaked to the server.

