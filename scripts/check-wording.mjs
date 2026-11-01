import fs from 'fs';
import path from 'path';

// Directories and files to scan per 1.5:
// src, public, README, docs, package.json, manifest
// (not .work, node_modules or test fixtures)

const PROHIBITED_PATTERNS = [
  /\bproject\b/i,
  /\b(class|course|homework|student|academic)\s+assignment\b/i,
  /\bcoursework\b/i,
  /\bcollege project\b/i,
  /\bstudent project\b/i,
  /\bprototype\b/i,
  /\bdemo\b/i,
  /\bsample\b/i,
  /\bdummy\b/i,
  /\blorem\b/i,
  /\bproof of concept\b/i,
  /\bAI-generated\b/i,
  /\bClaude\b/i,
  /\bAntigravity\b/i,
  /\bCopilot\b/i,
  /\bChatGPT\b/i,
  /\bTODO\b/,
  /\bFIXME\b/,
  /\b\d+,\d+\+\s*(passes|tickets|attendees|users|fests|events)\b/i,
  /\b\d+\+\s*(colleges|fests|institutions)\b/i,
];

// Files or extensions to ignore
const IGNORED_PATHS = [
  'node_modules',
  '.work',
  '.git',
  'dist',
  'build',
  'coverage',
  '.system_generated',
  'test',
  'tests',
  '__tests__',
  'fixtures',
  'package-lock.json',
];

function shouldIgnore(filePath) {
  const norm = filePath.replace(/\\/g, '/');
  return IGNORED_PATHS.some((p) => norm.includes(`/${p}/`) || norm.startsWith(`${p}/`) || norm === p);
}

function scanFile(filePath) {
  if (shouldIgnore(filePath)) return [];
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n');
  const violations = [];

  lines.forEach((line, lineIdx) => {
    // Strip HTML placeholder attributes as allowed by G1/1.5 ("ignore HTML placeholder attributes")
    let cleanLine = line.replace(/placeholder=["'][^"']*["']/gi, '');

    // Allow native JS .prototype property access (not describing the product as a prototype)
    cleanLine = cleanLine.replace(/\.prototype\b/g, '');

    // Allow operational and security terms (e.g. mass assignment security, volunteer task assignment)
    cleanLine = cleanLine.replace(/\b(mass|volunteer|staff|incident|task|duty)\s+assignment\b/gi, '');

    for (const pattern of PROHIBITED_PATTERNS) {
      if (pattern.test(cleanLine)) {
        violations.push({
          file: filePath,
          line: lineIdx + 1,
          matched: pattern.toString(),
          text: line.trim(),
        });
      }
    }
  });

  return violations;
}

function scanDir(dir) {
  let results = [];
  if (!fs.existsSync(dir)) return results;
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (shouldIgnore(fullPath)) continue;

    if (entry.isDirectory()) {
      results = results.concat(scanDir(fullPath));
    } else if (entry.isFile()) {
      results = results.concat(scanFile(fullPath));
    }
  }

  return results;
}

const targets = [
  'client/src',
  'client/public',
  'server/src',
  'docs',
  'README.md',
  'package.json',
  'client/package.json',
  'server/package.json',
];

let allViolations = [];

for (const target of targets) {
  if (fs.existsSync(target)) {
    const stat = fs.statSync(target);
    if (stat.isDirectory()) {
      allViolations = allViolations.concat(scanDir(target));
    } else {
      allViolations = allViolations.concat(scanFile(target));
    }
  }
}

console.log('='.repeat(60));
console.log('EventOS Wording & Guardrail Linter');
console.log('='.repeat(60));

if (allViolations.length === 0) {
  console.log('✅ PASS: No prohibited wording or dummy data patterns found.');
  process.exit(0);
} else {
  console.log(`❌ FAIL: Found ${allViolations.length} prohibited wording instances:\n`);
  const grouped = {};
  for (const v of allViolations) {
    grouped[v.file] = grouped[v.file] || [];
    grouped[v.file].push(v);
  }

  for (const [file, items] of Object.entries(grouped)) {
    console.log(`\n📄 ${file} (${items.length} violations):`);
    items.slice(0, 5).forEach((item) => {
      console.log(`   Line ${item.line} [${item.matched}]: ${item.text.slice(0, 100)}`);
    });
    if (items.length > 5) {
      console.log(`   ... and ${items.length - 5} more in this file`);
    }
  }

  console.log('\nPlease clean the above instances per G1 and G4.');
  process.exit(1);
}
