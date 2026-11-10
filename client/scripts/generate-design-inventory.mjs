import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');
const CLIENT_SRC = path.resolve(ROOT, 'client/src');
const OUT_FILE = path.resolve(ROOT, '.work/DESIGN_INVENTORY.md');

function scanDir(dir, filter = (f) => true) {
  let results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && entry.name !== '__tests__' && entry.name !== 'dist') {
        results = results.concat(scanDir(full, filter));
      }
    } else if (filter(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

const allSrcFiles = scanDir(CLIENT_SRC, (f) => f.endsWith('.jsx') || f.endsWith('.js') || f.endsWith('.css'));

// Logic classifications per design system rules
function classifyFile(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  if (
    norm.includes('/context/') ||
    norm.includes('/hooks/') ||
    norm.includes('/lib/') ||
    norm.includes('api.js') ||
    norm.includes('db.js') ||
    norm.includes('push.js') ||
    norm.includes('verify.js') ||
    norm.endsWith('main.jsx')
  ) {
    return { type: 'Logic', reason: 'Context / Hook / API Client / State / Service Worker / Core logic' };
  }
  if (norm.endsWith('App.jsx')) {
    return { type: 'Mixed (Guards & Router / Presentational Shell)', reason: 'Defines routes and ProtectedRoute guard. Presentational elements can be extracted.' };
  }
  if (norm.endsWith('.css')) {
    return { type: 'Styling', reason: 'Stylesheet' };
  }
  return { type: 'Presentational / Page', reason: 'User-facing JSX markup and presentational layout' };
}

let md = '# EventOS Complete Frontend Design Inventory\n\n';
md += '> Comprehensive inventory of all routes, pages, components, forms, buttons, states, and payment screens.\n';
md += '> Prepared for Gate 0 recon to establish strict boundaries between logic and presentation.\n\n';

md += '## 1. Architectural File Classification (Logic vs Presentational)\n\n';
md += '| File Path | Classification | Category / Boundary Rule |\n';
md += '|---|---|---|\n';

for (const file of allSrcFiles) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const cls = classifyFile(rel);
  md += `| \`${rel}\` | **${cls.type}** | ${cls.reason} |\n`;
}

// 2. Routes & Pages Inventory
md += '\n## 2. Routes and Pages Inventory\n\n';
md += '| Route Path | Page Component | Access / Audience | Classification | Core Visual Elements |\n';
md += '|---|---|---|---|---|\n';

const routesData = [
  { path: '/', file: 'client/src/pages/HomePage.jsx', access: 'Public', visual: 'Wordmark, navigation, hero, upcoming events list, public footer' },
  { path: '/events', file: 'client/src/pages/EventsPage.jsx', access: 'Public / Attendee', visual: 'Event discovery, month/category filters, search, event listing rows' },
  { path: '/events/:id', file: 'client/src/pages/EventDetailPage.jsx', access: 'Public / Attendee', visual: 'Date header, agenda schedule, venue details, registration CTA' },
  { path: '/events/:id/schedule', file: 'client/src/pages/SchedulePage.jsx', access: 'Public / Attendee', visual: 'Timeline / agenda board, session items, happening now indicator' },
  { path: '/events/:id/my-day', file: 'client/src/pages/attendee/MyDayPage.jsx', access: 'Attendee (Auth)', visual: 'Personal itinerary, booked sessions, live agenda tracking' },
  { path: '/events/:id/map', file: 'client/src/pages/EventMapPage.jsx', access: 'Public / Attendee', visual: 'Campus schematic map, venue zones, walkway graph guidance' },
  { path: '/events/:id/info', file: 'client/src/pages/EventInfoPage.jsx', access: 'Public / Attendee', visual: 'FAQs, organizer announcements, emergency contact contacts' },
  { path: '/events/:id/report', file: 'client/src/pages/ReportIncidentPage.jsx', access: 'Attendee (Auth)', visual: 'Incident reporting form, category select, description' },
  { path: '/events/:id/pack', file: 'client/src/pages/EventPackPage.jsx', access: 'Attendee (Auth)', visual: 'Offline event pack download, cached agenda & credentials' },
  { path: '/my-tickets', file: 'client/src/pages/MyTicketPage.jsx', access: 'Attendee (Auth)', visual: 'Notched pass ticket, QR code tile, admission status pill' },
  { path: '/profile', file: 'client/src/pages/ProfilePage.jsx', access: 'Attendee (Auth)', visual: 'Attendee profile, personal details, college affiliation' },
  { path: '/notifications', file: 'client/src/pages/attendee/NotificationsPage.jsx', access: 'Attendee (Auth)', visual: 'Notification list, unread indicators, mark as read' },
  { path: '/notifications/preferences', file: 'client/src/pages/attendee/NotificationPreferencesPage.jsx', access: 'Attendee (Auth)', visual: 'Push/email preferences, quiet hours settings' },
  { path: '/scan', file: 'client/src/pages/QRScannerPage.jsx', access: 'Volunteer / Staff', visual: 'Camera QR viewfinder, admission confirmation banner' },
  { path: '/report-incident', file: 'client/src/pages/ReportIncidentPage.jsx', access: 'Attendee (Auth)', visual: 'Global incident reporting form' },
  { path: '/my-reports', file: 'client/src/pages/MyReportsPage.jsx', access: 'Attendee (Auth)', visual: 'List of submitted incidents, status badges' },
  { path: '/volunteer', file: 'client/src/pages/VolunteerPortalPage.jsx', access: 'Volunteer (Auth)', visual: 'Assigned zones, task roster, incident dispatch feed' },
  { path: '/volunteer/:eventId', file: 'client/src/pages/VolunteerPortalPage.jsx', access: 'Volunteer (Auth)', visual: 'Event-scoped volunteer dashboard' },
  { path: '/assignments', file: 'client/src/pages/VolunteerPortalPage.jsx', access: 'Volunteer (Auth)', visual: 'Volunteer task assignments' },
  { path: '/incidents/:id', file: 'client/src/pages/IncidentDetailPage.jsx', access: 'Attendee / Staff', visual: 'Incident thread, triage status, resolution note' },
  { path: '/login', file: 'client/src/pages/LoginPage.jsx', access: 'Public (Visitor)', visual: 'Single column auth form, email, password, Google OAuth' },
  { path: '/register', file: 'client/src/pages/RegisterPage.jsx', access: 'Public (Visitor)', visual: 'Single column attendee signup, name, email, password' },
  { path: '/verify-email', file: 'client/src/pages/VerifyEmailPage.jsx', access: 'Public', visual: 'Email token verification state, retry action' },
  { path: '/forgot-password', file: 'client/src/pages/ForgotPasswordPage.jsx', access: 'Public', visual: 'Password recovery request, email field' },
  { path: '/reset-password', file: 'client/src/pages/ResetPasswordPage.jsx', access: 'Public', visual: 'New password entry, confirmation' },
  { path: '/organizer/login', file: 'client/src/pages/organizer/OrganizerLoginPage.jsx', access: 'Organizer / Admin', visual: 'Organizer portal sign-in, institutional email field' },
  { path: '/organizer/signup', file: 'client/src/pages/organizer/OrganizerSignupPage.jsx', access: 'Public', visual: 'Organizer onboarding, organization name, college domain' },
  { path: '/organizer/forgot-password', file: 'client/src/pages/ForgotPasswordPage.jsx', access: 'Public', visual: 'Organizer password reset request' },
  { path: '/organizer/reset-password', file: 'client/src/pages/ResetPasswordPage.jsx', access: 'Public', visual: 'Organizer password reset confirmation' },
  { path: '/organizer/accept-invite', file: 'client/src/pages/organizer/AcceptInvitePage.jsx', access: 'Invited Staff', visual: 'Invitation token acceptance, staff role confirmation' },
  { path: '/organizer/dashboard', file: 'client/src/organizer/pages/DashboardPage.jsx', access: 'Organizer / Admin', visual: 'Event list, quick actions, draft / published statuses' },
  { path: '/organizer/events/new', file: 'client/src/organizer/pages/wizard/EventWizardPage.jsx', access: 'Organizer / Admin', visual: 'Multi-step event setup, details, ticketing, schedule' },
  { path: '/organizer/events/:id', file: 'client/src/organizer/pages/workspace/EventWorkspacePage.jsx', access: 'Organizer Staff', visual: 'Workspace navigation, tabs for overview, registrations, ops' },
  { path: '/organizer/events/:id/map/qr-sheet', file: 'client/src/pages/organizer/PrintQrSheetPage.jsx', access: 'Organizer Staff', visual: 'Printable QR code sheets for venue checkpoints' },
  { path: '/organizer/admin/colleges', file: 'client/src/pages/organizer/AdminCollegesPage.jsx', access: 'Master Admin', visual: 'College verification table, domain mappings' },
  { path: '/organizer/admin/settings', file: 'client/src/pages/organizer/MasterAdminSettingsPage.jsx', access: 'Master Admin', visual: 'Platform SMTP, payment keys, system toggles' },
  { path: '/organizer/admin/smtp', file: 'client/src/pages/organizer/MasterAdminSettingsPage.jsx', access: 'Master Admin', visual: 'SMTP delivery config' },
];

for (const r of routesData) {
  md += `| \`${r.path}\` | \`${r.file}\` | ${r.access} | Presentational Page | ${r.visual} |\n`;
}

// 3. Components Inventory
md += '\n## 3. UI Component Inventory\n\n';
md += '| Component | File Path | Type | Presentational Target |\n';
md += '|---|---|---|---|\n';

const compFiles = scanDir(path.resolve(CLIENT_SRC, 'components'), (f) => f.endsWith('.jsx'));
const orgCompFiles = scanDir(path.resolve(CLIENT_SRC, 'organizer/components'), (f) => f.endsWith('.jsx'));

for (const cf of [...compFiles, ...orgCompFiles]) {
  const rel = path.relative(ROOT, cf).replace(/\\/g, '/');
  const name = path.basename(cf, '.jsx');
  md += `| \`<${name} />\` | \`${rel}\` | Presentational Component | Restyle to Front Desk specs |\n`;
}

// 4. Forms and Buttons Inventory
md += '\n## 4. Forms, Input Fields, and Buttons\n\n';
md += '| Screen / Component | Form / Action | Fields | Buttons / Submits |\n';
md += '|---|---|---|---|\n';
md += '| `LoginPage` | Attendee Sign In | `email`, `password` | "Sign in", "Continue with Google" |\n';
md += '| `RegisterPage` | Attendee Sign Up | `name`, `email`, `password` | "Create account", "Sign in instead" |\n';
md += '| `OrganizerLoginPage` | Organizer Sign In | `email`, `password` | "Sign in to Organizer Portal" |\n';
md += '| `OrganizerSignupPage` | Organizer Registration | `name`, `email`, `password`, `organization` | "Register as Organizer" |\n';
md += '| `ForgotPasswordPage` | Password Recovery | `email` | "Send reset link" |\n';
md += '| `ResetPasswordPage` | Set New Password | `password`, `confirmPassword` | "Reset password" |\n';
md += '| `EventDetailPage` | Registration / Ticket Order | Custom questions (if any) | "Register", "Join Waitlist", "View Ticket" |\n';
md += '| `ReportIncidentPage` | Incident Report | `category`, `description`, `location` | "Submit report", "Cancel" |\n';
md += '| `EventWizardPage` | Event Creation | `title`, `description`, `venue`, `startDate`, `endDate`, `price` | "Next", "Back", "Publish event", "Save draft" |\n';
md += '| `TabRegistrations` | Attendee Roster | Search input, filter select | "Export CSV", "Check-in", "Cancel registration" |\n';
md += '| `TabOperations` | Incident & Volunteer Dispatch | Incident filter, assignment select | "Resolve", "Assign volunteer", "Escalate" |\n';
md += '| `MasterAdminSettingsPage` | System Configuration | SMTP host, port, user, pass, Stripe keys | "Save SMTP", "Save Stripe config" |\n';

// 5. Payment Screens and Flows
md += '\n## 5. Payment Screens and Integration Points\n\n';
md += '| Screen | Flow | Payment Elements | Safety Rule |\n';
md += '|---|---|---|---|\n';
md += '| `EventDetailPage` | Paid Event Registration | Stripe payment intent initiation, amount display | Style around provider element. Never log or alter keys. |\n';
md += '| `MasterAdminSettingsPage` | Platform Stripe Credentials | Public key, Secret key, Webhook secret inputs | Form fields preserved. Masked in UI. Test mode only. |\n';
md += '| `TabRegistrations` | Order & Payment Status | `paymentStatus` pill (`paid`, `pending`, `refunded`, `failed`) | Read-only presentation. Uses standard state pills. |\n';

// 6. UI States (Loading, Empty, Error, Full)
md += '\n## 6. Four States Matrix per Dynamic Region\n\n';
md += '| Feature / Region | Loading State | Empty State | Error State | Full / Populated State |\n';
md += '|---|---|---|---|---|\n';
md += '| Event Discovery (`EventsPage`) | Static skeleton rows | Empty Ticket (`assets/empty-ticket.svg`) with "No events yet" | Error well with "Retry" action | Ruled list with month dividers and date numerals |\n';
md += '| Event Detail (`EventDetailPage`) | Skeleton date header & body | "Event not found" state | Error banner with reload action | Date header (8.3), facts list, sticky registration well, agenda board |\n';
md += '| My Tickets (`MyTicketPage`) | Skeleton ticket | Empty Ticket with "No tickets yet" | Error state with retry | Notched ink ticket (8.2) with QR tile and code |\n';
md += '| Organizer Dashboard (`DashboardPage`) | Skeleton cards/rows | Empty ticket with "Create your first event" CTA | Error state with retry | Ruled list of organizer events with status pills |\n';
md += '| Organizer Check-in (`TabRegistrations` / Scanner) | Skeleton table | "No registrants found" | "Failed to process check-in" error | Real-time checked-in counts, search field, check-in result well |\n';

fs.writeFileSync(OUT_FILE, md, 'utf8');
console.log(`✅ Generated ${OUT_FILE}`);

