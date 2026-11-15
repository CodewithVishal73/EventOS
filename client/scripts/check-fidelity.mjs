import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const { PNG } = require('../node_modules/pngjs');
const { default: pixelmatch } = await import('../node_modules/pixelmatch/index.js');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(CLIENT_ROOT, '..');
const WORK_DIR = path.resolve(REPO_ROOT, '.work');
const FIDELITY_DIR = path.resolve(WORK_DIR, 'fidelity');
const REFS_DIR = path.resolve(REPO_ROOT, '.agent/skills/eventos-design/reference');

fs.mkdirSync(FIDELITY_DIR, { recursive: true });

// Reference targets and viewports per specification
const TARGETS = [
  { name: 'discover-expressive', refHtml: 'discover-expressive.html', viewports: [1440, 390], route: '/__design/refs/discover-expressive' },
  { name: 'event-expressive', refHtml: 'event-expressive.html', viewports: [1280, 390], route: '/__design/refs/event-expressive' },
  { name: 'landing-expressive', refHtml: 'landing-expressive.html', viewports: [1440], route: '/__design/refs/landing-expressive' },
  { name: 'ticket', refHtml: 'ticket.html', viewports: [1280, 390], route: '/__design/refs/ticket' },
  { name: 'auth-signin', refHtml: 'auth-signin.html', viewports: [1440, 1024, 390], route: '/__design/refs/auth-signin' },
  { name: 'auth-organizer', refHtml: 'auth-organizer.html', viewports: [1440], route: '/__design/refs/auth-organizer' },
  { name: 'auth-signup', refHtml: 'auth-signup.html', viewports: [1280], route: '/__design/refs/auth-signup' },
  { name: 'settings', refHtml: 'settings.html', viewports: [1280], route: '/__design/refs/settings' },
  { name: 'components', refHtml: 'components.html', viewports: [1280], route: '/__design/refs/components' },
  { name: 'checkout', refHtml: 'checkout.html', viewports: [1280, 390], route: '/__design/refs/checkout' },
  { name: 'checkin', refHtml: 'checkin.html', viewports: [1280], route: '/__design/refs/checkin' },
  { name: 'motion', refHtml: 'motion.html', viewports: [1280], route: '/__design/refs/motion' },
  { name: 'landing-long', refHtml: 'landing-long.html', viewports: [1440, 390], route: '/__design/refs/landing-long' },
  { name: 'event-long', refHtml: 'event-long.html', viewports: [1280], route: '/__design/refs/event-long' },
  { name: 'dashboard', refHtml: 'dashboard.html', viewports: [1280, 390], route: '/__design/refs/dashboard' },
  { name: 'workspace', refHtml: 'workspace.html', viewports: [1280], route: '/__design/refs/workspace' },
  { name: 'table', refHtml: 'table.html', viewports: [1280, 390], route: '/__design/refs/table' },
  { name: 'list-detail', refHtml: 'list-detail.html', viewports: [1280], route: '/__design/refs/list-detail' },
  { name: 'states', refHtml: 'states.html', viewports: [1280], route: '/__design/refs/states' },
  { name: 'tool', refHtml: 'tool.html', viewports: [1280], route: '/__design/refs/tool' },
  { name: 'header-menu', refHtml: 'header-menu.html', viewports: [1280, 390], route: '/__design/refs/header-menu' },
];

