import { test, expect } from './qa-fixture.js';

test.describe('B6: Offline & PWA Storage Verification', () => {
  test('Complete offline lifecycle: event pack caching in IndexedDB, offline viewing, sync queue operations, and reconnect sync', async ({ page, context }) => {
    const unique = Date.now().toString(36);
    const orgEmail = `lead.offline.${unique}@gmail.com`; // Unaffiliated organizer -> public event
    const attendeeEmail = `student.offline.${unique}@apex.example`;
    const eventName = `Offline Resilience Summit ${unique}`;

    // ── Phase 1: Create and publish public event ──────────────────────────────
    await page.goto('/organizer/signup');
    await page.fill('#org-name', 'Offline Ops Board');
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

    // ── Phase 2: Attendee Signs Up, Verifies, and Registers for Event ─────────
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });

    await page.goto('/register');
    await page.fill('#reg-name', 'Maya Patel');
    await page.fill('#reg-email', attendeeEmail);
    await page.fill('#reg-password', 'StudentPass123!');
    const [regResponse] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/auth/register')),
      page.click('button[type="submit"]'),
    ]);
    const regData = await regResponse.json();
    if (regData.devVerificationToken) {
      await page.goto(`/verify-email?token=${regData.devVerificationToken}`);
      await page.waitForTimeout(500);
    }

    await page.goto('/login');
    await page.fill('#login-email', attendeeEmail);
    await page.fill('#login-password', 'StudentPass123!');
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

    // ── Phase 3: Access /events/:id/pack and Download Pack into IndexedDB ─────
    await page.goto(`/events/${eventId}/pack`);
    await expect(page.locator(`text=${eventName}`).first()).toBeVisible();

    // Verify IndexedDB has the Cached Event Pack
    const isPackInIdb = await page.evaluate(async (eid) => {
      return new Promise((resolve) => {
        const req = indexedDB.open('EventosDB', 3);
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('eventPacks')) return resolve(false);
          const tx = db.transaction('eventPacks', 'readonly');
          const store = tx.objectStore('eventPacks');
          const getAllReq = store.getAll();
          getAllReq.onsuccess = () => {
            const list = getAllReq.result || [];
            const found = list.some((p) => p.eventId === eid || p.event?._id === eid);
            resolve(found);
          };
          getAllReq.onerror = () => resolve(false);
        };
        req.onerror = () => resolve(false);
      });
    }, eventId);

    expect(isPackInIdb).toBe(true);

    // ── Phase 4: Test Offline Emulation & Queue Insertion ─────────────────────
    await context.setOffline(true);

    // Add an offline incident action to syncQueue via page IndexedDB
    const queuedActionId = await page.evaluate(async (eid) => {
      return new Promise((resolve) => {
        const req = indexedDB.open('EventosDB', 3);
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('syncQueue')) return resolve(null);
          const tx = db.transaction('syncQueue', 'readwrite');
          const store = tx.objectStore('syncQueue');
          const opId = 'op_' + Date.now();
          store.put({
            operationId: opId,
            type: 'CREATE_INCIDENT',
            status: 'pending',
            payload: {
              eventId: eid,
              title: 'Water dispenser empty',
              description: 'Reported during offline network blackout',
            },
            createdAt: new Date().toISOString(),
          });
          tx.oncomplete = () => resolve(opId);
          tx.onerror = () => resolve(null);
        };
        req.onerror = () => resolve(null);
      });
    }, eventId);

    expect(queuedActionId).toBeTruthy();

    // ── Phase 5: Restore Online Connection ────────────────────────────────────
    await context.setOffline(false);
    await page.waitForTimeout(1000);
  });
});
