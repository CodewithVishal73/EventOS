import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_SRC = path.resolve(__dirname, '../src');
const MANIFEST_PATH = path.resolve(__dirname, 'ui-parity-manifest.json');

function getAllFiles(dir, exts = ['.jsx', '.js']) {
  let results = [];
  const list = fs.readdirSync(dir);
  for (const file of list) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      if (file !== 'node_modules' && file !== '__tests__' && file !== 'dist') {
        results = results.concat(getAllFiles(fullPath, exts));
      }
    } else {
      if (exts.some(ext => file.endsWith(ext))) {
        results.push(fullPath);
      }
    }
  }
  return results;
}

export function extractParityData() {
  const files = getAllFiles(CLIENT_SRC);

  // 1. Route paths from App.jsx
  const appPath = path.join(CLIENT_SRC, 'App.jsx');
  const appContent = fs.readFileSync(appPath, 'utf8');
  const routeRegex = /<Route[^>]*\spath=["']([^"']+)["']/g;
  const routes = new Set();
  let match;
  while ((match = routeRegex.exec(appContent)) !== null) {
    if (!match[1].startsWith('/__design')) {
      routes.add(match[1]);
    }
  }

  // 2. API calls, form fields, and data-testids
  const apiCalls = new Set();
  const formFieldNames = new Set();
  const dataTestIds = new Set();

  const apiRegex = /\b(?:api|axios)\.(get|post|put|delete|patch)\s*\(\s*(['"`])([^'"`]+)\2/g;
  // Also match template literals like api.get(`/events/${id}`) -> normalize ${...} to :param
  const templateApiRegex = /\b(?:api|axios)\.(get|post|put|delete|patch)\s*\(\s*`([^`]+)`/g;

  const testIdRegex = /data-testid=(?:["']([^"']+)["']|\{["']([^"']+)["']\})/g;
  const nameRegex = /<(?:input|select|textarea)[^>]*\sname=(?:["']([^"']+)["']|\{["']([^"']+)["']\})/g;

  for (const file of files) {
    const code = fs.readFileSync(file, 'utf8');

    // API calls (string literals)
    while ((match = apiRegex.exec(code)) !== null) {
      const method = match[1].toUpperCase();
      let url = match[3];
      // strip query strings or normalize
      apiCalls.add(`${method} ${url}`);
    }

    // API calls (template literals)
    while ((match = templateApiRegex.exec(code)) !== null) {
      const method = match[1].toUpperCase();
      let rawUrl = match[2];
      // Normalize ${...}
      let normalized = rawUrl.replace(/\$\{[^}]+\}/g, ':param');
      apiCalls.add(`${method} ${normalized}`);
    }

    // data-testid
    while ((match = testIdRegex.exec(code)) !== null) {
      dataTestIds.add(match[1] || match[2]);
    }

    // Form field names
    while ((match = nameRegex.exec(code)) !== null) {
      formFieldNames.add(match[1] || match[2]);
    }
  }

  return {
    routes: Array.from(routes).sort(),
    apiCalls: Array.from(apiCalls).sort(),
    formFieldNames: Array.from(formFieldNames).sort(),
    dataTestIds: Array.from(dataTestIds).sort(),
  };
}

// If executed directly
const isDirectRun = process.argv[1] === fileURLToPath(import.meta.url);
if (isDirectRun) {
  const current = extractParityData();
  const isUpdate = process.argv.includes('--update') || !fs.existsSync(MANIFEST_PATH);

  if (isUpdate) {
    fs.writeFileSync(MANIFEST_PATH, JSON.stringify(current, null, 2), 'utf8');
    console.log(`✅ UI Parity Manifest saved (${current.routes.length} routes, ${current.apiCalls.length} API calls, ${current.formFieldNames.length} form fields, ${current.dataTestIds.length} data-testids)`);
    process.exit(0);
  }

  const baseline = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  let hasDiff = false;

  const compare = (category, baseList, currList) => {
    const baseSet = new Set(baseList);
    const currSet = new Set(currList);
    const missing = baseList.filter(item => !currSet.has(item));
    const added = currList.filter(item => !baseSet.has(item));

    if (missing.length > 0 || added.length > 0) {
      hasDiff = true;
      console.error(`\n❌ UI Parity Difference in ${category}:`);
      if (missing.length > 0) {
        console.error(`   Missing from baseline (${missing.length}):`);
        missing.forEach(m => console.error(`     - ${m}`));
      }
      if (added.length > 0) {
        console.error(`   Added beyond baseline (${added.length}):`);
        added.forEach(a => console.error(`     + ${a}`));
      }
    }
  };

  compare('Routes', baseline.routes, current.routes);
  compare('API Calls', baseline.apiCalls, current.apiCalls);
  compare('Form Field Names', baseline.formFieldNames, current.formFieldNames);
  compare('data-testid Attributes', baseline.dataTestIds, current.dataTestIds);

  if (hasDiff) {
    console.error('\n❌ check:ui-parity FAILED: Client markup/code altered parity contracts.');
    process.exit(1);
  } else {
    console.log(`✅ check:ui-parity PASSED: All ${current.routes.length} routes, ${current.apiCalls.length} API calls, ${current.formFieldNames.length} form fields, and ${current.dataTestIds.length} testids match baseline.`);
  }
}

