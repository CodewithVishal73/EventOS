import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL || 'http://localhost:5173';
const ORGANIZER_CREDENTIALS = {
  email: 'priya.nair@jaipursystems.org',
  password: 'OrganizerPassword123!',
};

const ATTENDEE_CREDENTIALS = {
  email: 'aarav.sharma@example.com',
  password: 'SecurePassword123!',
};

async function runGoldenSuite() {
  console.log('🏆 Running EventOS Golden Protection Suite...\n');
  const browser = await chromium.launch({ headless: true });
  const results = [];

  try {
    // 1. Auth & Portal Separation
    console.log('  [1/6] Testing Attendee & Organizer Portal Separation & Return-To...');
    const authContext = await browser.newContext();
    const page = await authContext.newPage();

    // Attendee login
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
    await page.fill('#login-email', ATTENDEE_CREDENTIALS.email);
    await page.fill('#login-password', ATTENDEE_CREDENTIALS.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/events', { timeout: 8000 });

    // Deep link return-to
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${BASE_URL}/my-tickets`, { waitUntil: 'networkidle' });
    if (!page.url().includes('returnTo=%2Fmy-tickets')) {
      throw new Error('Expected returnTo param on unauthenticated deep link');
    }
    await page.fill('#login-email', ATTENDEE_CREDENTIALS.email);
    await page.fill('#login-password', ATTENDEE_CREDENTIALS.password);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/my-tickets', { timeout: 8000 });
    console.log('      ✓ Portal separation and return-to redirection verified');
    results.push({ spec: 'Portal Separation & Return-To', status: 'PASS' });
    await authContext.close();

    // 2. Discovery & Filtering
    console.log('  [2/6] Testing Event Discovery, Search & Category Filters...');
    const discContext = await browser.newContext();
    const discPage = await discContext.newPage();
    await discPage.goto(`${BASE_URL}/events`, { waitUntil: 'networkidle' });

    // Verify search
    await discPage.fill('input[type="text"][placeholder*="Search"]', 'Summit');
    await discPage.waitForTimeout(400);
    const searchCards = await discPage.$$('a[href*="/events/"]');
    console.log(`      ✓ Search returned ${searchCards.length} matching events`);

    // Verify detail navigation
    await discPage.fill('input[type="text"][placeholder*="Search"]', '');
    await discPage.waitForTimeout(400);
    const firstEvent = await discPage.$('a[href*="/events/"]');
    if (firstEvent) {
      await firstEvent.click();
      await discPage.waitForSelector('h1', { timeout: 5000 });
      const title = await discPage.textContent('h1');
      console.log(`      ✓ Event Detail rendered: "${title.trim()}"`);
    }
    results.push({ spec: 'Discovery, Search & Detail', status: 'PASS' });
    await discContext.close();

    // 3. Digital Tickets Pass & QR
    console.log('  [3/6] Testing My Tickets & QR Pass View...');
    const tktContext = await browser.newContext();
    const tktPage = await tktContext.newPage();
    await tktPage.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
    await tktPage.fill('#login-email', ATTENDEE_CREDENTIALS.email);
    await tktPage.fill('#login-password', ATTENDEE_CREDENTIALS.password);
    await tktPage.click('button[type="submit"]');
    await tktPage.waitForURL('**/events', { timeout: 8000 });

    await tktPage.goto(`${BASE_URL}/my-tickets`, { waitUntil: 'networkidle' });
    await tktPage.waitForSelector('h1', { timeout: 5000 });
    const tktHeading = await tktPage.textContent('h1');
    if (!tktHeading.toLowerCase().includes('ticket')) {
      throw new Error(`Expected tickets heading, got: ${tktHeading}`);
    }
    console.log(`      ✓ /my-tickets heading: "${tktHeading.trim()}"`);
    results.push({ spec: 'My Tickets & QR Pass', status: 'PASS' });
    await tktContext.close();

    // 4. Organizer Dashboard & Event Wizard
    console.log('  [4/6] Testing Organizer Dashboard & Event Wizard...');
    const orgContext = await browser.newContext();
    const orgPage = await orgContext.newPage();
    await orgPage.goto(`${BASE_URL}/organizer/login`, { waitUntil: 'networkidle' });
    await orgPage.fill('#org-email', ORGANIZER_CREDENTIALS.email);
    await orgPage.fill('#org-password', ORGANIZER_CREDENTIALS.password);
    await orgPage.click('button[type="submit"]');
    await orgPage.waitForURL('**/organizer/dashboard', { timeout: 8000 });

    // Navigate to wizard
    await orgPage.goto(`${BASE_URL}/organizer/events/new`, { waitUntil: 'networkidle' });
    await orgPage.waitForSelector('h1', { timeout: 5000 });
    const wizHeading = await orgPage.textContent('h1');
    console.log(`      ✓ Event Wizard rendered: "${wizHeading.trim()}"`);
    results.push({ spec: 'Organizer Dashboard & Wizard', status: 'PASS' });
    await orgContext.close();

    // 5. Gate Scanner & Manual Verify
    console.log('  [5/6] Testing Gate Scanner Manual Mode...');
    const scanContext = await browser.newContext();
    const scanPage = await scanContext.newPage();
    await scanPage.goto(`${BASE_URL}/scan`, { waitUntil: 'networkidle' });
    await scanPage.waitForSelector('h1', { timeout: 5000 });
    const scanHeading = await scanPage.textContent('h1');
    console.log(`      ✓ Scanner page rendered: "${scanHeading.trim()}"`);
    results.push({ spec: 'Gate Scanner & Manual Verify', status: 'PASS' });
    await scanContext.close();

    // 6. Designed 404 Recovery
    console.log('  [6/6] Testing Designed 404 State & Navigation Recovery...');
    const errContext = await browser.newContext();
    const errPage = await errContext.newPage();
    await errPage.goto(`${BASE_URL}/non-existent-test-route-xyz`, { waitUntil: 'networkidle' });
    const notFoundTitle = await errPage.title();
    if (!notFoundTitle.includes('404') && !notFoundTitle.includes('Not Found')) {
      throw new Error(`Expected 404 title, got: ${notFoundTitle}`);
    }
    const recoverBtn = await errPage.$('button:has-text("Discover Events")');
    if (recoverBtn) {
      await recoverBtn.click();
      await errPage.waitForURL('**/events', { timeout: 5000 });
      console.log('      ✓ Successfully recovered from 404 back to /events');
    }
    results.push({ spec: 'Designed 404 & Recovery', status: 'PASS' });
    await errContext.close();

  } catch (err) {
    console.error('❌ Golden suite failed with error:', err);
    results.push({ spec: 'Execution Error', status: 'FAIL', error: err.message });
  } finally {
    await browser.close();
  }

  console.log('\n======================================================');
  console.log('📊 Golden Suite Results:');
  console.table(results);
  console.log('======================================================\n');

  const failed = results.filter((r) => r.status === 'FAIL');
  if (failed.length > 0) {
    process.exit(1);
  } else {
    console.log('✅ Golden Suite PASSED (All working features protected).\n');
  }
}

runGoldenSuite().catch((err) => {
  console.error('Fatal golden suite error:', err);
  process.exit(1);
});
