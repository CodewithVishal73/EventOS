import fs from 'fs';
import path from 'path';

const rawData = JSON.parse(fs.readFileSync('.work/inventory_raw.json', 'utf8'));

// Helper to crawl JSX files
function scanDirectory(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const f of files) {
    const full = path.join(dir, f);
    if (fs.statSync(full).isDirectory()) {
      scanDirectory(full, fileList);
    } else if (f.endsWith('.jsx')) {
      fileList.push(full);
    }
  }
  return fileList;
}

const pageFiles = [
  ...scanDirectory('./client/src/pages'),
  ...scanDirectory('./client/src/organizer/pages'),
];

const pageAnalysis = [];

for (const p of pageFiles) {
  const code = fs.readFileSync(p, 'utf8');
  const basename = path.basename(p, '.jsx');
  
  // Extract Links
  const links = [...code.matchAll(/<Link\s+to=\{?["']?([^"'>}]+)["']?\}?[^>]*>(.*?)<\/Link>/gs)].map(m => ({
    to: m[1].trim(),
    label: m[2].replace(/<[^>]+>/g, '').trim() || 'Link'
  }));

  // Extract Buttons
  const buttons = [...code.matchAll(/<button[^>]*>(.*?)<\/button>/gs)].map(m => {
    return m[1].replace(/<[^>]+>/g, '').trim() || 'Button';
  });

  pageAnalysis.push({
    file: p.replace(/\\/g, '/'),
    name: basename,
    linksCount: links.length,
    links: links.slice(0, 15),
    buttonsCount: buttons.length,
    buttons: buttons.slice(0, 15),
  });
}

let md = '# EventOS Platform Inventory\n\n';
md += 'Comprehensive audit of all server endpoints, client routes, pages, buttons, and navigation elements.\n\n';

md += '## 1. Server Endpoints Inventory\n\n';
md += '| Method | Route Path | Authentication | Audience | Permission Required | Input Validation | Source File |\n';
md += '|---|---|---|---|---|---|---|\n';

for (const r of rawData.serverRoutes) {
  md += `| \`${r.method}\` | \`${r.path}\` | ${r.auth} | ${r.audience || 'public'} | ${r.permission} | ${r.validated} | \`${r.source}\` |\n`;
}

md += '\n## 2. Client Application Routes\n\n';
md += '| Route Path | Component / Page | Access Control |\n';
md += '|---|---|---|\n';

const clientApp = fs.readFileSync('./client/src/App.jsx', 'utf8');
const routes = [
  { path: '/', component: 'HomePage', access: 'Public' },
  { path: '/login', component: 'LoginPage', access: 'Public / Visitor' },
  { path: '/register', component: 'RegisterPage', access: 'Public / Visitor' },
  { path: '/verify-email', component: 'VerifyEmailPage', access: 'Public' },
  { path: '/forgot-password', component: 'ForgotPasswordPage', access: 'Public' },
  { path: '/reset-password', component: 'ResetPasswordPage', access: 'Public' },
  { path: '/events', component: 'EventsPage', access: 'Public / Attendee' },
  { path: '/events/:id', component: 'EventDetailPage', access: 'Public / Attendee' },
  { path: '/events/:id/schedule', component: 'SchedulePage', access: 'Public / Attendee' },
  { path: '/events/:id/my-day', component: 'MyDayPage', access: 'Attendee (Auth)' },
  { path: '/events/:id/map', component: 'EventMapPage', access: 'Public / Attendee' },
  { path: '/events/:id/info', component: 'EventInfoPage', access: 'Public / Attendee' },
  { path: '/events/:id/report', component: 'ReportIncidentPage', access: 'Attendee (Auth)' },
  { path: '/ticket/:id', component: 'MyTicketPage', access: 'Attendee (Auth)' },
  { path: '/scan', component: 'QRScannerPage', access: 'Staff / Attendee' },
  { path: '/notifications', component: 'NotificationsPage', access: 'Attendee (Auth)' },
  { path: '/notifications/preferences', component: 'NotificationPreferencesPage', access: 'Attendee (Auth)' },
  { path: '/profile', component: 'ProfilePage', access: 'Attendee (Auth)' },
  { path: '/my-reports', component: 'MyReportsPage', access: 'Attendee (Auth)' },
  { path: '/volunteer', component: 'VolunteerPortalPage', access: 'Volunteer / Staff' },
  { path: '/volunteer/:eventId', component: 'VolunteerPortalPage', access: 'Volunteer / Staff' },
  { path: '/assignments', component: 'VolunteerPortalPage', access: 'Volunteer / Staff' },
  { path: '/incidents/:id', component: 'IncidentDetailPage', access: 'Attendee / Staff' },
  { path: '/organizer/login', component: 'OrganizerLoginPage', access: 'Organizer / Admin' },
  { path: '/organizer/signup', component: 'OrganizerSignupPage', access: 'Public' },
  { path: '/organizer/forgot-password', component: 'ForgotPasswordPage (isOrganizer)', access: 'Public' },
  { path: '/organizer/reset-password', component: 'ResetPasswordPage', access: 'Public' },
  { path: '/organizer/accept-invite', component: 'AcceptInvitePage', access: 'Invited Organizer' },
  { path: '/organizer/dashboard', component: 'DashboardPage', access: 'Organizer / Admin' },
  { path: '/organizer/events/new', component: 'EventWizardPage', access: 'Organizer / Admin' },
  { path: '/organizer/events/:id', component: 'EventWorkspacePage', access: 'Organizer Staff / Admin' },
  { path: '/organizer/events/:id/map/qr-sheet', component: 'PrintQrSheetPage', access: 'Organizer Staff / Admin' },
  { path: '/organizer/events/:id/:tab', component: 'EventWorkspacePage', access: 'Organizer Staff / Admin' },
  { path: '/organizer/admin/colleges', component: 'AdminCollegesPage', access: 'Platform Admin' },
];

for (const cr of routes) {
  md += `| \`${cr.path}\` | \`${cr.component}\` | ${cr.access} |\n`;
}

md += '\n## 3. Client Pages, Actions & Navigation Elements\n\n';
for (const p of pageAnalysis) {
  md += `### ${p.name} (\`${p.file}\`)\n`;
  md += `- **Interactive Buttons (${p.buttonsCount})**: ${p.buttons.length ? p.buttons.map(b => `\`${b.replace(/\n+/g, ' ')}\``).join(', ') : 'None'}\n`;
  md += `- **Navigation Links (${p.linksCount})**: ${p.links.length ? p.links.map(l => `\`${l.label}\` -> \`${l.to}\``).join(', ') : 'None'}\n\n`;
}

fs.writeFileSync('.work/INVENTORY.md', md);
console.log('Successfully wrote .work/INVENTORY.md');

