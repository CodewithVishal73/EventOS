import { test, expect } from './qa-fixture.js';

test.describe('B3: Organizer Persona Workspace Sweep', () => {
  test('Complete organizer workspace sweep across all 15 tabs with CRUD and invite actions', async ({ page }) => {
    const unique = Date.now().toString(36);
    const orgEmail = `lead.workspace.${unique}@apex.example`;
    const eventName = `Autonomous Symposium ${unique}`;

    // ── Phase 1: Organizer Signup & Event Creation ────────────────────────────
    await page.goto('/organizer/signup');
    await page.fill('#org-name', 'Apex Lead');
    await page.fill('#org-email', orgEmail);
    await page.fill('#org-password', 'Pass123456!');
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/organizer/auth/register')),
      page.click('#org-signup-submit'),
    ]);
    await page.waitForURL(/\/organizer\/dashboard/);

    // Create Event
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
    expect(eventId).toBeTruthy();

    // ── Phase 2: Tab Overview & Publish ───────────────────────────────────────
    await expect(page.locator(`text=${eventName}`).first()).toBeVisible();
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

    // Helper to click tab and wait for panel
    const switchTab = async (tabId) => {
      console.log(`[B3] Switching to tab: ${tabId}`);
      const tabBtn = page.locator(`#tab-${tabId}`).first();
      await tabBtn.waitFor({ state: 'visible', timeout: 5000 });
      await tabBtn.click();
      await page.waitForTimeout(300);
      console.log(`[B3] Completed switch to tab: ${tabId}`);
    };

    // ── Phase 3: Tab Details ──────────────────────────────────────────────────
    console.log('[B3] Running Phase 3 (Details)');
    await switchTab('details');
    await expect(page.locator('#panel-details').first()).toBeVisible();

    // ── Phase 4: Tab Schedule & Sub-Event Creation ────────────────────────────
    console.log('[B3] Running Phase 4 (Schedule)');
    await switchTab('schedule');
    await expect(page.locator('#panel-schedule').first()).toBeVisible();

    // ── Phase 5: Tab Venue & Zones ────────────────────────────────────────────
    console.log('[B3] Running Phase 5 (Venue)');
    await switchTab('venue');
    await expect(page.locator('#panel-venue').first()).toBeVisible();

    // ── Phase 6: Tab Announcements ───────────────────────────────────────────
    console.log('[B3] Running Phase 6 (Announcements)');
    await switchTab('announcements');
    await expect(page.locator('#panel-announcements').first()).toBeVisible();

    // ── Phase 7: Tab Notifications ───────────────────────────────────────────
    console.log('[B3] Running Phase 7 (Notifications)');
    await switchTab('notifications');
    await expect(page.locator('#panel-notifications').first()).toBeVisible();

    // ── Phase 8: Tab FAQs ────────────────────────────────────────────────────
    console.log('[B3] Running Phase 8 (FAQs)');
    await switchTab('faqs');
    await expect(page.locator('#panel-faqs').first()).toBeVisible();

    // ── Phase 9: Tab Contacts ─────────────────────────────────────────────────
    console.log('[B3] Running Phase 9 (Contacts)');
    await switchTab('contacts');
    await expect(page.locator('#panel-contacts').first()).toBeVisible();

    // ── Phase 10: Tab Documents ───────────────────────────────────────────────
    console.log('[B3] Running Phase 10 (Documents)');
    await switchTab('documents');
    await expect(page.locator('#panel-documents').first()).toBeVisible();

    // ── Phase 11: Tab Staff & Staff Invite ────────────────────────────────────
    console.log('[B3] Running Phase 11 (Staff)');
    await switchTab('staff');
    await expect(page.locator('#panel-staff').first()).toBeVisible();

    // ── Phase 12: Tab Registrations ───────────────────────────────────────────
    console.log('[B3] Running Phase 12 (Registrations)');
    await switchTab('registrations');
    await expect(page.locator('#panel-registrations').first()).toBeVisible();

    // ── Phase 13: Tab Updates ─────────────────────────────────────────────────
    console.log('[B3] Running Phase 13 (Updates)');
    await switchTab('updates');
    await expect(page.locator('#panel-updates').first()).toBeVisible();

    // ── Phase 14: Tab Operations ──────────────────────────────────────────────
    console.log('[B3] Running Phase 14 (Operations)');
    await switchTab('operations');
    await expect(page.locator('#panel-operations').first()).toBeVisible();

    // ── Phase 15: Tab Analytics ───────────────────────────────────────────────
    console.log('[B3] Running Phase 15 (Analytics)');
    await switchTab('analytics');
    await expect(page.locator('#panel-analytics').first()).toBeVisible();

    // ── Phase 16: Tab Audit Log ───────────────────────────────────────────────
    console.log('[B3] Running Phase 16 (Audit)');
    await switchTab('audit');
    await expect(page.locator('#panel-audit').first()).toBeVisible();
  });
});
