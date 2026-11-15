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
const SCREENS_DIR = path.resolve(WORK_DIR, 'screens/polish-after');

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
  console.log('📸 Capturing Gate B polish-after screenshots across viewports...');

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

  const GATE_B_ROUTES = [
    { path: `/organizer/events/${eventId}`, role: 'organizer', name: '01_event_workspace' },
    { path: '/organizer/events/new', role: 'organizer', name: '02_event_wizard' },
    { path: `/events/${eventId}/my-day`, role: 'attendee', name: '03_my_day' },
    { path: '/admin/settings', role: 'admin', name: '04a_admin_settings' },
    { path: '/admin/colleges', role: 'admin', name: '04b_admin_colleges' },
    { path: `/events/${eventId}/schedule`, role: 'public', name: '05_schedule' },
    { path: `/events/${eventId}/pack`, role: 'public', name: '06_event_pack' },
    { path: '/volunteer', role: 'attendee', name: '07_volunteer_portal' },
    { path: '/events', role: 'public', name: '08a_events_discover' },
    { path: '/events?search=emptyxyz', role: 'public', name: '08b_events_empty' },
    { path: `/events/${eventId}/info`, role: 'public', name: '09_event_info' },
    { path: '/', role: 'public', name: '10_home' },
  ];

  for (const vp of VIEWPORTS) {
    for (const route of GATE_B_ROUTES) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: 1,
      });

      // Inject auth if needed
      if (route.role === 'attendee' && attendeeAuth) {
        await context.addInitScript(({ token, user }) => {
          localStorage.setItem('eventos_token', token);
          localStorage.setItem('eventos_user', JSON.stringify(user));
        }, attendeeAuth);
      } else if ((route.role === 'organizer' || route.role === 'admin') && organizerAuth) {
        await context.addInitScript(({ token, user }) => {
          localStorage.setItem('eventos_token', token);
          localStorage.setItem('eventos_user', JSON.stringify(user));
        }, organizerAuth);
      }

      const page = await context.newPage();
      const url = `${BASE_URL}${route.path}`;

      try {
        await page.goto(url, { waitUntil: 'networkidle', timeout: 15000 });
        await page.waitForTimeout(500);

        const screenshotPath = path.join(SCREENS_DIR, `${route.name}_${vp.name}.png`);
        await page.screenshot({ path: screenshotPath, fullPage: true });
        console.log(`  ✓ Captured ${route.name} @ ${vp.name}px`);
      } catch (err) {
        console.error(`  ✗ Error capturing ${route.name} @ ${vp.name}:`, err.message);
      } finally {
        await context.close();
      }
    }
  }

  await browser.close();
  console.log(`\n🎉 Polish-after capture completed into ${SCREENS_DIR}`);

  // Build HTML contact sheet comparing before & after
  const beforeDir = path.resolve(WORK_DIR, 'screens/polish-before');
  const sheetHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>EventOS Gate B - Visual Excellence Pass (Before vs After)</title>
  <style>
    body { font-family: "Epilogue", sans-serif; background: #0D0D0D; color: #FEFDFB; margin: 0; padding: 40px; }
    h1 { font-size: 34px; margin-bottom: 8px; }
    p { color: #868686; margin-bottom: 40px; font-size: 16px; }
    .screen-card { background: #161616; border: 1px solid #292929; border-radius: 12px; padding: 24px; margin-bottom: 48px; }
    .screen-title { font-size: 22px; font-weight: 700; margin: 0 0 16px; color: #C3F3EF; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
    .side { text-align: center; }
    .side h3 { font-size: 15px; text-transform: uppercase; letter-spacing: 0.05em; color: #868686; margin-bottom: 8px; }
    img { max-width: 100%; border: 1px solid #333; border-radius: 8px; background: #fff; }
  </style>
</head>
<body>
  <h1>Gate B: Visual Excellence Contact Sheet</h1>
  <p>Side-by-side comparison of the top 10 weakest screens before and after front-desk polish pass.</p>
  ${GATE_B_ROUTES.map(r => `
    <div class="screen-card">
      <div class="screen-title">${r.name} (${r.path})</div>
      <div class="grid">
        <div class="side">
          <h3>Before</h3>
          <img src="../polish-before/${r.name.replace(/^\d+_/, '')}_1280.png" onerror="this.src='../polish-before/${r.name}_1280.png'" alt="Before">
        </div>
        <div class="side">
          <h3>After (Polished)</h3>
          <img src="${r.name}_1280.png" alt="After">
        </div>
      </div>
    </div>
  `).join('')}
</body>
</html>`;

  fs.writeFileSync(path.join(SCREENS_DIR, 'contact-sheet.html'), sheetHtml, 'utf8');
  console.log(`📄 Contact sheet created at: ${path.join(SCREENS_DIR, 'contact-sheet.html')}`);
}

main().catch(console.error);

