/**
 * Generate a unique operation ID.
 * Uses crypto.randomUUID() where available (all modern browsers), with a
 * timestamp+random fallback so this module never throws.
 */
export function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback: timestamp + 9 random hex chars (not cryptographically unique, but fine for offline queue keys)
  return `op-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

