/**
 * audit-routes.mjs
 * Visits all application routes as different roles and records console errors, warnings, failed network requests.
 */
import { chromium } from 'playwright';
import fs from 'fs';

const BASE_URL = 'http://localhost:5173';
const API_URL = 'http://localhost:5000/api';

const auditLog = [];

function record(issue) {
  auditLog.push(issue);
  console.log(`[${issue.severity || 'WARN'}] [${issue.role}] ${issue.route}: ${issue.message}`);
}

async function loginUser(email, password, endpoint = '/auth/login') {
  try {
    const res = await fetch(`${API_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (data.token) {
      return { token: data.token, user: data.user || data.data };
    }
  } catch (err) {
    console.error(`Login failed for ${email}:`, err.message);
  }
  return null;
}

(async () => {
  console.log('🚀 Starting EventOS Comprehensive Route Audit...\n');

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // Setup listeners
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      record({ severity: 'P1', role: currentRole, route: currentRoute, message: `Console error: ${msg.text()}` });
    } else if (msg.type() === 'warning') {
      record({ severity: 'P2', role: currentRole, route: currentRoute, message: `Console warning: ${msg.text()}` });
    }
  });

  page.on('pageerror', (err) => {
    record({ severity: 'P0', role: currentRole, route: currentRoute, message: `Uncaught exception: ${err.message}` });
  });

  page.on('response', (resp) => {
    if (resp.status() >= 400 && !resp.url().includes('/auth/login') && !resp.url().includes('/auth/me')) {
      record({
        severity: 'P1',
        role: currentRole,
        route: currentRoute,
        message: `HTTP ${resp.status()} on ${resp.url()}`,
      });
    }
  });

  let currentRole = 'anonymous';
  let currentRoute = '/';

  // 1. ANONYMOUS ROLE AUDIT
  console.log('\n--- 1. Testing Anonymous Role ---');
  const anonRoutes = [
    '/',
    '/events',
    '/login',
    '/register',
    '/forgot-password',
    '/organizer/login',
    '/organizer/signup',
    '/organizer/forgot-password',
  ];

  for (const r of anonRoutes) {
    currentRoute = r;
    try {
      await page.goto(`${BASE_URL}${r}`, { waitUntil: 'networkidle', timeout: 8000 });
    } catch (e) {
      record({ severity: 'P1', role: currentRole, route: currentRoute, message: `Navigation timeout or error: ${e.message}` });
    }
  }

  // Check guarded routes redirect anonymous to /login or /organizer/login
  const guardedRoutes = ['/my-tickets', '/profile', '/organizer/dashboard', '/organizer/events/new'];
  for (const r of guardedRoutes) {
    currentRoute = r;
    await page.goto(`${BASE_URL}${r}`, { waitUntil: 'networkidle', timeout: 8000 });
    const finalUrl = page.url();
    if (!finalUrl.includes('/login')) {
      record({ severity: 'P0', role: currentRole, route: currentRoute, message: `Guarded route did not redirect to login (landed on ${finalUrl})` });
    }
  }

  // 2. ATTENDEE ROLE AUDIT
  console.log('\n--- 2. Testing Attendee Role ---');
  currentRole = 'attendee';
  const attendeeSession = await loginUser('aarav.sharma@example.com', 'SecurePassword123!', '/auth/login');
  if (attendeeSession) {
    await page.goto(`${BASE_URL}/`);
    await page.evaluate(({ token, user }) => {
      localStorage.setItem('eventos_token', token);
      localStorage.setItem('eventos_user', JSON.stringify(user));
    }, attendeeSession);

    const attendeeRoutes = ['/events', '/my-tickets', '/profile', '/notifications', '/notifications/preferences', '/my-reports'];
    for (const r of attendeeRoutes) {
      currentRoute = r;
      try {
        await page.goto(`${BASE_URL}${r}`, { waitUntil: 'networkidle', timeout: 8000 });
      } catch (e) {
        record({ severity: 'P1', role: currentRole, route: currentRoute, message: `Navigation error: ${e.message}` });
      }
    }
  }

  // 3. ORGANIZER ROLE AUDIT
  console.log('\n--- 3. Testing Organizer Role ---');
  currentRole = 'organizer';
  // Clear attendee tokens
  await page.evaluate(() => localStorage.clear());
  const orgSession = await loginUser('priya.nair@jaipursystems.org', 'OrganizerPassword123!', '/organizer/auth/login');
  if (orgSession) {
    await page.goto(`${BASE_URL}/`);
    await page.evaluate(({ token, user }) => {
      localStorage.setItem('eventos_organizer_token', token);
      localStorage.setItem('eventos_organizer_user', JSON.stringify(user));
    }, orgSession);

    const orgRoutes = ['/organizer/dashboard', '/organizer/events/new'];
    for (const r of orgRoutes) {
      currentRoute = r;
      try {
        await page.goto(`${BASE_URL}${r}`, { waitUntil: 'networkidle', timeout: 8000 });
      } catch (e) {
        record({ severity: 'P1', role: currentRole, route: currentRoute, message: `Navigation error: ${e.message}` });
      }
    }
  }

  await browser.close();

  console.log(`\n🏁 Route audit finished with ${auditLog.length} recorded issue(s).`);
  fs.writeFileSync('.work/route_audit_log.json', JSON.stringify(auditLog, null, 2));
})();
