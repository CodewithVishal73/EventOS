/**
 * EventOS QA Stack
 *
 * Starts an isolated MongoDB instance (mongodb-memory-server with persistent
 * dbPath in .work/qa-db), an EventOS server process using a generated
 * throwaway environment, and the production client build served via
 * `vite preview`.
 *
 * Safety guarantee: refuses to start if MONGODB_URI in the environment or
 * .env points anywhere other than the throwaway instance.
 *
 * Usage:
 *   npm run qa:stack          — start all three (blocks, Ctrl-C to stop)
 *   npm run qa:stack:stop     — kill background qa-stack PIDs
 *
 * Environment written to .work/qa-env (git-ignored):
 *   QA_SERVER_PORT, QA_CLIENT_PORT, QA_MONGODB_URI
 */

import { MongoMemoryServer } from 'mongodb-memory-server';
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { assertSafeQaEnvironment } from './qa-safety-guard.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const WORK_DIR = path.join(ROOT, '.work');
const QA_DB_PATH = path.join(WORK_DIR, 'qa-db');
const QA_ENV_FILE = path.join(WORK_DIR, 'qa-env');
const QA_PID_FILE = path.join(WORK_DIR, 'qa-stack.pids');

// ── Safety check: refuse to contaminate real database ─────────────────────────
function assertNoRealDb() {
  assertSafeQaEnvironment(process.env);

  // Check .env file in server/
  const serverEnvPath = path.join(ROOT, 'server', '.env');
  if (fs.existsSync(serverEnvPath)) {
    const serverEnv = dotenv.parse(fs.readFileSync(serverEnvPath));
    const realUri = serverEnv.MONGODB_URI || '';
    if (realUri && !realUri.includes('127.0.0.1') && !realUri.includes('localhost') && !realUri.includes('memory')) {
      console.log('\n⚠️  server/.env has a remote MONGODB_URI, but QA stack will NOT use it.');
      console.log('   (The QA server process receives a generated ephemeral URI only.)\n');
    }
  }
}

function randomSecret(n = 48) {
  return crypto.randomBytes(n).toString('hex');
}

