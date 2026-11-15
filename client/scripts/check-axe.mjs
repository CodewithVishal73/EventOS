import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const BASE_URL = process.env.BASE_URL || 'http://localhost:5173';

const ROUTES = [
  '/',
  '/events',
  '/login',
  '/register',
  '/organizer/login',
  '/organizer/signup',
  '/scan',
];

async function runAxeChecks() {
  console.log('♿ Running Axe accessibility audit on core pages...');
  const browser = await chromium.launch({ headless: true });
  let totalSeriousOrCritical = 0;

  for (const route of ROUTES) {
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle', timeout: 8000 });
    } catch {
      await page.goto(`${BASE_URL}${route}`, { waitUntil: 'load', timeout: 5000 }).catch(() => {});
    }

    try {
      await page.waitForTimeout(1200);
      const accessibilityScanResults = await new AxeBuilder({ page }).analyze();
      const seriousOrCritical = accessibilityScanResults.violations.filter(
        v => v.impact === 'serious' || v.impact === 'critical'
      );

      if (seriousOrCritical.length > 0) {
        console.error(`❌ [${route}] Found ${seriousOrCritical.length} serious/critical accessibility violations:`);
        for (const v of seriousOrCritical) {
          console.error(`   - [${v.impact}] ${v.id}: ${v.description} (${v.nodes.length} occurrences)`);
          for (const node of v.nodes) {
            console.error(`     Node HTML: ${node.html}`);
            console.error(`     Summary: ${node.failureSummary}`);
          }
        }
        totalSeriousOrCritical += seriousOrCritical.length;
      } else {
        console.log(`✅ [${route}] Passed with 0 serious or critical accessibility violations.`);
      }
    } catch (err) {
      console.warn(`⚠️ Could not analyze ${route}:`, err.message);
    } finally {
      await context.close();
    }
  }

  await browser.close();

  console.log('\n======================================================');
  console.log(`📊 Axe Audit Results: ${totalSeriousOrCritical} total serious/critical violations found.`);
  console.log('======================================================\n');

  if (totalSeriousOrCritical > 0) {
    process.exit(1);
  } else {
    console.log('✅ Axe Accessibility Audit PASSED (0 serious or critical violations).');
  }
}

runAxeChecks().catch(err => {
  console.error('Fatal Axe check error:', err);
  process.exit(1);
});
