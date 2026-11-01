import { test as base, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const QA_EVIDENCE_DIR = path.resolve(__dirname, '../../.work/qa');

fs.mkdirSync(QA_EVIDENCE_DIR, { recursive: true });

export const test = base.extend({
  page: async ({ page }, use, testInfo) => {
    const consoleErrors = [];
    const pageErrors = [];
    const non2xxRequests = [];
    const requestLog = []; // { method, url, time }
    const expectedNon2xxPatterns = [];

    // Helper to declare an expected non-2xx pattern
    page.expectNon2xx = (pattern) => {
      expectedNon2xxPatterns.push(pattern);
    };

    // 1. Console listener
    page.on('console', (msg) => {
      const type = msg.type();
      const text = msg.text();
      // Ignore normal browser notices, favicon 404, or react dev notices if benign
      if (type === 'error') {
        // Exclude network resource load aborts if user navigated away
        if (!text.includes('net::ERR_ABORTED')) {
          consoleErrors.push(`[console.error] ${text}`);
        }
      }
    });

    // 2. Uncaught exceptions
    page.on('pageerror', (err) => {
      pageErrors.push(`[uncaught] ${err.message}\n${err.stack || ''}`);
    });

    // 3. Network listener & request storm detection
    page.on('request', (req) => {
      const now = Date.now();
      const method = req.method();
      const url = req.url();

      // Only track API requests for storms
      if (url.includes('/api/')) {
        requestLog.push({ method, url, time: now });
      }
    });

    page.on('response', async (res) => {
      const status = res.status();
      const url = res.url();
      const method = res.request().method();

      if (status >= 400 && url.includes('/api/')) {
        const isExpected = expectedNon2xxPatterns.some((p) =>
          typeof p === 'string' ? url.includes(p) : p.test(url)
        );
        if (!isExpected) {
          let bodySnippet = '';
          try {
            bodySnippet = (await res.text()).substring(0, 300);
          } catch {
            bodySnippet = '<body unreadable>';
          }
          non2xxRequests.push({
            method,
            url,
            status,
            bodySnippet,
          });
        }
      }
    });

    // Use page in test
    await use(page);

    // 4. Check horizontal overflow layout issue
    let hasOverflow = false;
    try {
      hasOverflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth + 5;
      });
    } catch {
      // Page might already be closed
    }

    // 5. Detect request storms (the same method and URL repeated more than twice within 5 seconds)
    // Filter out immediate React StrictMode double-invocations (< 500ms apart per endpoint)
    const debouncedLog = [];
    const lastSeenByEndpoint = new Map();
    for (const r of requestLog) {
      const key = `${r.method} ${r.url}`;
      const lastSeen = lastSeenByEndpoint.get(key);
      if (lastSeen && r.time - lastSeen < 500) {
        // StrictMode duplicate mount invocation
        continue;
      }
      lastSeenByEndpoint.set(key, r.time);
      debouncedLog.push(r);
    }

    const requestStorms = [];
    const grouped = {};
    for (const r of debouncedLog) {
      const key = `${r.method} ${r.url}`;
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(r.time);
    }
    for (const [key, timestamps] of Object.entries(grouped)) {
      if (timestamps.length > 2) {
        for (let i = 0; i <= timestamps.length - 3; i++) {
          if (timestamps[i + 2] - timestamps[i] <= 5000) {
            requestStorms.push(
              `Request storm detected on ${key} (${timestamps.length} calls in 5s window)`
            );
            break;
          }
        }
      }
    }

    // Evaluate failure conditions
    const failures = [];
    if (consoleErrors.length > 0) {
      failures.push(`Console errors (${consoleErrors.length}):\n${consoleErrors.join('\n')}`);
    }
    if (pageErrors.length > 0) {
      failures.push(`Page errors (${pageErrors.length}):\n${pageErrors.join('\n')}`);
    }
    if (non2xxRequests.length > 0) {
      const list = non2xxRequests
        .map((r) => `${r.method} ${r.url} -> ${r.status} (${r.bodySnippet})`)
        .join('\n');
      failures.push(`Unexpected non-2xx responses (${non2xxRequests.length}):\n${list}`);
    }
    if (requestStorms.length > 0) {
      failures.push(`Request storms (${requestStorms.length}):\n${requestStorms.join('\n')}`);
    }
    if (hasOverflow) {
      failures.push(`Layout overflow: page has horizontal scrollbar.`);
    }

    if (failures.length > 0) {
      // Save screenshot and failure log
      const safeTitle = testInfo.title.replace(/[^a-zA-Z0-9_-]/g, '_');
      const failLogPath = path.join(QA_EVIDENCE_DIR, `failure_${safeTitle}.log`);
      fs.writeFileSync(failLogPath, failures.join('\n\n'));

      try {
        await page.screenshot({
          path: path.join(QA_EVIDENCE_DIR, `failure_${safeTitle}.png`),
          fullPage: true,
        });
      } catch {
        // Screenshot attempt failed
      }

      throw new Error(`QA Instrumentation Failure in "${testInfo.title}":\n\n${failures.join('\n\n')}`);
    }
  },
});

export { expect };

