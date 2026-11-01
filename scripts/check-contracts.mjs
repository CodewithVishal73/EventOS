import fs from 'fs';
import path from 'path';

// 1. Load server routes from inventory_raw.json
const inventoryRaw = JSON.parse(fs.readFileSync('.work/inventory_raw.json', 'utf8'));
const serverRoutes = inventoryRaw.serverRoutes; // [{ method, path, auth, audience, permission, validated, source }]

// 2. Scan client files for api.* calls
function scanDir(dir, fileList = []) {
  if (!fs.existsSync(dir)) return fileList;
  const items = fs.readdirSync(dir);
  for (const item of items) {
    const full = path.join(dir, item);
    if (fs.statSync(full).isDirectory()) {
      scanDir(full, fileList);
    } else if (item.endsWith('.jsx') || (item.endsWith('.js') && !item.includes('.test.'))) {
      fileList.push(full);
    }
  }
  return fileList;
}

const clientFiles = scanDir('./client/src');

const clientCalls = [];

for (const file of clientFiles) {
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n');

  lines.forEach((line, idx) => {
    // Match patterns like api.get('/...', api.post(`/...
    const matches = line.matchAll(/api\.(get|post|put|patch|delete)\s*\(\s*([`'"])(.*?)\2/g);
    for (const m of matches) {
      const method = m[1].toUpperCase();
      let rawUrl = m[3].trim();

      // Normalize template variables
      // e.g. `/events/${id}/schedule` -> `/events/:id/schedule`
      const normalizedPath = rawUrl
        .split('?')[0] // remove query string
        .replace(/\$\{[^}]+\}/g, ':id')
        .replace(/\/+/g, '/');

      clientCalls.push({
        method,
        rawUrl,
        normalizedPath: normalizedPath.startsWith('/') ? normalizedPath : '/' + normalizedPath,
        file: file.replace(/\\/g, '/'),
        line: idx + 1,
      });
    }
  });
}

console.log(`Found ${clientCalls.length} API calls in client code.`);

// 3. Match each client call against server routes
const contractIssues = [];
const matchedServerPaths = new Set();

function normalizeRoutePattern(serverPath) {
  return serverPath
    .replace(/\/api/, '')
    .replace(/:[a-zA-Z0-9_]+/g, ':id')
    .replace(/\/+/g, '/');
}

const serverPatterns = serverRoutes.map((r) => ({
  ...r,
  normalized: normalizeRoutePattern(r.path),
}));

for (const call of clientCalls) {
  const normClient = call.normalizedPath.replace(/\/+/g, '/');

  // Find exact method + path match
  const match = serverPatterns.find((sp) => {
    return sp.method === call.method && sp.normalized === normClient;
  });

  if (match) {
    matchedServerPaths.add(`${match.method} ${match.path}`);
  } else {
    // Check if path exists under different method
    const pathOnlyMatch = serverPatterns.find((sp) => sp.normalized === normClient);
    if (pathOnlyMatch) {
      contractIssues.push({
        type: 'METHOD_MISMATCH',
        clientCall: `${call.method} ${call.rawUrl}`,
        expectedMethod: pathOnlyMatch.method,
        serverRoute: `${pathOnlyMatch.method} ${pathOnlyMatch.path}`,
        source: `${call.file}:${call.line}`,
      });
    } else {
      // Check for namespace issues like /events/:id/documents vs /organizer/events/:id/documents
      contractIssues.push({
        type: 'UNMATCHED_ENDPOINT',
        clientCall: `${call.method} ${call.rawUrl}`,
        normalized: normClient,
        source: `${call.file}:${call.line}`,
      });
    }
  }
}

console.log(`Contract Audit Results:`);
console.log(`- Matched calls: ${matchedServerPaths.size} unique endpoints`);
console.log(`- Unmatched or mismatched calls: ${contractIssues.length}`);

// Generate Contract Audit section
let auditMd = `\n## 4. Contract Audit & Client-Server Route Alignment\n\n`;
auditMd += `Audit date: ${new Date().toISOString()}\n`;
auditMd += `Total client API invocations scanned: ${clientCalls.length}\n\n`;

if (contractIssues.length === 0) {
  auditMd += `✅ All client API calls match existing server endpoints and HTTP methods.\n\n`;
} else {
  auditMd += `### Identified Discrepancies & Anomalies\n\n`;
  auditMd += `| Type | Client Call | Location | Details |\n`;
  auditMd += `|---|---|---|---|\n`;
  for (const issue of contractIssues) {
    auditMd += `| \`${issue.type}\` | \`${issue.clientCall}\` | \`${issue.source}\` | ${issue.serverRoute ? `Server expects \`${issue.serverRoute}\`` : 'No matching server route'} |\n`;
  }
}

// Append or update in .work/AUDIT_REGISTER.md
let registerContent = fs.readFileSync('.work/AUDIT_REGISTER.md', 'utf8');
if (registerContent.includes('## 4. Contract Audit')) {
  registerContent = registerContent.split('## 4. Contract Audit')[0] + auditMd;
} else {
  registerContent += auditMd;
}

fs.writeFileSync('.work/AUDIT_REGISTER.md', registerContent);
console.log('Contract audit findings recorded in .work/AUDIT_REGISTER.md');

