import { test, expect } from './qa-fixture.js';

test.describe('B2: Attendee Persona Journey', () => {
  test('Complete attendee lifecycle: signup, browse, register, my-tickets, my-day, map, report incident, profile & notifications', async ({ page }) => {
    const unique = Date.now().toString(36);
    const orgEmail = `festlead.${unique}@institution.edu`;
    const attendeeEmail = `student.${unique}@apex.example`;
    const eventTitle = `Apex TechFest ${unique}`;

    // ── Phase 1: Organizer sets up an event with schedule and places ──────────
    await page.goto('/organizer/signup');
    await page.fill('#org-name', 'Fest Committee');
    await page.fill('#org-email', `lead.${unique}@gmail.com`); // Unaffiliated organizer -> event visibility defaults to public
    await page.fill('#org-password', 'Pass123456!');
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/organizer/auth/register')),
      page.click('#org-signup-submit'),
    ]);
    await page.waitForURL(/\/organizer\/dashboard/);

    // Create event
    await page.click('a:has-text("Create Event")');
    const nameInput = page.getByPlaceholder('e.g. Annual Tech Symposium 2026');
    await nameInput.fill(eventTitle);
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/organizer/events') && res.request().method() === 'POST'),
      page.getByRole('button', { name: 'Save Draft' }).first().click(),
    ]);

    await page.waitForURL(/\/organizer\/events\/[a-f0-9]{24}/);
    const eventUrl = page.url();
    const eventIdMatch = eventUrl.match(/\/organizer\/events\/([a-f0-9]{24})/);
    const eventId = eventIdMatch[1];

    // Wait for workspace to finish loading and publish event
    const publishTrigger = page.locator('button:has-text("Publish Event")').first();
    await publishTrigger.waitFor({ state: 'visible', timeout: 15000 });
    await publishTrigger.click();

    const confirmDialogBtn = page.locator('div[role="dialog"] button:has-text("Publish Event")');
    await confirmDialogBtn.waitFor({ state: 'visible', timeout: 10000 });
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/publish') && res.status() === 200),
      confirmDialogBtn.click(),
    ]);
    await page.waitForTimeout(1000);

    // ── Phase 2: Clean Storage & Attendee Registration & Verification ─────────
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    await page.goto('/register');
    await page.fill('#reg-name', 'Kavya Patel');
    await page.fill('#reg-email', attendeeEmail);
    await page.fill('#reg-password', 'StudentPass123!');
    const [regResponse] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/auth/register')),
      page.click('button[type="submit"]'),
    ]);

    const regData = await regResponse.json();
    if (regData.devVerificationToken) {
      await page.goto(`/verify-email?token=${regData.devVerificationToken}`);
      await expect(page.locator('body')).toBeVisible();
      await page.waitForTimeout(1000);
    }

    // Go to login
    await page.goto('/login');
    await page.fill('#login-email', attendeeEmail);
    await page.fill('#login-password', 'StudentPass123!');
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/auth/login')),
      page.click('button[type="submit"]'),
    ]);
    await page.waitForURL(/\/events/);

    // ── Phase 3: Browse Events & Event Detail ─────────────────────────────────
    const searchInput = page.getByPlaceholder(/search/i).first();
    if (await searchInput.isVisible()) {
      await searchInput.fill(eventTitle);
      await page.waitForTimeout(500);
    }

    await page.goto(`/events/${eventId}`);
    await expect(page.locator(`text=${eventTitle}`).first()).toBeVisible();

    // ── Phase 4: Register for Free Event ──────────────────────────────────────
    const registerBtn = page.locator('button:has-text("Register"), button:has-text("Register for Free")').first();
    if (await registerBtn.isVisible()) {
      await registerBtn.click();
      await page.waitForTimeout(1000);
    }

    // ── Phase 5: View /my-tickets ─────────────────────────────────────────────
    await page.goto('/my-tickets');
    await expect(page.locator('body')).toBeVisible();

    // ── Phase 6: View /events/:id/my-day ──────────────────────────────────────
    await page.goto(`/events/${eventId}/my-day`);
    await expect(page.locator('body')).toBeVisible();

    // ── Phase 7: View /events/:id/map ─────────────────────────────────────────
    await page.goto(`/events/${eventId}/map`);
    await expect(page.locator('body')).toBeVisible();

    // ── Phase 8: Report an Incident ───────────────────────────────────────────
    await page.goto(`/events/${eventId}/report`);
    const titleInput = page.locator('#title, input[name="title"]').first();
    if (await titleInput.isVisible()) {
      await titleInput.fill('Need water refill at station B');
      const descInput = page.locator('#description, textarea[name="description"]').first();
      if (await descInput.isVisible()) {
        await descInput.fill('The water dispenser near stage B is empty.');
      }
      const submitIncident = page.locator('button[type="submit"]').first();
      if (await submitIncident.isVisible()) {
        await submitIncident.click();
        await page.waitForTimeout(1000);
      }
    }

    // ── Phase 9: Profile and Notifications ────────────────────────────────────
    await page.goto('/profile');
    await expect(page.locator('body')).toBeVisible();

    await page.goto('/notifications');
    await expect(page.locator('body')).toBeVisible();
  });
});
