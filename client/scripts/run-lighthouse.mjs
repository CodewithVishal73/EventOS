import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const BASE_URL = process.env.BASE_URL || 'http://localhost:5173';
const ROUTES = [
  { name: 'landing', url: `${BASE_URL}/` },
  { name: 'discover', url: `${BASE_URL}/events` },
  { name: 'event_detail', url: `${BASE_URL}/events/6af32258bfe0e9f0c0622bce` },
];

const REPORT_DIR = path.resolve('.work/lighthouse');
fs.mkdirSync(REPORT_DIR, { recursive: true });

console.log('⚡ Running Lighthouse audits on 3 core pages...\n');

const results = [];

for (const r of ROUTES) {
  const jsonPath = path.join(REPORT_DIR, `${r.name}.json`);
  console.log(`Auditing ${r.name} (${r.url})...`);
  try {
    execSync(
      `npx --yes lighthouse "${r.url}" --chrome-flags="--headless" --output=json --output-path="${jsonPath}" --only-categories=performance,accessibility,best-practices,seo`,
      { stdio: 'ignore', timeout: 60000 }
    );
    const report = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    const perf = Math.round((report.categories.performance?.score || 0) * 100);
    const a11y = Math.round((report.categories.accessibility?.score || 0) * 100);
    const bp = Math.round((report.categories['best-practices']?.score || 0) * 100);
    const seo = Math.round((report.categories.seo?.score || 0) * 100);

    console.log(`  ✓ ${r.name}: Performance ${perf} | Accessibility ${a11y} | Best Practices ${bp} | SEO ${seo}`);
    results.push({ name: r.name, perf, a11y, bp, seo });
  } catch (err) {
    console.warn(`  ⚠️ Could not audit ${r.name}:`, err.message);
  }
}

console.log('\n--- Lighthouse Results Summary ---');
console.table(results);

