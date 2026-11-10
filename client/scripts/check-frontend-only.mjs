import { execSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');

// Logic files and directories under client/ that must not be changed beyond formatting
const LOGIC_PATTERNS = [
  'client/src/context/',
  'client/src/hooks/',
  'client/src/lib/',
  'client/vite.config.js',
  'client/src/sw-',
  'client/src/registerServiceWorker',
];

function checkFrontendOnly() {
  console.log('🔍 Checking frontend-only boundary and logic immutability...\n');

  // Check changed files against git status (working tree + staged)
  // Also compare against origin/main or HEAD
  let statusOutput = '';
  try {
    statusOutput = execSync('git status --porcelain', { cwd: ROOT, encoding: 'utf8' });
  } catch (err) {
    console.error('Failed to get git status:', err.message);
    process.exit(1);
  }

  const lines = statusOutput.split('\n').filter(Boolean);
  const changedFiles = [];

  for (const line of lines) {
    const file = line.substring(3).trim();
    if (file && !file.startsWith('.work') && !file.startsWith('.agent')) {
      changedFiles.push(file);
    }
  }

  let violations = [];

  // Check 1: Nothing outside client/ can be modified (except docs/ allowed for documentation)
  for (const file of changedFiles) {
    const normalized = file.replace(/\\/g, '/');
    if (!normalized.startsWith('client/') && !normalized.startsWith('docs/')) {
      violations.push(`[BOUNDARY VIOLATION] File outside client/ modified: ${normalized}`);
    }
  }

  // Check 2: Logic files in client/ must not change beyond whitespace/formatting
  for (const file of changedFiles) {
    const normalized = file.replace(/\\/g, '/');
    const isLogic = LOGIC_PATTERNS.some(pat => normalized.startsWith(pat));
    if (isLogic) {
      // Check if git diff ignoring whitespace has changes
      try {
        const diff = execSync(`git diff -w -b --ignore-blank-lines -- "${file}"`, { cwd: ROOT, encoding: 'utf8' });
        if (diff.trim().length > 0) {
          violations.push(`[LOGIC VIOLATION] Logic file modified beyond formatting: ${normalized}`);
        }
      } catch {
        violations.push(`[LOGIC VIOLATION] Could not verify diff for logic file: ${normalized}`);
      }
    }
  }

  if (violations.length > 0) {
    console.error('❌ check:frontend-only FAILED:');
    violations.forEach(v => console.error(`   ${v}`));
    process.exit(1);
  } else {
    console.log('✅ check:frontend-only PASSED: Zero changes outside client/ and zero logic files altered beyond formatting.');
  }
}

checkFrontendOnly();

