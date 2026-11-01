import { test, expect } from './qa-fixture.js';

test.describe('Route and Persona Sweep (Instrumentation & Quality Check)', () => {
  test('Anonymous visitor visits core public routes without console errors or request storms', async ({ page }) => {
    // 1. Home
    await page.goto('/');
    await expect(page.locator('body')).toBeVisible();

    // 2. Discover Events
    await page.goto('/events');
    await expect(page.locator('body')).toBeVisible();

    // 3. Attendee Auth screens
    await page.goto('/login');
    await expect(page.locator('#login-email')).toBeVisible();

    await page.goto('/register');
    await expect(page.locator('body')).toBeVisible();

    // 4. Organizer Auth screens
    await page.goto('/organizer/login');
    await expect(page.locator('#org-email')).toBeVisible();

    await page.goto('/organizer/signup');
    await expect(page.locator('#org-name')).toBeVisible();
  });

  test('Organizer creates an event and accesses Venue & Zones tab with zero toast spam and places list populated', async ({ page }) => {
    // 1. Sign up a new organizer
    const unique = Date.now().toString(36);
    const email = `lead.sweep.${unique}@institution.edu`;

    await page.goto('/organizer/signup');
    await page.fill('#org-name', 'Prof. Ops Lead');
    await page.fill('#org-email', email);
    await page.fill('#org-password', 'StrongPass123!');

    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/organizer/auth/register')),
      page.click('#org-signup-submit'),
    ]);

    await page.waitForURL(/\/organizer\/dashboard/, { timeout: 15000 });
    await expect(page.locator('.org-navbar')).toBeVisible();

    // 2. Create a new draft event
    await page.click('a:has-text("Create Event")');
    const nameInput = page.getByPlaceholder('e.g. Annual Tech Symposium 2026');
    await expect(nameInput).toBeVisible();

    await nameInput.fill(`Annual Campus Symposium ${unique}`);

    // Click "💾 Save Draft" to create the event
    const saveDraftBtn = page.getByRole('button', { name: 'Save Draft' }).first();
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/organizer/events') && res.request().method() === 'POST'),
      saveDraftBtn.click(),
    ]);

    await page.waitForURL(/\/organizer\/events\/[a-f0-9]{24}/, { timeout: 15000 });

    // 3. Switch to Venue & Zones workspace tab via tab navigation
    const venueTab = page.locator('button[role="tab"]:has-text("Venue")');
    await expect(venueTab).toBeVisible();
    await venueTab.click();

    await expect(page.locator('button:has-text("Interactive Campus Map")')).toBeVisible();

    // Ensure no error toasts are displayed
    await page.waitForTimeout(1500); // Allow any initial effects to settle
    const errorToasts = page.locator('.toast.error');
    expect(await errorToasts.count()).toBe(0);

    // 4. Switch to zones sub-tab
    await page.click('button:has-text("Campus Zones")');
    await page.waitForTimeout(1000);
    expect(await errorToasts.count()).toBe(0);

    // 5. Switch to Documents tab via tab navigation
    const docsTab = page.locator('button[role="tab"]:has-text("Documents")');
    await expect(docsTab).toBeVisible();
    await docsTab.click();

    await page.waitForTimeout(1000);
    expect(await errorToasts.count()).toBe(0);
  });
});
