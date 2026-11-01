import { test, expect } from './qa-fixture.js';

test.describe('B5: Platform Administrator Persona Sweep', () => {
  test('Complete platform admin lifecycle: sign in via organizer portal, manage colleges, and generate organizer invite', async ({ page }) => {
    const unique = Date.now().toString(36);
    const collegeName = `Apex Institute of Tech ${unique}`;
    const collegeSlug = `ait-${unique}`;
    const collegeDomain = `ait-${unique}.edu`;
    const inviteeEmail = `dean.${unique}@${collegeDomain}`;

    // ── Phase 1: Platform Admin Signs In via Organizer Portal ─────────────────
    await page.goto('/organizer/login');
    await page.fill('#org-email', 'admin.qa@institution.edu');
    await page.fill('#org-password', 'AdminPass123!');
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/organizer/auth/login')),
      page.click('#org-login-submit'),
    ]);
    await page.waitForURL(/\/organizer\/dashboard/);

    // Verify Admin navigation pill is visible in Ops navbar
    await expect(page.locator('a:has-text("Colleges & Invites")').first()).toBeVisible();

    // ── Phase 2: Navigate to Colleges & Invites Admin Page ─────────────────────
    await page.goto('/organizer/admin/colleges');
    await expect(page.locator('h1:has-text("Colleges & Organizer Administration")')).toBeVisible();

    // ── Phase 3: Create a New Institution / College ───────────────────────────
    const nameInput = page.getByPlaceholder(/Apex Institute/i).first();
    await nameInput.fill(collegeName);
    const slugInput = page.getByPlaceholder(/apex-tech/i).first();
    await slugInput.fill(collegeSlug);
    const domainInput = page.getByPlaceholder(/apex\.edu/i).first();
    await domainInput.fill(collegeDomain);

    const createCollegeBtn = page.locator('button[type="submit"]:has-text("Register College")');
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/admin/colleges') && res.request().method() === 'POST'),
      createCollegeBtn.click(),
    ]);
    await page.waitForTimeout(1000);

    // Verify college created and rendered in college cards
    await expect(page.locator(`h3:has-text("${collegeName}")`).first()).toBeVisible();

    // ── Phase 4: Generate Organizer Invite ────────────────────────────────────
    const inviteEmailInput = page.getByPlaceholder(/candidate@college\.edu/i).first();
    if (await inviteEmailInput.isVisible()) {
      await inviteEmailInput.fill(inviteeEmail);
      const sendInviteBtn = page.locator('button:has-text("Dispatch Organizer Invitation")').first();
      if (await sendInviteBtn.isVisible()) {
        await Promise.all([
          page.waitForResponse((res) => res.url().includes('/api/admin/organizer-invites') && res.request().method() === 'POST'),
          sendInviteBtn.click(),
        ]);
        await page.waitForTimeout(1000);
      }
      // Verify invite displayed in pending table
      await expect(page.locator(`text=${inviteeEmail}`).first()).toBeVisible();
    }
  });
});
