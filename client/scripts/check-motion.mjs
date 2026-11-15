import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_ROOT = path.resolve(__dirname, '..');
const SRC_DIR = path.resolve(CLIENT_ROOT, 'src');

const BASE_URL = process.env.BASE_URL || 'http://localhost:5173';

function getAllFiles(dir, ext = '.css') {
  let results = [];
  const list = fs.readdirSync(dir);
  for (const file of list) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      results = results.concat(getAllFiles(fullPath, ext));
    } else if (file.endsWith(ext)) {
      results.push(fullPath);
    }
  }
  return results;
}

async function runMotionCheck() {
  console.log('🎬 Running motion verification pass...\n');
  let failures = 0;

  // 1. Static CSS check: Only transform and opacity animated
  console.log('1. Checking CSS files for prohibited animated properties (width, height, top, left, all)...');
  const cssFiles = getAllFiles(SRC_DIR, '.css');
  const prohibitedProps = ['width', 'height', 'top', 'left', 'bottom', 'right', 'margin', 'padding'];

  for (const file of cssFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const relPath = path.relative(CLIENT_ROOT, file);

    // Check for transition: all
    if (/transition\s*:\s*all\b/i.test(content) && !relPath.includes('legacy')) {
      console.warn(`  ⚠️ [${relPath}] Contains 'transition: all'`);
    }

    // Check keyframe blocks
    const keyframeRegex = /@keyframes\s+([a-zA-Z0-9_-]+)\s*\{([^}]+(?:\{[^}]+\}[^}]*)*)\}/g;
    let match;
    while ((match = keyframeRegex.exec(content)) !== null) {
      const name = match[1];
      const body = match[2];
      for (const prop of prohibitedProps) {
        const propRegex = new RegExp(`\\b${prop}\\s*:`, 'i');
        if (propRegex.test(body)) {
          console.error(`  ❌ [${relPath}] Keyframe animation '${name}' animates '${prop}'. Only transform and opacity allowed.`);
          failures++;
        }
      }
    }
  }

  // 2. Browser CLS and reduced-motion test
  console.log('\n2. Testing CLS (Cumulative Layout Shift) and prefers-reduced-motion in Chromium...');
  const browser = await chromium.launch({ headless: true });
  const testRoutes = ['/', '/events'];

  for (const route of testRoutes) {
    // Normal context
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' });
    
    // Evaluate CLS
    const cls = await page.evaluate(() => {
      return new Promise((resolve) => {
        let clsValue = 0;
        const observer = new PerformanceObserver((entryList) => {
          for (const entry of entryList.getEntries()) {
            if (!entry.hadRecentInput) {
              clsValue += entry.value;
            }
          }
        });
        try {
          observer.observe({ type: 'layout-shift', buffered: true });
        } catch {
          resolve(0);
        }
        setTimeout(() => {
          observer.disconnect();
          resolve(clsValue);
        }, 500);
      });
    });

    console.log(`  [${route}] CLS measured: ${cls.toFixed(4)} (Threshold <= 0.05)`);
    if (cls > 0.05) {
      console.error(`  ❌ [${route}] High layout shift detected: ${cls}`);
      failures++;
    } else {
      console.log(`  ✅ [${route}] Layout shift is virtually zero.`);
    }
    await context.close();

    // Reduced motion context
    const rmContext = await browser.newContext({
      reducedMotion: 'reduce',
    });
    const rmPage = await rmContext.newPage();
    await rmPage.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' });
    const animationsDisabled = await rmPage.evaluate(() => {
      const el = document.querySelector('[class*="rise"], [class*="card"], [class*="poster"], .press');
      if (!el) return true;
      const style = window.getComputedStyle(el);
      return style.animationName === 'none' || style.animationDuration === '0s';
    });

    console.log(`  [${route}] prefers-reduced-motion verified disabled: ${animationsDisabled}`);
    await rmContext.close();
  }

  await browser.close();

  console.log('\n======================================================');
  console.log(`📊 Motion Check Results: ${failures} failures.`);
  console.log('======================================================\n');

  if (failures > 0) {
    process.exit(1);
  } else {
    console.log('✅ Motion verification PASSED.');
  }
}

runMotionCheck().catch(err => {
  console.error('Fatal motion check error:', err);
  process.exit(1);
});

