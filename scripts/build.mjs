import fs from 'fs';
import { execSync } from 'child_process';

console.log('Building EventOS production client...');
execSync('npm --prefix client run build', { stdio: 'inherit' });

if (fs.existsSync('client/dist')) {
  fs.cpSync('client/dist', 'dist', { recursive: true });
  console.log('Successfully prepared dist/ for deployment.');
}
