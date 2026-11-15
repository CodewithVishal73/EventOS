import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(CLIENT_ROOT, '..');
const WORK_DIR = path.resolve(REPO_ROOT, '.work');
const COVERAGE_FILE = path.resolve(WORK_DIR, 'COVERAGE.md');

const VALID_TEMPLATES = [
  'landing-long',
  'discover-expressive',
  'event-long',
  'event-expressive',
  'auth-signin',
  'auth-organizer',
  'auth-signup',
  'settings',
  'checkout',
  'dashboard',
  'workspace',
  'table',
  'list-detail',
  'checkin',
  'tool',
  'ticket',
  'states',
  'header-menu',
  'components',
];

export async function runCoverageCheck() {
  console.log('📋 Running check:coverage...');
  if (!fs.existsSync(COVERAGE_FILE)) {
    console.error('❌ .work/COVERAGE.md not found!');
    process.exit(1);
  }

  const content = fs.readFileSync(COVERAGE_FILE, 'utf8');
  const lines = content.split('\n');
  const tableRows = lines.filter(l => l.trim().startsWith('|') && !l.includes('Route / Element') && !l.includes('---'));

  let total = 0;
  let verified = 0;
  let baseline = 0;
  const invalidTemplates = [];

  for (const row of tableRows) {
    const cols = row.split('|').map(c => c.trim()).filter(Boolean);
    if (cols.length >= 5) {
      total++;
      const num = cols[0];
      const route = cols[1];
      const role = cols[2];
      const template = cols[3].replace(/`/g, '');
      const status = cols[4].toLowerCase();

      if (!VALID_TEMPLATES.includes(template)) {
        invalidTemplates.push({ route, template });
      }

      if (status === 'verified') {
        verified++;
      } else if (status === 'baseline') {
        baseline++;
      }
    }
  }

  console.log(`\n📊 Coverage Summary:`);
  console.log(`  Total Screens Audited: ${total}`);
  console.log(`  Baseline Established:  ${baseline}`);
  console.log(`  Verified Restyled:     ${verified}`);
  const pct = total > 0 ? Math.round(((verified + baseline) / total) * 100) : 0;
  console.log(`  Audited Coverage:      ${pct}%\n`);

  if (invalidTemplates.length > 0) {
    console.error('❌ Found invalid template assignments not matching Section 10.1:');
    invalidTemplates.forEach(i => console.error(`  - ${i.route}: ${i.template}`));
    process.exit(1);
  }

  console.log('✅ check:coverage PASSED: All screens assigned to valid templates from Section 10.1.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runCoverageCheck().catch(err => {
    console.error(err);
    process.exit(1);
  });
}

