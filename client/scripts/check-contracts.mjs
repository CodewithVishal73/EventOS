/**
 * check-contracts.mjs
 * Statically extracts client API calls and validates contracts against server endpoints and live QA stack.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_SRC = path.resolve(__dirname, '../src');
const SERVER_SRC = path.resolve(__dirname, '../../server/src');
const API_BASE = 'http://localhost:5000/api';

// Recursively find files
function getFiles(dir, exts = ['.js', '.jsx']) {
  let results = [];
  const list = fs.readdirSync(dir);
  for (const file of list) {
    const full = path.join(dir, file);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      if (!full.includes('node_modules') && !full.includes('.work') && !full.includes('__tests__') && !full.includes('__design')) {
        results = results.concat(getFiles(full, exts));
      }
    } else if (exts.includes(path.extname(file))) {
      results.push(full);
    }
  }
  return results;
}

// Extract API calls from client files
function extractClientCalls() {
  const files = getFiles(CLIENT_SRC);
  const calls = [];

  const regex = /api\.(get|post|put|patch|delete)\s*\(\s*([`'"])(.*?)\2/g;

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    let match;
    while ((match = regex.exec(content)) !== null) {
      const method = match[1].toUpperCase();
      let rawUrl = match[3];
      // Normalize template literals
      const normalizedUrl = rawUrl.replace(/\$\{.*?\}/g, ':param').split('?')[0];
      calls.push({
        method,
        rawUrl,
        normalizedUrl,
        file: path.relative(CLIENT_SRC, file),
      });
    }
  }

  // Deduplicate
  const unique = [];
  const seen = new Set();
  for (const c of calls) {
    const key = `${c.method} ${c.normalizedUrl}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(c);
    }
  }

  return unique;
}

// Extract server routes
function extractServerRoutes() {
  const routesDir = path.join(SERVER_SRC, 'routes');
  const routeFiles = fs.readdirSync(routesDir).filter((f) => f.endsWith('.js'));
  const routes = [];

  // Route file to mount prefix mapping in server/src/app.js
  const mountMap = {
    'auth.routes.js': '/auth',
    'organizerAuth.routes.js': '/organizer/auth',
    'admin.routes.js': '/admin',
    'event.routes.js': '/events',
    'organizerEvent.routes.js': '/organizer/events',
    'me.routes.js': '/me',
    'incidents.routes.js': '/incidents',
    'incident.routes.js': '/incidents',
    'zones.routes.js': '/zones',
    'zone.routes.js': '/zones',
    'volunteers.routes.js': '/volunteers',
    'volunteer.routes.js': '/volunteers',
    'sync.routes.js': '/sync',
    'qr.routes.js': '/qr',
  };

  for (const [file, prefix] of Object.entries(mountMap)) {
    const full = path.join(routesDir, file);
    if (!fs.existsSync(full)) continue;
    const content = fs.readFileSync(full, 'utf8');
    const rRegex = /router\.(get|post|put|patch|delete)\s*\(\s*['"](.*?)['"]/g;
    let match;
    while ((match = rRegex.exec(content)) !== null) {
      const method = match[1].toUpperCase();
      let subPath = match[2];
      if (subPath === '/') subPath = '';
      const fullPath = (prefix + subPath).replace(/\/+/g, '/');
      const normalized = fullPath.replace(/:[a-zA-Z0-9_]+/g, ':param');
      routes.push({
        method,
        path: fullPath,
        normalized,
        file,
      });
    }
  }

  return routes;
}

async function runLiveAudit() {
  console.log('📡 Running EventOS Contract Audit...\n');

  const clientCalls = extractClientCalls();
  const serverRoutes = extractServerRoutes();

  console.log(`Extracted ${clientCalls.length} unique client API call templates.`);
  console.log(`Extracted ${serverRoutes.length} server route endpoints.\n`);

  const results = {
    matched: [],
    unmatched: [],
    liveErrors: [],
  };

  // Match client calls against server routes
  for (const call of clientCalls) {
    let callPath = call.normalizedUrl;
    if (!callPath.startsWith('/')) callPath = '/' + callPath;

    const match = serverRoutes.find(
      (r) => r.method === call.method && (r.normalized === callPath || callPath.startsWith(r.normalized))
    );

    if (match) {
      results.matched.push({ client: call, server: match });
    } else {
      results.unmatched.push(call);
    }
  }

  console.log(`✅ Statically Matched Contracts: ${results.matched.length}`);
  if (results.unmatched.length > 0) {
    console.log(`⚠️ Unmatched Client Endpoints: ${results.unmatched.length}`);
    for (const u of results.unmatched) {
      console.log(`   - [${u.method}] ${u.normalizedUrl} (in ${u.file})`);
    }
  }

  // Live QA Server check
  try {
    const health = await fetch(`${API_BASE}/health`).then((r) => r.json());
    console.log(`\n🏥 Live QA Server Health: ${health.status} (db: ${health.db})`);
  } catch (err) {
    console.error('❌ Cannot reach QA Server on port 5000:', err.message);
  }

  return results;
}

runLiveAudit().then((res) => {
  console.log('\nAudit complete.');
  process.exitCode = res.unmatched.length > 0 ? 1 : 0;
});
