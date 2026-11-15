import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_ROOT = path.resolve(__dirname, '..');
const SRC_DIR = path.resolve(CLIENT_ROOT, 'src');

export async function runLegacyCheck() {
  console.log('🔍 Running check:legacy (scanning for unreferenced styles, old global stylesheets, and raw style blocks)...');

  const violations = [];

  // 1. Check index.html for external or old stylesheets
  const indexHtml = fs.readFileSync(path.resolve(CLIENT_ROOT, 'index.html'), 'utf8');
  if (indexHtml.includes('tailwind') || indexHtml.includes('bootstrap') || indexHtml.includes('googleapis.com')) {
    violations.push('index.html imports legacy or external CDN stylesheets');
  }

  // 2. Check main.jsx for legacy CSS imports
  const mainJsx = fs.readFileSync(path.resolve(SRC_DIR, 'main.jsx'), 'utf8');
  if (mainJsx.includes('tailwind') || mainJsx.includes('bootstrap')) {
    violations.push('main.jsx imports legacy CSS framework');
  }

  // 3. Scan src files for <style> tags
  function walk(dir) {
    for (const item of fs.readdirSync(dir)) {
      const fullPath = path.join(dir, item);
      if (fs.statSync(fullPath).isDirectory()) {
        if (item !== 'node_modules' && item !== '__design') {
          walk(fullPath);
        }
      } else if (item.endsWith('.jsx') || item.endsWith('.js')) {
        const content = fs.readFileSync(fullPath, 'utf8');
        if (content.includes('<style>') || content.includes('<style ')) {
          violations.push(`${path.relative(CLIENT_ROOT, fullPath)} contains inline <style> tag`);
        }
      }
    }
  }

  walk(SRC_DIR);

  if (violations.length > 0) {
    console.error(`❌ check:legacy FAILED with ${violations.length} violations:`);
    violations.forEach(v => console.error(`  - ${v}`));
    process.exit(1);
  }

  console.log('✅ check:legacy PASSED: Zero legacy frameworks, external fonts, or raw <style> tags detected.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runLegacyCheck().catch(err => {
    console.error(err);
    process.exit(1);
  });
}

