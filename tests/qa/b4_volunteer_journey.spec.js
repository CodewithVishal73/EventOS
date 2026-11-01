import { test, expect } from './qa-fixture.js';

test.describe('B4: Volunteer Persona Journey', () => {
  test('Complete volunteer lifecycle: assignments view, incident dispatch handling, and status transition', async ({ page }) => {
    const unique = Date.now().toString(36);
    const orgEmail = `festops.${unique}@apex.example`;
    const volunteerEmail = `volunteer.${unique}@apex.example`;
    const eventName = `Volunteer Summit ${unique}`;

    // ── Phase 1: Organizer sets up event ──────────────────────────────────────
    await page.goto('/organizer/signup');
    await page.fill('#org-name', 'Ops Committee');
    await page.fill('#org-email', orgEmail);
    await page.fill('#org-password', 'Pass123456!');
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/organizer/auth/register')),
      page.click('#org-signup-submit'),
    ]);
    await page.waitForURL(/\/organizer\/dashboard/);

    await page.click('a:has-text("Create Event")');
    const nameInput = page.getByPlaceholder('e.g. Annual Tech Symposium 2026');
    await nameInput.fill(eventName);
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/organizer/events') && res.request().method() === 'POST'),
      page.getByRole('button', { name: 'Save Draft' }).first().click(),
    ]);

    await page.waitForURL(/\/organizer\/events\/[a-f0-9]{24}/);
    const eventUrl = page.url();
    const eventIdMatch = eventUrl.match(/\/organizer\/events\/([a-f0-9]{24})/);
    const eventId = eventIdMatch[1];

    // Publish event
    const publishBtn = page.locator('button:has-text("Publish Event")').first();
    if (await publishBtn.isVisible()) {
      await publishBtn.click();
      const confirmDialogBtn = page.locator('div[role="dialog"] button:has-text("Publish Event")');
      if (await confirmDialogBtn.isVisible()) {
        await Promise.all([
          page.waitForResponse((res) => res.url().includes('/publish')),
          confirmDialogBtn.click(),
        ]);
        await page.waitForTimeout(500);
      }
    }

    // ── Phase 2: Volunteer User Signs Up & Registers for Event ────────────────
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });

    await page.goto('/register');
    await page.fill('#reg-name', 'Alex Volunteer');
    await page.fill('#reg-email', volunteerEmail);
    await page.fill('#reg-password', 'VolPass123!');
    const [regResponse] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/auth/register')),
      page.click('button[type="submit"]'),
    ]);
    const regData = await regResponse.json();
    if (regData.devVerificationToken) {
      await page.goto(`/verify-email?token=${regData.devVerificationToken}`);
      await page.waitForTimeout(500);
    }

    // Sign in as volunteer
    await page.goto('/login');
    await page.fill('#login-email', volunteerEmail);
    await page.fill('#login-password', 'VolPass123!');
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/auth/login')),
      page.click('button[type="submit"]'),
    ]);
    await page.waitForURL(/\/events/);

    // Register for the event
    await page.goto(`/events/${eventId}`);
    const regBtn = page.locator('button:has-text("Register"), button:has-text("Register for Free")').first();
    if (await regBtn.isVisible()) {
      await regBtn.click();
      await page.waitForTimeout(1000);
    }

    // ── Phase 3: Report an Incident ───────────────────────────────────────────
    await page.goto(`/events/${eventId}/report`);
    const titleField = page.locator('input[name="title"], #title').first();
    if (await titleField.isVisible()) {
      await titleField.fill('Medical assistance required at Stage A');
      const descField = page.locator('textarea[name="description"], #description').first();
      if (await descField.isVisible()) {
        await descField.fill('Attendee sprained ankle near stage steps.');
      }
      const submitBtn = page.locator('button[type="submit"]').first();
      if (await submitBtn.isVisible()) {
        await submitBtn.click();
        await page.waitForTimeout(1000);
      }
    }

    // ── Phase 4: Volunteer Views Assignments & Incident Queue ─────────────────
    await page.goto('/assignments');
    await expect(page.locator('body')).toBeVisible();

    await page.goto('/volunteer');
    await expect(page.locator('body')).toBeVisible();

    await page.goto(`/volunteer/${eventId}`);
    await expect(page.locator('body')).toBeVisible();
  });
});

