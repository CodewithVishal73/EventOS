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
const SCREENS_DIR = path.resolve(WORK_DIR, 'screens/rescue-before');

fs.mkdirSync(SCREENS_DIR, { recursive: true });

const CLIENT_PORT = process.env.CLIENT_PORT || 5173;
const SERVER_PORT = process.env.SERVER_PORT || 5000;
const BASE_URL = `http://localhost:${CLIENT_PORT}`;
const API_URL = `http://localhost:${SERVER_PORT}/api`;

const VIEWPORTS = [
  { width: 390, height: 844, name: '390' },
  { width: 768, height: 1024, name: '768' },
  { width: 1280, height: 800, name: '1280' },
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

export async function runLayoutChecks(options = {}) {
  const isReportOnly = options.reportOnly || process.argv.includes('--report-only');
  const authOnly = options.authOnly || process.argv.includes('--auth-only');
  const filterArg = process.argv.find(a => a.startsWith('--filter='));
  const filter = filterArg ? filterArg.split('=')[1] : null;

  console.log('📐 Starting check:layout measurement pass across viewports (390, 768, 1280)...\n');

  // Authenticate through real API to get session tokens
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
  const violations = [];

  const ROUTES = [
    // Public & Auth
    { path: '/', role: 'public', name: 'home' },
    { path: '/events', role: 'public', name: 'events_discover' },
    { path: `/events/${eventId}`, role: 'public', name: 'event_detail' },
    { path: `/events/${eventId}/schedule`, role: 'public', name: 'event_schedule' },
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
    { path: '/report-incident', role: 'attendee', name: 'attendee_report_incident' },
    { path: '/my-reports', role: 'attendee', name: 'attendee_my_reports' },

    // Organizer Authenticated
    { path: '/organizer', role: 'organizer', name: 'organizer_dashboard' },
    { path: '/events/create', role: 'organizer', name: 'organizer_event_create' },
    { path: '/scan', role: 'organizer', name: 'organizer_scanner' },
    { path: `/events/${eventId}/map/qr-sheet`, role: 'organizer', name: 'organizer_qr_sheet' },
    { path: '/volunteer', role: 'organizer', name: 'organizer_volunteer' },
    { path: '/assignments', role: 'organizer', name: 'organizer_assignments' },

    // Admin Authenticated
    { path: '/admin/settings', role: 'admin', name: 'admin_settings' },
    { path: '/admin/colleges', role: 'admin', name: 'admin_colleges' },
  ];

  const targetRoutes = ROUTES.filter(r => {
    if (filter) return r.path.includes(filter) || r.name.includes(filter);
    if (authOnly) {
      return r.path.includes('/login') || r.path.includes('/register') ||
             r.path.includes('/signup') || r.path.includes('/forgot') ||
             r.path.includes('/reset') || r.path.includes('/verify') ||
             r.path.includes('/accept') || r.path === '/profile';
    }
    return true;
  });

  for (const vp of VIEWPORTS) {
    for (const route of targetRoutes) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: 1,
      });

      // Inject authentication into local storage before page loads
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
        await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 8000 });
      } catch {
        // Retry with load if networkidle times out
        await page.goto(targetUrl, { waitUntil: 'load', timeout: 5000 }).catch(() => {});
      }

      try {
        await page.waitForSelector('header, nav, main, form, [class*="navbar"], [class*="container"]', { timeout: 3000 });
      } catch {}
      await page.waitForTimeout(250);

      // Save screenshot for rescue-before
      const screenshotName = `${route.name}_${vp.name}.png`;
      const screenshotPath = path.join(SCREENS_DIR, screenshotName);
      try {
        await page.screenshot({ path: screenshotPath, fullPage: true });
      } catch (sErr) {
        try {
          await page.screenshot({ path: screenshotPath, fullPage: false });
        } catch {}
      }

      // Measure layout against front-desk rules
      const routeViolations = await page.evaluate(({ routePath, width, isTouch }) => {
        const issues = [];
        const isAuthRoute = routePath.includes('/login') || routePath.includes('/signup') ||
                            routePath.includes('/register') || routePath.includes('/forgot-password') ||
                            routePath.includes('/reset-password') || routePath.includes('/verify-email') ||
                            routePath.includes('/accept-invite');

        // Check 1: Horizontal scroll / text clip
        const docWidth = document.documentElement.scrollWidth;
        const clientW = document.documentElement.clientWidth;
        if (docWidth > clientW + 2) {
          issues.push({
            rule: 'text-clip',
            route: routePath,
            width,
            selector: 'document',
            message: `Document has horizontal scroll (${docWidth}px > ${clientW}px)`,
          });
        }

        // Check 2: Top bar and footer presence (every page has top bar and footer)
        const hasTopBar = !!(
          document.querySelector('header, [role="banner"], [class*="topbar"], [class*="ptop"], [class*="navbar"], [class*="Navbar"]')
        );
        const hasFooter = !!(
          document.querySelector('footer, [role="contentinfo"], [class*="footer"], [class*="pfoot"], [class*="bottomNav"], [class*="BottomNav"]')
        );

        if (!hasTopBar) {
          issues.push({
            rule: 'chrome-missing',
            route: routePath,
            width,
            selector: 'page',
            message: 'Page is missing a top bar (<header> or navigation)',
          });
        }
        if (!hasFooter) {
          issues.push({
            rule: 'chrome-missing',
            route: routePath,
            width,
            selector: 'page',
            message: 'Page is missing a footer (<footer> or footer block)',
          });
        }

        // Check 3: Auth split layout at >= 1024px (must fill viewport height and have two halves)
        if (isAuthRoute && width >= 1024) {
          const splitBody = document.querySelector('.split, [class*="split"]');
          const panel = document.querySelector('.panel, [class*="panel"], aside[aria-hidden="true"]');
          const formPane = document.querySelector('.pane, [class*="pane"], section');

          if (!splitBody) {
            issues.push({
              rule: 'auth-split-height',
              route: routePath,
              width,
              selector: 'body',
              message: 'Auth screen at desktop (>= 1024px) lacks full-screen split layout (.split)',
            });
          } else {
            const bodyH = splitBody.getBoundingClientRect().height;
            const vh = window.innerHeight;
            if (bodyH < vh - 2) {
              issues.push({
                rule: 'auth-split-height',
                route: routePath,
                width,
                selector: '.split',
                message: `Auth split container does not fill viewport height (${Math.round(bodyH)}px < ${vh}px)`,
              });
            }
          }

          if (!panel) {
            issues.push({
              rule: 'auth-split-height',
              route: routePath,
              width,
              selector: 'aside',
              message: 'Auth screen at desktop (>= 1024px) is missing the right ink panel (.panel)',
            });
          }
        }

        // Check 4: Interactive elements hit target (>= 44px on touch, >= 40px on desktop)
        const minHit = isTouch ? 44 : 40;
        const interactives = document.querySelectorAll('button, a, input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), select');
        for (const el of interactives) {
          // ignore decoys and hidden elements
          if (el.getAttribute('tabindex') === '-1' || el.offsetParent === null) continue;
          if (el.name && el.name.includes('decoy')) continue;
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;

          // For inline text links, ignore height constraint if inside a paragraph/sentence or breadcrumb/host text
          if (el.tagName === 'A' && el.closest('p, span, li, nav, [class*="crumb"], [class*="host"]') && !el.classList.toString().includes('btn') && !el.classList.toString().includes('block')) {
            continue;
          }

          if (rect.height < minHit - 1 || rect.width < minHit - 1) {
            // exception: pagination numbers or sub-controls with hit target
            const idOrClass = el.id ? `#${el.id}` : el.className ? `.${el.className.split(' ')[0]}` : el.tagName.toLowerCase();
            issues.push({
              rule: 'touch-target',
              route: routePath,
              width,
              selector: idOrClass,
              message: `Interactive target smaller than ${minHit}px (${Math.round(rect.width)}x${Math.round(rect.height)}px)`,
            });
          }
        }

        // Check 5: Wordmark color (must be entirely ink, no colored span or accent)
        const wordmarks = document.querySelectorAll('[class*="brand"], [class*="wordmark"], [class*="wm"]');
        for (const wm of wordmarks) {
          const spans = wm.querySelectorAll('span');
          if (spans.length > 1) {
            const colors = new Set();
            for (const sp of spans) {
              colors.add(window.getComputedStyle(sp).color);
            }
            if (colors.size > 1) {
              issues.push({
                rule: 'wordmark-ink',
                route: routePath,
                width,
                selector: wm.className,
                message: 'Wordmark has more than one text color (must be entirely ink)',
              });
            }
          }
        }

        // Check 6: Label and control alignment (must share left edge)
        const fields = document.querySelectorAll('.field, [class*="fieldGroup"], [class*="group"]');
        for (const field of fields) {
          const label = field.querySelector('label');
          const control = field.querySelector('input, select, textarea, [class*="ctl"], [class*="input"]');
          if (label && control && label.offsetParent && control.offsetParent) {
            const lRect = label.getBoundingClientRect();
            const cRect = control.getBoundingClientRect();
            if (Math.abs(lRect.left - cRect.left) > 4) {
              issues.push({
                rule: 'left-align',
                route: routePath,
                width,
                selector: label.getAttribute('for') || label.textContent.slice(0, 15),
                message: `Label and control do not share left edge (diff: ${Math.round(Math.abs(lRect.left - cRect.left))}px)`,
              });
            }
          }
        }

        // Check 7: Two stacked sibling blocks closer than 8px
        const parents = document.querySelectorAll('main, section, form');
        for (const parent of parents) {
          const stackedSiblings = Array.from(parent.children).filter(c => c.offsetParent !== null && c.getAttribute('aria-hidden') !== 'true');
          for (let i = 0; i < stackedSiblings.length - 1; i++) {
            const a = stackedSiblings[i];
            const b = stackedSiblings[i + 1];

            // Full-bleed sections or bands touch adjacent containers by design
            const aClass = (a.className || '').toString();
            const bClass = (b.className || '').toString();
            if (a.tagName === 'SECTION' || b.tagName === 'SECTION' || aClass.includes('band') || bClass.includes('band') || aClass.includes('hero') || bClass.includes('hero')) {
              continue;
            }

            const aRect = a.getBoundingClientRect();
            const bRect = b.getBoundingClientRect();

            // Stacked vertically if b is below a
            if (bRect.top >= aRect.bottom - 1 && Math.abs(aRect.left - bRect.left) < 50) {
              const gap = bRect.top - aRect.bottom;
              if (gap < 7.5 && aRect.height > 10 && bRect.height > 10) {
                issues.push({
                  rule: 'stacked-gap',
                  route: routePath,
                  width,
                  selector: `${a.tagName.toLowerCase()} + ${b.tagName.toLowerCase()}`,
                  message: `Stacked blocks have gap smaller than 8px (${Math.round(gap)}px)`,
                });
              }
            }
          }
        }

        // Check 8: Sibling overlap (boxes overlapping)
        const forms = document.querySelectorAll('form, .auth2, [class*="card"]');
        for (const f of forms) {
          const children = Array.from(f.children).filter(c => c.offsetParent !== null && c.getAttribute('aria-hidden') !== 'true');
          for (let i = 0; i < children.length - 1; i++) {
            const a = children[i];
            const b = children[i + 1];
            const aR = a.getBoundingClientRect();
            const bR = b.getBoundingClientRect();
            // check if b overlaps into a vertically
            if (bR.top < aR.bottom - 2 && bR.bottom > aR.top && bR.left < aR.right && bR.right > aR.left) {
              issues.push({
                rule: 'overlap',
                route: routePath,
                width,
                selector: `${a.className || a.tagName} overlaps ${b.className || b.tagName}`,
                message: `Sibling elements overlap by ${Math.round(aR.bottom - bR.top)}px`,
              });
            }
          }
        }

        // Check 9: Container insets
        const containers = document.querySelectorAll('[class*="card"], [class*="well"], [class*="banner"]');
        for (const c of containers) {
          if (c.offsetParent === null) continue;
          const style = window.getComputedStyle(c);
          const pLeft = parseFloat(style.paddingLeft);
          const pTop = parseFloat(style.paddingTop);
          const pRight = parseFloat(style.paddingRight);
          const pBottom = parseFloat(style.paddingBottom);

          // Card or well with border/fill must have at least 16px inset
          if (style.borderWidth !== '0px' || (style.backgroundColor && style.backgroundColor !== 'rgba(0, 0, 0, 0)')) {
            const minInset = 16;
            if (pLeft < minInset || pRight < minInset || pTop < minInset || pBottom < minInset) {
              issues.push({
                rule: 'min-inset',
                route: routePath,
                width,
                selector: c.className.split(' ')[0] || c.tagName,
                message: `Container padding less than minimum 16px inset (T:${Math.round(pTop)} R:${Math.round(pRight)} B:${Math.round(pBottom)} L:${Math.round(pLeft)})`,
              });
            }
          }
        }

        // Check 10: Heading sizes outside scale
        const headings = document.querySelectorAll('h1, h2, h3');
        const allowedSizes = [13, 14, 16, 19, 23, 28, 30, 34, 40, 44, 48, 56, 60, 64, 68, 84, 128];
        for (const h of headings) {
          if (h.offsetParent === null) continue;
          const fsPx = parseFloat(window.getComputedStyle(h).fontSize);
          // Allow clamp display heading on hero/landing (§5: 40px to 68px)
          const isDisplayH1 = h.tagName === 'H1' && fsPx >= 35 && fsPx <= 69;
          const matched = isDisplayH1 || allowedSizes.some(s => Math.abs(fsPx - s) <= 2.5);
          if (!matched) {
            issues.push({
              rule: 'heading-scale',
              route: routePath,
              width,
              selector: `${h.tagName.toLowerCase()} (${h.textContent.slice(0, 20)})`,
              message: `Heading font-size (${Math.round(fsPx)}px) is outside the design type scale`,
            });
          }
        }

        return issues;
      }, {
        routePath: route.path,
        width: vp.width,
        isTouch: vp.width < 1024,
      });

      violations.push(...routeViolations);
      await context.close();
    }
  }

  await browser.close();

  // Print results
  console.log(`\n======================================================`);
  console.log(`📊 check:layout Results: ${violations.length} total violations found across ${ROUTES.length} routes.`);
  console.log(`======================================================\n`);

  // Group by rule
  const groupedByRule = {};
  for (const v of violations) {
    if (!groupedByRule[v.rule]) groupedByRule[v.rule] = [];
    groupedByRule[v.rule].push(v);
  }

  for (const [rule, list] of Object.entries(groupedByRule)) {
    console.log(`  Rule: ${rule.padEnd(20)} ${list.length} violations`);
  }

  // Write to .work/DESIGN_DEFECTS.md
  const defectsPath = path.resolve(WORK_DIR, 'DESIGN_DEFECTS.md');
  let md = `# EventOS Design & Layout Defects (Gate A Baseline)\n\n`;
  md += `Generated: ${new Date().toISOString()}\n`;
  md += `Total routes audited: ${ROUTES.length}\n`;
  md += `Viewports: 390px, 768px, 1280px\n`;
  md += `Total violations measured: **${violations.length}**\n\n`;

  md += `## Violations Summary by Root Cause\n\n`;
  md += `| Root Cause / Rule | Violation Count | Description |\n`;
  md += `|---|---|---|\n`;
  md += `| **auth-split-height** | ${groupedByRule['auth-split-height']?.length || 0} | Split auth layout missing or not filling 100vh on desktop (§7.1) |\n`;
  md += `| **chrome-missing** | ${groupedByRule['chrome-missing']?.length || 0} | Screen lacks top bar (<header>) or footer (<footer>) (§6.1) |\n`;
  md += `| **touch-target** | ${groupedByRule['touch-target']?.length || 0} | Interactive target smaller than 44px (touch) or 40px (desktop) (§6.1) |\n`;
  md += `| **min-inset** | ${groupedByRule['min-inset']?.length || 0} | Container content closer than 16px to container edge (§6.1) |\n`;
  md += `| **stacked-gap** | ${groupedByRule['stacked-gap']?.length || 0} | Vertically stacked blocks with less than 8px gap (§6.1) |\n`;
  md += `| **overlap** | ${groupedByRule['overlap']?.length || 0} | Sibling element layout boxes overlap (§6.1) |\n`;
  md += `| **text-clip** | ${groupedByRule['text-clip']?.length || 0} | Horizontal document overflow or clipped text (§6.1) |\n`;
  md += `| **left-align** | ${groupedByRule['left-align']?.length || 0} | Form label and input do not share left edge (§6.1) |\n`;
  md += `| **heading-scale** | ${groupedByRule['heading-scale']?.length || 0} | Heading font-size not in type scale (§6.1, §4) |\n`;
  md += `| **wordmark-ink** | ${groupedByRule['wordmark-ink']?.length || 0} | Wordmark has multi-colored text instead of solid ink (§7.1, §8.1) |\n\n`;

  md += `## Detailed Defects by Route\n\n`;

  // Group by route
  const byRoute = {};
  for (const v of violations) {
    if (!byRoute[v.route]) byRoute[v.route] = [];
    byRoute[v.route].push(v);
  }

  for (const [route, list] of Object.entries(byRoute)) {
    md += `### \`${route}\` (${list.length} violations)\n\n`;
    for (const item of list) {
      md += `- **[${item.rule}]** (${item.width}px) \`${item.selector}\`: ${item.message}\n`;
    }
    md += `\n`;
  }

  fs.writeFileSync(defectsPath, md, 'utf8');
  console.log(`\n📝 Defects written to ${defectsPath}`);

  if (violations.length > 0 && !isReportOnly) {
    console.error(`\n❌ check:layout FAILED with ${violations.length} violations.`);
    process.exit(1);
  } else {
    console.log(`\n✅ check:layout complete.`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runLayoutChecks().catch((err) => {
    console.error('Fatal check:layout error:', err);
    process.exit(1);
  });
}
