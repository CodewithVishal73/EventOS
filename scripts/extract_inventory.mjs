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
  { method: 'GET', path: '/health', auth: 'None', permission: 'None', validated: 'No', source: 'app.js' },
  { method: 'GET', path: '/api/health', auth: 'None', permission: 'None', validated: 'No', source: 'app.js' },
  { method: 'GET', path: '/ready', auth: 'None', permission: 'None', validated: 'No', source: 'app.js' },
  { method: 'GET', path: '/api/ready', auth: 'None', permission: 'None', validated: 'No', source: 'app.js' },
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
      if (line.includes('protectAttendee') || content.includes('protectAttendee') && line.includes('protect')) auth = 'Attendee (JWT)';
      else if (line.includes('protectOrganizer')) auth = 'Organizer (JWT)';
      else if (line.includes('protectAdmin') || line.includes('requireAdmin')) auth = 'Admin (JWT)';
      else if (line.includes('protect') || line.includes('authenticate')) auth = 'Authenticated';
      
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
        permission,
        validated,
        source: `${file}:${idx + 1}`
      });
    }
  });
}

// Client routes from App.jsx
const clientApp = fs.readFileSync('./client/src/App.jsx', 'utf8');
const clientRoutes = [];
const routeMatches = [...clientApp.matchAll(/<Route\s+path=["']([^"']+)["']\s+element=\{<([^/>]+)\s*\/?>\}/g)];
for (const m of routeMatches) {
  clientRoutes.push({ path: m[1], component: m[2].trim() });
}

fs.writeFileSync('.work/inventory_raw.json', JSON.stringify({ serverRoutes, clientRoutes }, null, 2));
console.log(`Server routes found: ${serverRoutes.length}, Client routes found: ${clientRoutes.length}`);