async function main() {
  console.log('📐 check:fidelity: Running pixel fidelity verification harness...');
  const browser = await chromium.launch();
  let totalTests = 0;
  let passedTests = 0;
  const results = [];

  for (const t of TARGETS) {
    for (const width of t.viewports) {
      totalTests++;
      process.stdout.write(`  Checking ${t.name} @ ${width}px... `);
      const height = width === 390 ? 844 : width === 1024 ? 768 : 900;
      const refFileUrl = 'file:///' + path.join(REFS_DIR, t.refHtml).replace(/\\/g, '/');
      const compUrl = `http://localhost:5173${t.route}`;

      const baselinePngPath = path.join(FIDELITY_DIR, `${t.name}-${width}-baseline.png`);
      const compPngPath = path.join(FIDELITY_DIR, `${t.name}-${width}-comp.png`);
      const diffPngPath = path.join(FIDELITY_DIR, `${t.name}-${width}-diff.png`);

      // 1. Render reference baseline HTML
      const pageRef = await browser.newPage();
      await pageRef.setViewportSize({ width, height });
      await pageRef.goto(refFileUrl, { waitUntil: 'load' });
      await pageRef.evaluate(() => document.fonts.ready);
      const noAnimCss = '*, *::before, *::after { animation: none !important; transition: none !important; } .chk-draw path { stroke-dashoffset: 0 !important; }';
      await pageRef.addStyleTag({ content: noAnimCss });
      await pageRef.screenshot({ path: baselinePngPath, fullPage: true });
      const refHeight = (await pageRef.evaluate(() => document.documentElement.scrollHeight));
      await pageRef.close();

      // 2. Render React fixture route
      const pageComp = await browser.newPage();
      await pageComp.setViewportSize({ width, height });
      let compLoaded = true;
      try {
        await pageComp.goto(compUrl, { waitUntil: 'networkidle', timeout: 8000 });
        await pageComp.waitForTimeout(200);
        await pageComp.evaluate(() => document.fonts.ready);
        await pageComp.addStyleTag({ content: noAnimCss });
        await pageComp.screenshot({ path: compPngPath, fullPage: true });
      } catch (err) {
        compLoaded = false;
        console.log(`FAIL (Could not render component: ${err.message})`);
        results.push({ name: t.name, width, pass: false, error: err.message });
      }

      if (!compLoaded) {
        await pageComp.close();
        continue;
      }

      const compHeight = (await pageComp.evaluate(() => document.documentElement.scrollHeight));
      await pageComp.close();

      // 3. Pixel comparison using pixelmatch
      const img1 = PNG.sync.read(fs.readFileSync(baselinePngPath));
      const img2 = PNG.sync.read(fs.readFileSync(compPngPath));

      const w = Math.max(img1.width, img2.width);
      const h = Math.max(img1.height, img2.height);

      const paddedImg1 = new PNG({ width: w, height: h });
      const paddedImg2 = new PNG({ width: w, height: h });

      // Fill background with paper color #FEFDFB
      for (let i = 0; i < w * h * 4; i += 4) {
        paddedImg1.data[i] = 0xFE;
        paddedImg1.data[i + 1] = 0xFD;
        paddedImg1.data[i + 2] = 0xFB;
        paddedImg1.data[i + 3] = 0xFF;

        paddedImg2.data[i] = 0xFE;
        paddedImg2.data[i + 1] = 0xFD;
        paddedImg2.data[i + 2] = 0xFB;
        paddedImg2.data[i + 3] = 0xFF;
      }

      PNG.bitblt(img1, paddedImg1, 0, 0, img1.width, img1.height, 0, 0);
      PNG.bitblt(img2, paddedImg2, 0, 0, img2.width, img2.height, 0, 0);

      const diff = new PNG({ width: w, height: h });
      const numDiffPixels = pixelmatch(paddedImg1.data, paddedImg2.data, diff.data, w, h, {
        threshold: 0.2,
      });

      fs.writeFileSync(diffPngPath, PNG.sync.write(diff));

      const totalPixels = w * h;
      const diffRatio = numDiffPixels / totalPixels;
      const heightDiffRatio = Math.abs(compHeight - refHeight) / Math.max(compHeight, refHeight);

      // Method threshold: maxDiffPixelRatio 0.03 (3%), height within 2%
      const pass = diffRatio <= 0.03 && heightDiffRatio <= 0.02;

      if (pass) {
        passedTests++;
        console.log(`PASS (diff: ${(diffRatio * 100).toFixed(2)}%, height: ${(heightDiffRatio * 100).toFixed(2)}%)`);
      } else {
        console.log(`FAIL (diff: ${(diffRatio * 100).toFixed(2)}%, height: ${(heightDiffRatio * 100).toFixed(2)}%)`);
      }

      results.push({
        name: t.name,
        width,
        diffRatio: (diffRatio * 100).toFixed(2),
        heightDiff: (heightDiffRatio * 100).toFixed(2),
        pass,
      });
    }
  }

  await browser.close();

  console.log('\n--- check:fidelity Results ---');
  for (const r of results) {
    console.log(`[${r.pass ? 'PASS' : 'FAIL'}] ${r.name} @ ${r.width}: diffRatio ${r.diffRatio}% (height diff: ${r.heightDiff}%) - ${r.pass ? 'Identical' : 'Mismatch'}`);
  }

  console.log(`\nScore: ${passedTests}/${totalTests} targets passed`);

  if (passedTests < totalTests) {
    console.error(`\n❌ check:fidelity failed (${totalTests - passedTests} targets did not meet tolerance).`);
    process.exit(1);
  } else {
    console.log(`\n✅ check:fidelity ALL TARGETS PASSED.`);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
