import { wcagContrast } from 'culori';

console.log('👁️  Checking WCAG contrast ratios in tokens.css...');

const pairs = [
  { name: 'ink on paper', fg: '#0D0D0D', bg: '#FEFDFB', min: 4.5 },
  { name: 'ink-2 (body) on paper', fg: '#292929', bg: '#FEFDFB', min: 4.5 },
  { name: 'muted on paper', fg: '#525252', bg: '#FEFDFB', min: 4.5 },
  { name: 'accent on paper', fg: '#00746D', bg: '#FEFDFB', min: 4.5 },
  { name: 'accent-soft-ink on accent-soft', fg: '#022D2B', bg: '#C3F3EF', min: 4.5 },
  { name: 'danger on paper', fg: '#A52A26', bg: '#FEFDFB', min: 4.5 },
  { name: 'danger-soft-ink on danger-soft', fg: '#691211', bg: '#FFE7E4', min: 4.5 },
  { name: 'border-strong on paper', fg: '#868686', bg: '#FEFDFB', min: 3.0 },
  { name: 'on-ink on ink', fg: '#FEFDFB', bg: '#0D0D0D', min: 4.5 },
  { name: 'on-ink-2 on ink', fg: '#D6D6D6', bg: '#0D0D0D', min: 4.5 },
];

let failed = false;

for (const pair of pairs) {
  const ratio = wcagContrast(pair.fg, pair.bg);
  const pass = ratio >= pair.min;
  const status = pass ? '✓' : '✗';
  console.log(`  ${status} ${pair.name}: ${ratio.toFixed(2)}:1 (required >= ${pair.min}:1)`);
  if (!pass) failed = true;
}

if (failed) {
  console.error('\n❌ Contrast check failed: one or more token pairs do not meet WCAG threshold.');
  process.exit(1);
} else {
  console.log('\n✅ check:contrast PASSED: All token pairs meet or exceed WCAG requirements.');
}

