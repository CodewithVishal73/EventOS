/**
 * server/src/config/permissions.js
 * Central definition of EventOS permissions and event staff role capabilities.
 */

export const ALL_PERMISSIONS = [
  'event:edit',
  'event:publish',
  'event:visibility',
  'schedule:manage',
  'content:manage',
  'staff:manage',
  'incident:view',
  'incident:assign',
  'incident:update',
  'zone:manage',
  'volunteer:manage',
  'checkin:scan',
  'audit:view',
  'analytics:view',
  'college:manage',
  'invite:manage',
  'map:manage',
  'notify:send',
  'notify:emergency',
  'wifi:manage',
  'help:manage',
];

export const ROLE_PERMISSIONS = {
  // EventStaff roles
  owner: [
    'event:edit',
    'event:publish',
    'event:visibility',
    'schedule:manage',
    'content:manage',
    'staff:manage',
    'incident:view',
    'incident:assign',
    'incident:update',
    'zone:manage',
    'volunteer:manage',
    'checkin:scan',
    'audit:view',
    'analytics:view',
    'map:manage',
    'notify:send',
    'notify:emergency',
    'wifi:manage',
    'help:manage',
  ],
  editor: [
    'event:edit',
    'event:publish',
    'event:visibility',
    'schedule:manage',
    'content:manage',
    'incident:view',
    'map:manage',
    'notify:send',
    'wifi:manage',
    'help:manage',
  ],
  ops: [
    'incident:view',
    'incident:assign',
    'incident:update',
    'zone:manage',
    'volunteer:manage',
    'checkin:scan',
    'analytics:view',
    'notify:send',
    'notify:emergency',
    'help:manage',
  ],
  volunteer: [
    'incident:update', // own incidents
    'checkin:scan',
  ],
  viewer: [
    'audit:view',
    'analytics:view',
  ],

  // System-level role
  admin: ALL_PERMISSIONS,
};

/**
 * Check if a role possesses a specific permission.
 * @param {string} role Staff or account role
 * @param {string} permission The permission key
 * @returns {boolean}
 */
export function hasPermission(role, permission) {
  if (!role || !permission) return false;
  if (role === 'admin') return true;
  const perms = ROLE_PERMISSIONS[role];
  return Boolean(perms && perms.includes(permission));
}