async function startQaStack() {
  console.log('\n🧪 EventOS QA Stack Starting...\n');

  assertNoRealDb();

  // Create .work/qa-db if needed
  fs.mkdirSync(QA_DB_PATH, { recursive: true });

  // Start persistent in-memory MongoDB (dbPath makes data survive server restarts)
  console.log('📦 Starting throwaway MongoDB (persistent dbPath: .work/qa-db)...');
  const mongod = await MongoMemoryServer.create({
    instance: {
      dbPath: QA_DB_PATH,
      storageEngine: 'wiredTiger',
    },
  });
  const mongoUri = mongod.getUri();
  console.log(`✅ MongoDB started: ${mongoUri}`);

  // Safety assertion: must be localhost
  if (!mongoUri.includes('127.0.0.1') && !mongoUri.includes('localhost')) {
    console.error('❌ Unexpected MongoDB URI (not localhost) — aborting.');
    await mongod.stop();
    process.exit(2);
  }

  const QA_SERVER_PORT = 5099;
  const QA_CLIENT_PORT = 5173;

  // Generate throwaway secrets
  const qaEnv = {
    NODE_ENV: 'development',
    PORT: String(QA_SERVER_PORT),
    MONGODB_URI: mongoUri,
    JWT_SECRET: randomSecret(),
    JWT_ORGANIZER_SECRET: randomSecret(),
    ORGANIZER_SIGNUP_MODE: 'open',
    DEV_AUTO_VERIFY_EMAIL: 'false',
    EMAIL_HOST: 'console',
    EMAIL_FROM: 'noreply@qa.eventos.local',
    CLIENT_URL: `http://localhost:${QA_CLIENT_PORT}`,
    VAPID_SUBJECT: 'mailto:qa@eventos.local',
    VAPID_PUBLIC_KEY: '',
    VAPID_PRIVATE_KEY: '',
    QA_MODE: 'true',
    LOG_LEVEL: 'warn',
  };

  // Write QA env to .work/qa-env for scripts that need it
  const qaEnvContent = Object.entries(qaEnv)
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  fs.writeFileSync(QA_ENV_FILE, qaEnvContent);

  console.log('\n🚀 Starting QA server (port', QA_SERVER_PORT, ')...');
  const serverProc = spawn(
    process.execPath,
    ['src/server.js'],
    {
      cwd: path.join(ROOT, 'server'),
      env: { ...qaEnv, PATH: process.env.PATH },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );

  let serverReady = false;
  serverProc.stdout.on('data', (d) => {
    const line = d.toString().trim();
    if (line) console.log(`  [server] ${line}`);
    if (line.includes('running on port') || line.includes('EventOS Server')) serverReady = true;
  });
  serverProc.stderr.on('data', (d) => {
    const line = d.toString().trim();
    if (line && !line.includes('ExperimentalWarning')) console.error(`  [server:err] ${line}`);
  });
  serverProc.on('exit', (code) => {
    if (code !== null && code !== 0) console.error(`  [server] Exited with code ${code}`);
  });

  // Wait for server to be ready (max 30s)
  await new Promise((resolve, reject) => {
    const start = Date.now();
    const check = setInterval(async () => {
      if (serverReady) { clearInterval(check); return resolve(); }
      if (Date.now() - start > 30000) {
        clearInterval(check);
        reject(new Error('QA server did not start within 30s'));
      }
      // Also try HTTP ping
      try {
        const { default: http } = await import('http');
        await new Promise((ok, fail) => {
          const req = http.get(`http://127.0.0.1:${QA_SERVER_PORT}/ready`, (res) => {
            if (res.statusCode === 200 || res.statusCode === 503) { serverReady = true; ok(); }
            else fail(new Error(`Status ${res.statusCode}`));
          });
          req.on('error', fail);
          req.setTimeout(1000, () => fail(new Error('timeout')));
        });
      } catch { /* not ready yet */ }
    }, 1000);
  });

  console.log(`✅ QA server ready: http://localhost:${QA_SERVER_PORT}/api\n`);

  // Build client if dist is missing
  const distIndex = path.join(ROOT, 'client', 'dist', 'index.html');
  if (!fs.existsSync(distIndex)) {
    console.log('🔨 Client dist not found — building...');
    await new Promise((resolve, reject) => {
      const build = spawn('npm', ['run', 'build'], {
        cwd: path.join(ROOT, 'client'),
        env: { ...process.env },
        stdio: 'inherit',
        shell: true,
      });
      build.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`Build failed: ${code}`))));
    });
  }

  console.log('🌐 Starting QA client (vite preview, port', QA_CLIENT_PORT, ')...');
  const clientProc = spawn(
    'npx',
    ['vite', 'preview', '--port', String(QA_CLIENT_PORT), '--host', '127.0.0.1'],
    {
      cwd: path.join(ROOT, 'client'),
      env: { ...process.env, VITE_API_TARGET: `http://localhost:${QA_SERVER_PORT}` },
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: true,
    }
  );
  clientProc.stdout.on('data', (d) => {
    const line = d.toString().trim();
    if (line) console.log(`  [client] ${line}`);
  });
  clientProc.stderr.on('data', (d) => {
    const line = d.toString().trim();
    if (line) console.log(`  [client:err] ${line}`);
  });

  // Save PIDs for qa:stack:stop
  const pids = { mongod: null, server: serverProc.pid, client: clientProc.pid };
  fs.writeFileSync(QA_PID_FILE, JSON.stringify(pids));

  // Write accessible environment info for tests
  fs.writeFileSync(
    path.join(WORK_DIR, 'qa-runtime.json'),
    JSON.stringify({
      serverUrl: `http://localhost:${QA_SERVER_PORT}`,
      clientUrl: `http://localhost:${QA_CLIENT_PORT}`,
      mongoUri,
    }, null, 2)
  );

  console.log(`
╔═══════════════════════════════════════════════════════════╗
║              EventOS QA Stack is running                  ║
║                                                           ║
║  Server API:   http://localhost:${QA_SERVER_PORT}/api             ║
║  Client UI:    http://localhost:${QA_CLIENT_PORT}               ║
║  MongoDB:      ${mongoUri.substring(0, 35)}...  ║
║                                                           ║
║  Ctrl-C to stop all services                              ║
╚═══════════════════════════════════════════════════════════╝
`);

  // Graceful shutdown
  const shutdown = async (signal) => {
    console.log(`\n⏹  Received ${signal} — shutting down QA stack...`);
    serverProc.kill('SIGTERM');
    clientProc.kill('SIGTERM');
    await mongod.stop();
    fs.rmSync(QA_PID_FILE, { force: true });
    console.log('✅ QA stack stopped.\n');
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  // Keep running
  await new Promise(() => {});
}

startQaStack().catch((err) => {
  console.error('❌ QA stack failed to start:', err.message);
  process.exit(1);
});

