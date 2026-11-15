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
const SCREENS_DIR = path.resolve(WORK_DIR, 'screens/polish-before');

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
  console.log('📸 Starting comprehensive Visual Audit screenshot capture (390, 768, 1280, 1440)...');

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

  const ROUTES = [
    // Public & Auth
    { path: '/', role: 'public', name: 'home' },
    { path: '/events', role: 'public', name: 'events_discover' },
    { path: '/events?search=nonexistentxyz', role: 'public', name: 'events_discover_empty' },
    { path: `/events/${eventId}`, role: 'public', name: 'event_detail' },
    { path: `/events/${eventId}/schedule`, role: 'public', name: 'event_schedule' },
    { path: `/events/${eventId}/map`, role: 'public', name: 'event_map' },
    { path: `/events/${eventId}/info`, role: 'public', name: 'event_info' },
    { path: `/events/${eventId}/pack`, role: 'public', name: 'event_pack' },
    { path: '/login', role: 'public', name: 'auth_login' },
    { path: '/register', role: 'public', name: 'auth_register' },
    { path: '/forgot-password', role: 'public', name: 'auth_forgot_password' },
    { path: '/reset-password', role: 'public', name: 'auth_reset_password' },
    { path: '/verify-email', role: 'public', name: 'auth_verify_email' },
    { path: '/organizer/login', role: 'public', name: 'auth_organizer_login' },
    { path: '/organizer/signup', role: 'public', name: 'auth_organizer_signup' },
    { path: '/organizer/forgot-password', role: 'public', name: 'auth_organizer_forgot_password' },
    { path: '/organizer/reset-password', role: 'public', name: 'auth_organizer_reset_password' },
    { path: '/organizer/accept-invite', role: 'public', name: 'auth_organizer_accept_invite' },
    { path: '/non-existent-404', role: 'public', name: 'system_404' },

    // Attendee Authenticated
    { path: '/profile', role: 'attendee', name: 'attendee_profile' },
    { path: '/my-tickets', role: 'attendee', name: 'attendee_tickets' },
    { path: `/events/${eventId}/my-day`, role: 'attendee', name: 'attendee_my_day' },
    { path: '/notifications', role: 'attendee', name: 'attendee_notifications' },
    { path: '/notifications/preferences', role: 'attendee', name: 'attendee_preferences' },
    { path: '/scan', role: 'attendee', name: 'attendee_scan' },
    { path: '/report-incident', role: 'attendee', name: 'attendee_report_incident' },
    { path: '/my-reports', role: 'attendee', name: 'attendee_my_reports' },
    { path: '/volunteer', role: 'attendee', name: 'attendee_volunteer' },

    // Organizer Authenticated
    { path: '/organizer/dashboard', role: 'organizer', name: 'organizer_dashboard' },
    { path: '/organizer/events/new', role: 'organizer', name: 'organizer_event_new' },
    { path: `/organizer/events/${eventId}`, role: 'organizer', name: 'organizer_workspace_overview' },
    { path: `/organizer/events/${eventId}/details`, role: 'organizer', name: 'organizer_workspace_details' },
    { path: `/organizer/events/${eventId}/agenda`, role: 'organizer', name: 'organizer_workspace_agenda' },
    { path: `/organizer/events/${eventId}/registrants`, role: 'organizer', name: 'organizer_workspace_registrants' },
    { path: `/organizer/events/${eventId}/checkin`, role: 'organizer', name: 'organizer_workspace_checkin' },
    { path: `/organizer/events/${eventId}/map/qr-sheet`, role: 'organizer', name: 'organizer_qr_sheet' },

    // Admin Authenticated
    { path: '/admin/settings', role: 'admin', name: 'admin_settings' },
    { path: '/admin/colleges', role: 'admin', name: 'admin_colleges' },
  ];

  let completed = 0;
  const total = VIEWPORTS.length * ROUTES.length;

  for (const vp of VIEWPORTS) {
    for (const route of ROUTES) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: 1,
      });

      await context.addInitScript(({ role, attendeeAuth, organizerAuth }) => {
        try {
          if (role === 'attendee' && attendeeAuth) {
            localStorage.setItem('eventos_token', attendeeAuth.token);
            localStorage.setItem('eventos_user', JSON.stringify(attendeeAuth.user));
          } else if (role === 'organizer' && organizerAuth) {
            localStorage.setItem('eventos_organizer_token', organizerAuth.token);
            localStorage.setItem('eventos_organizer_user', JSON.stringify(organizerAuth.user));
          } else if (role === 'admin' && organizerAuth) {
            const adminUser = { ...organizerAuth.user, role: 'admin' };
            localStorage.setItem('eventos_organizer_token', organizerAuth.token);
            localStorage.setItem('eventos_organizer_user', JSON.stringify(adminUser));
          }
        } catch {}
      }, { role: route.role, attendeeAuth, organizerAuth });

      const page = await context.newPage();
      const targetUrl = `${BASE_URL}${route.path}`;
      try {
        await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 6000 });
      } catch {
        await page.goto(targetUrl, { waitUntil: 'load', timeout: 5000 }).catch(() => {});
      }

      await page.waitForTimeout(300);

      // Special action for checkout modal state on event detail
      if (route.name === 'event_detail') {
        const screenshotPathNormal = path.join(SCREENS_DIR, `${route.name}_${vp.name}.png`);
        await page.screenshot({ path: screenshotPathNormal, fullPage: true });

        // Try to trigger checkout modal if register button is present
        try {
          const regBtn = await page.$('button:has-text("Register"), button:has-text("Get Ticket"), a:has-text("Register")');
          if (regBtn) {
            await regBtn.click();
            await page.waitForTimeout(300);
            const modalPath = path.join(SCREENS_DIR, `event_detail_checkout_${vp.name}.png`);
            await page.screenshot({ path: modalPath, fullPage: true });
          }
        } catch {}
      } else {
        const screenshotName = `${route.name}_${vp.name}.png`;
        const screenshotPath = path.join(SCREENS_DIR, screenshotName);
        await page.screenshot({ path: screenshotPath, fullPage: true });
      }

      await context.close();
      completed++;
      if (completed % 10 === 0 || completed === total) {
        console.log(`📸 Progress: ${completed}/${total} screenshots saved...`);
      }
    }
  }

  await browser.close();
  console.log(`\n🎉 Visual audit screenshot capture complete. All ${total} captures stored in ${SCREENS_DIR}`);
}

main().catch((err) => {
  console.error('Fatal screenshot audit error:', err);
  process.exit(1);
});

