import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');
const srcDir = path.resolve(root, 'src');

console.log('🎨 Checking design system conformance (front-desk v1)...');

const errors = [];

// 1. Check tokens.css header and token lock
const tokensPath = path.resolve(srcDir, 'styles/tokens.css');
if (fs.existsSync(tokensPath)) {
  const tokensContent = fs.readFileSync(tokensPath, 'utf8');
  const firstNonEmpty = tokensContent.split('\n').map(l => l.trim()).filter(Boolean)[0] || '';
  if (!firstNonEmpty.includes('EventOS design system: front-desk v1')) {
    errors.push('tokens.css must start with /* EventOS design system: front-desk v1 */');
  }

  // Token lock verification
  const tokenLockPath = path.resolve(root, '../.work/token-lock.json');
  if (fs.existsSync(tokenLockPath)) {
    try {
      const lockData = JSON.parse(fs.readFileSync(tokenLockPath, 'utf8'));
      const crypto = await import('crypto');
      const hash = crypto.default.createHash('sha256').update(tokensContent).digest('hex');
      if (lockData.tokensSha256 && hash !== lockData.tokensSha256) {
        errors.push(`Token lock violation: tokens.css SHA256 (${hash}) does not match locked hash (${lockData.tokensSha256})`);
      }
    } catch (err) {
      errors.push(`Failed to verify token lock: ${err.message}`);
    }
  }
} else {
  errors.push('tokens.css not found at client/src/styles/tokens.css');
}

// 2. Check UI components in src/ui for forbidden patterns
const bannedWords = [
  'supercharge', 'seamless', 'revolutionary', 'empower',
  'unlock', 'next-gen', 'all-in-one', 'effortless',
  'game-changing', 'cutting-edge', 'coursework', 'assignment', 'prototype'
];

function checkUiDir(dir) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      checkUiDir(fullPath);
    } else if (entry.name.endsWith('.css') || entry.name.endsWith('.jsx')) {
      const content = fs.readFileSync(fullPath, 'utf8');
      const relPath = path.relative(root, fullPath);

      // check transition: all
      if (/transition\s*:\s*all/i.test(content)) {
        errors.push(`${relPath}: Forbidden "transition: all" found`);
      }
      // check animate/transition width, height, top, left
      if (/(?:transition|animation)\s*:[^;]*(?:width|height|top|left)/i.test(content)) {
        errors.push(`${relPath}: Forbidden transition/animation of width/height/top/left`);
      }
      // check backdrop-filter or gradient in CSS modules
      if (entry.name.endsWith('.module.css')) {
        if (/gradient\s*\(/i.test(content)) {
          errors.push(`${relPath}: Forbidden gradient() found in component CSS`);
        }
        if (/backdrop-filter/i.test(content)) {
          errors.push(`${relPath}: Forbidden backdrop-filter found in component CSS`);
        }
        // check literal colors in component CSS (must use var(--...))
        const hexMatch = content.match(/#(?:[0-9a-fA-F]{3,8})\b/g);
        if (hexMatch) {
          // Allow in svg or comments or fallback var(--..., #fff)
          const nonVarHexes = hexMatch.filter(h => {
            const idx = content.indexOf(h);
            const line = content.slice(Math.max(0, idx - 40), idx + 20);
            return !line.includes('var(') && !line.includes('/*') && !line.includes('//');
          });
          if (nonVarHexes.length > 0) {
            errors.push(`${relPath}: Literal hex colors found: ${nonVarHexes.slice(0, 3).join(', ')}`);
          }
        }
      }

      // check buzzwords
      for (const word of bannedWords) {
        const regex = new RegExp(`\\b${word}\\b`, 'i');
        if (regex.test(content)) {
          errors.push(`${relPath}: Banned buzzword "${word}" found`);
        }
      }
    }
  }
}

checkUiDir(path.resolve(srcDir, 'ui'));

if (errors.length > 0) {
  console.error('❌ check:design FAILED with errors:');
  errors.forEach(e => console.error(`   - ${e}`));
  process.exit(1);
} else {
  console.log('✅ check:design PASSED: Design tokens, components, and rules verified.');
}

