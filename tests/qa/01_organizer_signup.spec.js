import { test, expect } from './qa-fixture.js';

test.describe('Organizer Signup Flow', () => {
  test('signs up a new organizer with open signup mode and navigates to command center', async ({ page }) => {
    // Generate unique email
    const unique = Date.now().toString(36);
    const email = `lead.${unique}@testorg.edu`;

    await page.goto('/organizer/signup');

    // Verify title and form elements
    await expect(page.locator('h1.el-auth-title')).toContainText('Create Organizer Account');

    // Fill form
    await page.fill('#org-name', 'Dr. Jordan Test');
    await page.fill('#org-email', email);
    await page.fill('#org-password', 'StrongPass123!');

    // Submit and wait for register API response
    const [response] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/organizer/auth/register')),
      page.click('#org-signup-submit'),
    ]);

    expect(response.status()).toBe(201);
    const resBody = await response.json();
    expect(resBody.success).toBe(true);

    // Wait for either navigation to dashboard or application submitted view
    await expect(
      page.locator('text=Application Submitted').or(page.locator('.org-navbar'))
    ).toBeVisible({ timeout: 15000 });
  });
});
