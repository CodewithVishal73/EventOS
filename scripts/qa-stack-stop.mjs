/**
 * Stops running QA stack processes using recorded PIDs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PID_FILE = path.join(ROOT, '.work', 'qa-stack.pids');

if (fs.existsSync(PID_FILE)) {
  try {
    const data = JSON.parse(fs.readFileSync(PID_FILE, 'utf8'));
    for (const [name, pid] of Object.entries(data)) {
      if (pid) {
        try {
          process.kill(pid, 'SIGTERM');
          console.log(`Stopped ${name} (PID ${pid})`);
        } catch (e) {
          // Process might already be dead
        }
      }
    }
    fs.rmSync(PID_FILE, { force: true });
  } catch (err) {
    console.error('Error reading PID file:', err.message);
  }
} else {
  console.log('No active QA stack PID file found.');
}

