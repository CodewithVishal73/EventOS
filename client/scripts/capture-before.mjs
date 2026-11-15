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
const SCREENS_DIR = path.resolve(WORK_DIR, 'screens/before');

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
  console.log('📸 Capturing Gate A baseline screens into .work/screens/before/ across (390, 768, 1280, 1440)...');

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
    { path: '/', role: 'public', name: 'landing' },
    { path: '/events', role: 'public', name: 'events' },
    { path: `/events/${eventId}`, role: 'public', name: 'event_detail' },
    { path: `/events/${eventId}/schedule`, role: 'public', name: 'event_schedule' },
    { path: `/events/${eventId}/my-day`, role: 'attendee', name: 'event_my_day' },
    { path: `/events/${eventId}/info`, role: 'public', name: 'event_info' },
    { path: `/events/${eventId}/pack`, role: 'attendee', name: 'event_pack' },
    { path: `/events/${eventId}/report`, role: 'attendee', name: 'event_report' },
    { path: '/my-tickets', role: 'attendee', name: 'my_tickets' },
    { path: '/profile', role: 'attendee', name: 'profile' },
    { path: '/notifications', role: 'attendee', name: 'notifications' },
    { path: '/notifications/preferences', role: 'attendee', name: 'notification_preferences' },
    { path: '/scan', role: 'public', name: 'scan' },
    { path: '/report-incident', role: 'attendee', name: 'report_incident' },
    { path: '/my-reports', role: 'attendee', name: 'my_reports' },
    { path: '/volunteer', role: 'attendee', name: 'volunteer' },
    { path: '/login', role: 'public', name: 'login' },
    { path: '/register', role: 'public', name: 'register' },
    { path: '/verify-email', role: 'public', name: 'verify_email' },
    { path: '/forgot-password', role: 'public', name: 'forgot_password' },
    { path: '/reset-password', role: 'public', name: 'reset_password' },
    { path: '/organizer/login', role: 'public', name: 'organizer_login' },
    { path: '/organizer/signup', role: 'public', name: 'organizer_signup' },
    { path: '/organizer/forgot-password', role: 'public', name: 'organizer_forgot_password' },
    { path: '/organizer/reset-password', role: 'public', name: 'organizer_reset_password' },
    { path: '/organizer/accept-invite', role: 'public', name: 'organizer_accept_invite' },
    { path: '/organizer/dashboard', role: 'organizer', name: 'organizer_dashboard' },
    { path: '/organizer/events/new', role: 'organizer', name: 'organizer_events_new' },
    { path: `/organizer/events/${eventId}`, role: 'organizer', name: 'organizer_workspace_overview' },
    { path: `/organizer/events/${eventId}/details`, role: 'organizer', name: 'organizer_workspace_details' },
    { path: `/organizer/events/${eventId}/schedule`, role: 'organizer', name: 'organizer_workspace_schedule' },
    { path: `/organizer/events/${eventId}/registrations`, role: 'organizer', name: 'organizer_workspace_registrations' },
    { path: `/organizer/events/${eventId}/staff`, role: 'organizer', name: 'organizer_workspace_staff' },
    { path: `/organizer/events/${eventId}/announcements`, role: 'organizer', name: 'organizer_workspace_announcements' },
    { path: `/organizer/events/${eventId}/faqs`, role: 'organizer', name: 'organizer_workspace_faqs' },
    { path: `/organizer/events/${eventId}/contacts`, role: 'organizer', name: 'organizer_workspace_contacts' },
    { path: `/organizer/events/${eventId}/documents`, role: 'organizer', name: 'organizer_workspace_documents' },
    { path: `/organizer/events/${eventId}/notifications`, role: 'organizer', name: 'organizer_workspace_notifications' },
    { path: `/organizer/events/${eventId}/analytics`, role: 'organizer', name: 'organizer_workspace_analytics' },
    { path: `/organizer/events/${eventId}/audit`, role: 'organizer', name: 'organizer_workspace_audit' },
    { path: `/organizer/events/${eventId}/settings`, role: 'organizer', name: 'organizer_workspace_settings' },
    { path: '/organizer/admin/colleges', role: 'organizer', name: 'organizer_admin_colleges' },
    { path: '/organizer/admin/settings', role: 'organizer', name: 'organizer_admin_settings' },
    { path: '/system-404-test', role: 'public', name: 'system_404' },
  ];

  for (const vp of VIEWPORTS) {
    console.log(`\nCapturing viewports at ${vp.width}px (${vp.name})...`);
    for (const route of ROUTES) {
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
        await page.goto(`${BASE_URL}${route.path}`, { waitUntil: 'load', timeout: 12000 });
        await page.waitForTimeout(400);
        await page.evaluate(() => document.fonts.ready);
        const fileName = `${route.name}-${vp.name}.png`;
        const filePath = path.join(SCREENS_DIR, fileName);
        await page.screenshot({ path: filePath, fullPage: true });
        process.stdout.write(`.`);
      } catch (err) {
        process.stdout.write(`x`);
      } finally {
        await context.close();
      }
    }
  }

  await browser.close();
  console.log('\n✅ All Gate A baseline screenshots saved to .work/screens/before/');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

