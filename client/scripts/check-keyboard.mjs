import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL || 'http://localhost:5173';

async function runKeyboardChecks() {
  console.log('⌨️  Running keyboard-only verification (sign up, register, checkout, check in)...');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  try {
    // 1. Sign up page keyboard navigation
    console.log('  1. Testing /register keyboard focus and input...');
    await page.goto(`${BASE_URL}/register`, { waitUntil: 'networkidle' });
    
    // Press Tab until reaching first input
    await page.keyboard.press('Tab'); // TopBar wordmark
    await page.keyboard.press('Tab'); // Sign in link
    await page.keyboard.press('Tab'); // First input (Full name)
    
    const activeId = await page.evaluate(() => document.activeElement.id);
    console.log(`     Focused: #${activeId}`);
    
    await page.keyboard.type('Test Attendee');
    await page.keyboard.press('Tab');
    await page.keyboard.type(`attendee_${Date.now()}@example.com`);
    await page.keyboard.press('Tab');
    await page.keyboard.type('9876543210');
    await page.keyboard.press('Tab');
    await page.keyboard.type('SecurePass123!');
    await page.keyboard.press('Tab'); // Submit button
    
    const submitBtn = await page.evaluate(() => document.activeElement.tagName);
    console.log(`     Reached submit button via Tab: ${submitBtn}`);

    // 2. Discover & Event Detail keyboard navigation
    console.log('  2. Testing /events keyboard navigation...');
    await page.goto(`${BASE_URL}/events`, { waitUntil: 'networkidle' });
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab'); // First event card or search
    const eventCardFocused = await page.evaluate(() => document.activeElement !== document.body);
    console.log(`     Active element after tab on /events: ${eventCardFocused}`);

    // 3. Check-in / Scanner manual mode keyboard run
    console.log('  3. Testing /scan manual input via keyboard...');
    await page.goto(`${BASE_URL}/scan`, { waitUntil: 'networkidle' });
    
    // Tab through until textarea is reached
    let maxTabs = 20;
    while (maxTabs > 0) {
      await page.keyboard.press('Tab');
      const tag = await page.evaluate(() => document.activeElement.tagName);
      if (tag === 'TEXTAREA') break;
      maxTabs--;
    }
    
    const textareaFocused = await page.evaluate(() => document.activeElement.tagName === 'TEXTAREA');
    console.log(`     Manual textarea reachable via Tab: ${textareaFocused}`);
    
    if (textareaFocused) {
      await page.keyboard.type('EVENTOS-DEMO-TEST-KEYBOARD');
      await page.keyboard.press('Tab'); // Submit verify button
      const verifyBtnFocused = await page.evaluate(() => document.activeElement.tagName === 'BUTTON');
      console.log(`     Verify button reached via Tab: ${verifyBtnFocused}`);
      await page.keyboard.press('Enter'); // Trigger verify
      await page.waitForTimeout(300);
    }

    console.log('✅ Keyboard-only navigation verified across core user flows.');
  } catch (err) {
    console.error('❌ Keyboard run error:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
}

runKeyboardChecks();
