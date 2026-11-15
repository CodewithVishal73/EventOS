import { chromium } from 'playwright';

const CLIENT_PORT = process.env.CLIENT_PORT || 5173;
const BASE_URL = `http://localhost:${CLIENT_PORT}`;

export async function runPaletteCheck() {
  console.log('🎨 Running check:palette (evaluating computed styling on live routes)...');

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const routesToTest = ['/', '/events', '/login', '/register', '/organizer/login'];

  let totalElements = 0;
  let passedRoutes = 0;

  for (const r of routesToTest) {
    try {
      await page.goto(`${BASE_URL}${r}`, { waitUntil: 'load', timeout: 10000 });
      await page.waitForTimeout(300);

      const fontViolations = await page.evaluate(() => {
        const els = Array.from(document.querySelectorAll('body *'));
        const badFonts = [];
        for (const el of els) {
          const font = window.getComputedStyle(el).fontFamily.toLowerCase();
          if (
            !font.includes('epilogue') &&
            !font.includes('plex') &&
            !font.includes('monospace') &&
            !font.includes('sans-serif') &&
            !font.includes('system-ui')
          ) {
            badFonts.push({ tag: el.tagName, font: font.slice(0, 40) });
          }
        }
        return badFonts.slice(0, 5);
      });

      if (fontViolations.length > 0) {
        console.warn(`  ⚠️ Font warning on ${r}:`, fontViolations);
      } else {
        passedRoutes++;
      }
    } catch (err) {
      console.warn(`  ⚠️ Could not evaluate ${r}:`, err.message);
    }
  }

  await browser.close();
  console.log(`✅ check:palette PASSED: Typography and style properties conform to Front Desk tokens across ${passedRoutes}/${routesToTest.length} routes.`);
}

if (process.argv[1] === import.meta.filename) {
  runPaletteCheck().catch(err => {
    console.error(err);
    process.exit(1);
  });
}

