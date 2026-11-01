import fs from 'fs';
import path from 'path';

const routesDir = './server/src/routes';
const routeFiles = fs.readdirSync(routesDir);

const mountMap = {
  'auth.routes.js': '/api/auth',
  'organizerAuth.routes.js': '/api/organizer/auth',
  'admin.routes.js': '/api/admin',
  'event.routes.js': '/api/events',
  'organizerEvent.routes.js': '/api/organizer/events',
  'me.routes.js': '/api/me',
  'incident.routes.js': '/api/incidents',
  'zone.routes.js': '/api/zones',
  'volunteer.routes.js': '/api/volunteers',
  'sync.routes.js': '/api/sync',
  'qr.routes.js': '/api/qr',
};

const serverRoutes = [
  { method: 'GET', path: '/health', auth: 'None', audience: 'public', permission: 'None', validated: 'No', source: 'app.js' },
  { method: 'GET', path: '/api/health', auth: 'None', audience: 'public', permission: 'None', validated: 'No', source: 'app.js' },
  { method: 'GET', path: '/ready', auth: 'None', audience: 'public', permission: 'None', validated: 'No', source: 'app.js' },
  { method: 'GET', path: '/api/ready', auth: 'None', audience: 'public', permission: 'None', validated: 'No', source: 'app.js' },
];

for (const file of routeFiles) {
  const fullPath = path.join(routesDir, file);
  const content = fs.readFileSync(fullPath, 'utf8');
  const baseMount = mountMap[file] || '/api';
  const lines = content.split('\n');

  lines.forEach((line, idx) => {
    const match = line.match(/router\.(get|post|put|patch|delete)\s*\(\s*['"]([^'"]+)['"]/i);
    if (match) {
      const method = match[1].toUpperCase();
      const subPath = match[2];
      const fullEndpoint = (baseMount + (subPath === '/' ? '' : subPath)).replace(/\/+/g, '/');
      
      let auth = 'None';
      if (line.includes('protectAttendee') || (content.includes('protectAttendee') && line.includes('protect'))) {
        auth = 'Attendee (JWT)';
      } else if (line.includes('protectOrganizer') || (content.includes('router.use(protectOrganizer)'))) {
        auth = 'Organizer (JWT)';
      } else if (line.includes('protectAdmin') || line.includes('requireAdmin') || fullEndpoint.startsWith('/api/admin')) {
        auth = 'Admin (JWT)';
      } else if (line.includes('protect') || line.includes('authenticate')) {
        auth = 'Authenticated';
      }

      let audience = 'public';
      if (fullEndpoint.startsWith('/api/admin')) {
        audience = 'admin';
      } else if (fullEndpoint.startsWith('/api/organizer') || auth.includes('Organizer')) {
        audience = 'organizer';
      } else if (fullEndpoint.startsWith('/api/me') || auth.includes('Attendee') || fullEndpoint.includes('/register')) {
        audience = 'attendee';
      } else if (auth !== 'None') {
        audience = 'authenticated';
      }
      
      let permission = 'None';
      const permMatch = line.match(/requirePermission\s*\(\s*['"]([^'"]+)['"]/);
      if (permMatch) permission = permMatch[1];
      
      let validated = 'No';
      if (line.includes('validate') || line.includes('validator') || line.includes('zod') || line.includes('check')) {
        validated = 'Yes (Schema/Middleware)';
      }

      serverRoutes.push({
        method,
        path: fullEndpoint,
        auth,
        audience,
        permission,
        validated,
        source: `${file}:${idx + 1}`
      });
    }
  });
}

// Write to .work/inventory_raw.json
fs.writeFileSync('.work/inventory_raw.json', JSON.stringify({ serverRoutes }, null, 2));
console.log(`Extracted ${serverRoutes.length} server routes with audience into .work/inventory_raw.json`);
