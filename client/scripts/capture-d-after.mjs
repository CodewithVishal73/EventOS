import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import http from 'http';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(CLIENT_ROOT, '..');
const WORK_DIR = path.resolve(REPO_ROOT, '.work');
const SCREENS_DIR = path.resolve(WORK_DIR, 'screens/d-after');

fs.mkdirSync(SCREENS_DIR, { recursive: true });

const SERVER_PORT = 5000;
const CLIENT_PORT = 5173;
const BASE_URL = `http://localhost:${CLIENT_PORT}`;

const VIEWPORTS = [
  { width: 390, height: 844, name: '390' },
  { width: 768, height: 1024, name: '768' },
  { width: 1280, height: 800, name: '1280' },
  { width: 1440, height: 900, name: '1440' },
];

async function postJson(urlPath, data) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify(data);
    const req = http.request({
      hostname: 'localhost',
      port: SERVER_PORT,
      path: urlPath,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData),
      },
    }, (res) => {
      let body = '';
      res.on('data', d => body += d);
      res.on('end', () => {
        try {
          resolve(JSON.parse(body));
        } catch {
          resolve(body);
        }
      });
    });
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

async function getJson(urlPath) {
  return new Promise((resolve, reject) => {
    const req = http.get(`http://localhost:${SERVER_PORT}${urlPath}`, (res) => {
      let body = '';
      res.on('data', d => body += d);
      res.on('end', () => {
        try {
          resolve(JSON.parse(body));
        } catch {
          resolve(body);
        }
      });
    });
    req.on('error', reject);
  });
}

async function main() {
  console.log('📸 Capturing Gate C screens into .work/screens/d-after/ across viewports (390, 768, 1280, 1440)...');

  let attendeeAuth = null;
  let organizerAuth = null;
  let eventId = '6af32258bfe0e9f0c0622bce';

  try {
    const attRes = await postJson('/api/auth/login', {
      email: 'aarav.sharma@example.com',
      password: 'SecurePassword123!',
    });
    if (attRes.token) {
      attendeeAuth = { token: attRes.token, user: attRes.user };
    }
  } catch (err) {
    console.warn('⚠️ Could not log in attendee:', err.message);
  }

  try {
    const orgRes = await postJson('/api/organizer/auth/login', {
      email: 'priya.nair@jaipursystems.org',
      password: 'OrganizerPassword123!',
    });
    if (orgRes.token) {
      organizerAuth = { token: orgRes.token, user: orgRes.user };
    }
  } catch (err) {
    console.warn('⚠️ Could not log in organizer:', err.message);
  }

  try {
    const eventsRes = await getJson('/api/events');
    if (eventsRes.data && eventsRes.data.length > 0) {
      eventId = eventsRes.data[0]._id;
    }
  } catch {}

  const browser = await chromium.launch({ headless: true });

  const GATE_C_ROUTES = [
    { path: '/events', role: 'public', name: 'discover' },
    { path: `/events/${eventId}`, role: 'public', name: 'event_detail' },
    { path: '/', role: 'public', name: 'landing' },
    { path: '/my-tickets', role: 'attendee', name: 'my_tickets' },
    { path: '/login', role: 'public', name: 'auth_signin' },
    { path: '/register', role: 'public', name: 'auth_signup' },
    { path: '/organizer/login', role: 'public', name: 'auth_organizer' },
    { path: '/organizer/dashboard', role: 'organizer', name: 'organizer_dashboard' },
  ];

  for (const vp of VIEWPORTS) {
    for (const route of GATE_C_ROUTES) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: 1,
      });

      if (route.role === 'attendee' && attendeeAuth) {
        await context.addInitScript(({ token, user }) => {
          localStorage.setItem('eventos_token', token);
          localStorage.setItem('eventos_user', JSON.stringify(user));
        }, attendeeAuth);
      } else if (route.role === 'organizer' && organizerAuth) {
        await context.addInitScript(({ token, user }) => {
          localStorage.setItem('eventos_organizer_token', token);
          localStorage.setItem('eventos_organizer_user', JSON.stringify(user));
        }, organizerAuth);
      }

      const page = await context.newPage();
      try {
        await page.goto(`${BASE_URL}${route.path}`, { waitUntil: 'networkidle', timeout: 15000 });
        await page.waitForTimeout(500);
        await page.evaluate(() => document.fonts.ready);
        const fileName = `${route.name}-${vp.name}.png`;
        const filePath = path.join(SCREENS_DIR, fileName);
        await page.screenshot({ path: filePath, fullPage: true });
        console.log(`  ✓ Saved ${fileName}`);
      } catch (err) {
        console.error(`  ✗ Failed to capture ${route.name} at ${vp.name}:`, err.message);
      } finally {
        await context.close();
      }
    }
  }

  await browser.close();
  console.log('✅ Screenshot capture complete!');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

