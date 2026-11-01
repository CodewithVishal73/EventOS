/**
 * Routing Engine Constants
 * Configurable parameters for walking speeds, level-transition costs,
 * turn angles, snapping, and off-route thresholds.
 */

// Earth radius in meters for spherical geodesy (WGS-84 mean radius)
export const EARTH_RADIUS_METERS = 6371000;

// Walking speeds (meters per second)
// 1.3 m/s ≈ 4.68 km/h (standard average human walking pace)
// 1.0 m/s ≈ 3.60 km/h (step-free / wheelchair / assistive walking pace)
export const DEFAULT_WALK_SPEED_MPS = 1.3;
export const STEP_FREE_WALK_SPEED_MPS = 1.0;

// Level change time costs in seconds
// Stairs: ~30 seconds physical climb/descent per level
// Lift: ~60 seconds total wait time + ride time
// Ramp: ~45 seconds for gradual incline
export const STAIRS_SECONDS_PER_LEVEL = 30;
export const LIFT_WAIT_SECONDS = 60;
export const RAMP_SECONDS_PER_LEVEL = 45;

// Turn maneuver angle thresholds (in degrees)
// Segment bearing difference |Δθ| normalized to [-180, 180]
export const STRAIGHT_ANGLE_THRESHOLD_DEG = 20; // <= 20° is straight
export const SLIGHT_TURN_THRESHOLD_DEG = 45;    // 20° < |Δθ| <= 45°
export const SHARP_TURN_THRESHOLD_DEG = 135;   // 45° < |Δθ| <= 135° is standard turn; > 135° sharp
export const U_TURN_THRESHOLD_DEG = 170;       // > 170° is u-turn

// Graph snapping & live guidance thresholds
export const DEFAULT_SNAP_MAX_METERS = 50;
export const OFF_ROUTE_THRESHOLD_METERS = 20;
export const OFF_ROUTE_HYSTERESIS_COUNT = 3;

// Coverage and diagnostics thresholds
export const DETOUR_OUTLIER_RATIO = 3.0; // Detour outlier if graph route > 3x straight-line distance

