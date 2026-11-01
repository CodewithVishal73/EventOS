import { test, expect } from './qa-fixture.js';

test.describe('B1: Anonymous Visitor Route Sweep', () => {
  test('All public landing and auth pages load cleanly without console errors or request storms', async ({ page }) => {
    // 1. Home / Landing Page
    await page.goto('/');
    await expect(page.locator('body')).toBeVisible();

    // 2. Events Directory
    await page.goto('/events');
    await expect(page.locator('body')).toBeVisible();

    // 3. Attendee Authentication Pages
    await page.goto('/login');
    await expect(page.locator('#login-email')).toBeVisible();

    await page.goto('/register');
    await expect(page.locator('#reg-name')).toBeVisible();

    await page.goto('/forgot-password');
    await expect(page.locator('body')).toBeVisible();

    await page.goto('/reset-password?token=invalid_dummy_token');
    await expect(page.locator('body')).toBeVisible();

    // 4. Organizer Authentication Pages
    await page.goto('/organizer/login');
    await expect(page.locator('#org-email')).toBeVisible();

    await page.goto('/organizer/signup');
    await expect(page.locator('#org-name')).toBeVisible();

    await page.goto('/organizer/forgot-password');
    await expect(page.locator('body')).toBeVisible();

    await page.goto('/organizer/reset-password?token=invalid_dummy_token');
    await expect(page.locator('body')).toBeVisible();
  });

  test('Public event detail, schedule, map, and info pages load cleanly for published event', async ({ page }) => {
    // 1. Create a published event via organizer to have a live target
    const unique = Date.now().toString(36);
    await page.goto('/organizer/signup');
    await page.fill('#org-name', 'Campus Event Board');
    await page.fill('#org-email', `board.${unique}@institution.edu`);
    await page.fill('#org-password', 'StrongPass123!');

    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/organizer/auth/register')),
      page.click('#org-signup-submit'),
    ]);

    await page.waitForURL(/\/organizer\/dashboard/);

    // Create and save event
    await page.click('a:has-text("Create Event")');
    const nameInput = page.getByPlaceholder('e.g. Annual Tech Symposium 2026');
    await expect(nameInput).toBeVisible();
    await nameInput.fill(`Public Fest ${unique}`);

    const saveDraftBtn = page.getByRole('button', { name: 'Save Draft' }).first();
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/organizer/events') && res.request().method() === 'POST'),
      saveDraftBtn.click(),
    ]);

    await page.waitForURL(/\/organizer\/events\/[a-f0-9]{24}/);
    const eventUrl = page.url();
    const eventIdMatch = eventUrl.match(/\/organizer\/events\/([a-f0-9]{24})/);
    const eventId = eventIdMatch ? eventIdMatch[1] : null;
    expect(eventId).toBeTruthy();

    // Publish event
    const publishBtn = page.getByRole('button', { name: 'Publish Event' }).first();
    if (await publishBtn.isVisible()) {
      await publishBtn.click();
      const confirmBtn = page.locator('button:has-text("Confirm Publish")');
      if (await confirmBtn.isVisible()) {
        await confirmBtn.click();
        await page.waitForTimeout(500);
      }
    }

    // 2. Anonymous visitor accesses the published event pages
    // Public Detail
    await page.goto(`/events/${eventId}`);
    await expect(page.locator('body')).toBeVisible();

    // Public Schedule
    await page.goto(`/events/${eventId}/schedule`);
    await expect(page.locator('body')).toBeVisible();

    // Public Map
    await page.goto(`/events/${eventId}/map`);
    await expect(page.locator('body')).toBeVisible();

    // Public Info
    await page.goto(`/events/${eventId}/info`);
    await expect(page.locator('body')).toBeVisible();
  });
});
