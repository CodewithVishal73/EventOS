/**
 * server/scripts/gen-keys.js
 * Generates an ECDSA P-256 (secp256r1) key pair for EventOS cryptographic signing.
 * Output can be copied into server/.env or saved to a local gitignored file.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
  namedCurve: 'prime256v1', // P-256
  publicKeyEncoding: {
    type: 'spki',
    format: 'pem',
  },
  privateKeyEncoding: {
    type: 'pkcs8',
    format: 'pem',
  },
});

// Calculate key ID (SHA-256 fingerprint of the public key)
const keyId = crypto.createHash('sha256').update(publicKey).digest('hex').slice(0, 16);

console.log('================================================================');
console.log(`🔐 Generated ECDSA P-256 Key Pair (Key ID: ${keyId})`);
console.log('================================================================\n');

// Format keys as single-line strings for .env or print full PEM
const privSingleLine = privateKey.replace(/\r?\n/g, '\\n');
const pubSingleLine = publicKey.replace(/\r?\n/g, '\\n');

console.log('Copy these lines into your server/.env file:\n');
console.log(`EVENT_SIGNING_KEY_ID=${keyId}`);
console.log(`EVENT_SIGNING_PRIVATE_KEY="${privSingleLine}"`);
console.log(`EVENT_SIGNING_PUBLIC_KEY="${pubSingleLine}"\n`);
console.log('================================================================');

// Optionally write to local gitignored keys directory for convenience
const keysDir = path.resolve(__dirname, '../.keys');
try {
  if (!fs.existsSync(keysDir)) {
    fs.mkdirSync(keysDir, { recursive: true });
  }
  fs.writeFileSync(path.join(keysDir, 'private.pem'), privateKey, { mode: 0o600 });
  fs.writeFileSync(path.join(keysDir, 'public.pem'), publicKey, { mode: 0o644 });
  console.log(`Keys also written locally to: ${keysDir}`);
  console.log('Note: .keys directory is gitignored and will never be committed.');
} catch (err) {
  // Ignore filesystem errors if directory creation fails
}

