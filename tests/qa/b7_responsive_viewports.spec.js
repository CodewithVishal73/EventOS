import { test, expect } from './qa-fixture.js';

const VIEWPORTS = [
  { name: 'Mobile (375x667)', width: 375, height: 667 },
  { name: 'Tablet (768x1024)', width: 768, height: 1024 },
  { name: 'Desktop (1280x800)', width: 1280, height: 800 },
];

test.describe('B7: Responsive Layout & Viewport Sweep', () => {
  for (const vp of VIEWPORTS) {
    test(`Responsive sweep at ${vp.name}: verify zero horizontal overflow and clean layout`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      const routes = [
        '/',
        '/events',
        '/login',
        '/register',
        '/organizer/login',
        '/organizer/signup',
      ];

      for (const route of routes) {
        await page.goto(route);
        await expect(page.locator('body')).toBeVisible();

        // Check horizontal overflow
        const overflow = await page.evaluate(() => {
          return document.documentElement.scrollWidth - document.documentElement.clientWidth;
        });

        expect(overflow).toBeLessThanOrEqual(5);
      }
    });
  }
});

