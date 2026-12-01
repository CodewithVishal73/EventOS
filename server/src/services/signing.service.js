/**
 * server/src/services/signing.service.js
 * Cryptographic signing and verification engine for EventOS.
 * - Algorithm: ECDSA with curve P-256 (prime256v1 / secp256r1) and SHA-256.
 * - Signature Encoding: IEEE P1363 (64 bytes raw r||s), binary-compatible with WebCrypto SubtleCrypto.
 * - Canonical JSON Serialization: deterministic key order across nested objects and arrays.
 * - Compact QR Encoding: base64url(payload) + '.' + base64url(signature).
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ── Canonical JSON Serialization ─────────────────────────────────────────────

export function canonicalJsonStringify(obj) {
  if (obj === null || typeof obj !== 'object') {
    return JSON.stringify(obj);
  }
  if (Array.isArray(obj)) {
    return '[' + obj.map(canonicalJsonStringify).join(',') + ']';
  }
  const sortedKeys = Object.keys(obj).sort();
  const entries = sortedKeys.map(
    (key) => `${JSON.stringify(key)}:${canonicalJsonStringify(obj[key])}`
  );
  return '{' + entries.join(',') + '}';
}

// ── Base64URL Encoding Utilities ─────────────────────────────────────────────

export function base64urlEncode(data) {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function base64urlDecode(str) {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  return Buffer.from(base64, 'base64');
}

// ── Key Pair Initialization ──────────────────────────────────────────────────

let cachedPrivateKey = null;
let cachedPublicKey = null;
let cachedKeyId = null;

function loadKeys() {
  if (cachedPrivateKey && cachedPublicKey) {
    return { privateKey: cachedPrivateKey, publicKey: cachedPublicKey, keyId: cachedKeyId };
  }

  let privPem = process.env.EVENT_SIGNING_PRIVATE_KEY;
  let pubPem = process.env.EVENT_SIGNING_PUBLIC_KEY;
  let keyId = process.env.EVENT_SIGNING_KEY_ID;

  // Normalize PEMs (handle surrounding quotes, whitespace, and escaped newlines)
  if (privPem) {
    privPem = privPem.trim().replace(/^["']|["']$/g, '').replace(/\\n/g, '\n').trim();
  }
  if (pubPem) {
    pubPem = pubPem.trim().replace(/^["']|["']$/g, '').replace(/\\n/g, '\n').trim();
  }
  if (keyId) {
    keyId = keyId.trim().replace(/^["']|["']$/g, '');
  }

  // Fallback: check local gitignored .keys directory
  if (!privPem || !pubPem) {
    try {
      const keysDir = path.resolve(__dirname, '../../.keys');
      const privPath = path.join(keysDir, 'private.pem');
      const pubPath = path.join(keysDir, 'public.pem');
      if (fs.existsSync(privPath) && fs.existsSync(pubPath)) {
        privPem = fs.readFileSync(privPath, 'utf8');
        pubPem = fs.readFileSync(pubPath, 'utf8');
      }
    } catch {
      // Ignore file read error
    }
  }

  // Production check: fail fast if keys are missing
  if (!privPem || !pubPem) {
    if (process.env.NODE_ENV === 'production') {
      console.error('\n❌ FATAL: EVENT_SIGNING_PRIVATE_KEY and EVENT_SIGNING_PUBLIC_KEY must be set in production!');
      console.error('   Generate them via: npm run gen:keys\n');
      process.exit(1);
    }

    // In dev / test: generate an ephemeral key pair with a loud warning
    console.warn('\n⚠️  WARNING: EVENT_SIGNING_PRIVATE_KEY not configured. Generating ephemeral in-memory ECDSA P-256 key pair.');
    console.warn('   Run "npm run gen:keys" and add the keys to server/.env for stable offline verification.\n');

    const generated = crypto.generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });

    privPem = generated.privateKey;
    pubPem = generated.publicKey;
  }

  cachedPrivateKey = privPem;
  cachedPublicKey = pubPem;

  if (!keyId) {
    cachedKeyId = crypto.createHash('sha256').update(pubPem).digest('hex').slice(0, 16);
  } else {
    cachedKeyId = keyId;
  }

  return { privateKey: cachedPrivateKey, publicKey: cachedPublicKey, keyId: cachedKeyId };
}

// ── Public API ───────────────────────────────────────────────────────────────

export function getPublicKey() {
  const { publicKey } = loadKeys();
  return publicKey;
}

export function getKeyId() {
  const { keyId } = loadKeys();
  return keyId;
}

/**
 * Signs a payload (object or string) with ECDSA P-256 SHA-256 in IEEE P1363 (64 bytes).
 * @param {object|string} payload 
 * @returns {string} base64url encoded signature
 */
export function sign(payload) {
  const { privateKey } = loadKeys();
  const data = typeof payload === 'object' ? canonicalJsonStringify(payload) : String(payload);
  const dataBuf = Buffer.from(data, 'utf8');

  const rawSig = crypto.sign('SHA256', dataBuf, {
    key: privateKey,
    dsaEncoding: 'ieee-p1363', // 64 bytes raw (r || s), WebCrypto compatible
  });

  return base64urlEncode(rawSig);
}

/**
 * Verifies an ECDSA P-256 SHA-256 IEEE P1363 signature over a payload.
 * @param {object|string} payload 
 * @param {string} signatureBase64url 
 * @param {string} [publicKeyPem] 
 * @returns {boolean}
 */
export function verify(payload, signatureBase64url, publicKeyPem = null) {
  try {
    const pubKey = publicKeyPem || getPublicKey();
    const data = typeof payload === 'object' ? canonicalJsonStringify(payload) : String(payload);
    const dataBuf = Buffer.from(data, 'utf8');
    const sigBuf = base64urlDecode(signatureBase64url);

    return crypto.verify(
      'SHA256',
      dataBuf,
      {
        key: pubKey,
        dsaEncoding: 'ieee-p1363',
      },
      sigBuf
    );
  } catch {
    return false;
  }
}

/**
 * Compact signed QR encoding: base64url(payloadJson) + '.' + base64url(signature)
 * @param {object} payloadObj 
 * @returns {string} Compact string < 900 chars
 */
export function signCompact(payloadObj) {
  const canonicalJson = canonicalJsonStringify(payloadObj);
  const payloadB64 = base64urlEncode(canonicalJson);
  const sigB64 = sign(canonicalJson);

  return `${payloadB64}.${sigB64}`;
}

/**
 * Decodes and verifies a compact signed QR string.
 * @param {string} compactStr 
 * @param {string} [publicKeyPem] 
 * @returns {{ valid: boolean, payload: object|null, reason?: string }}
 */
export function verifyCompact(compactStr, publicKeyPem = null) {
  if (typeof compactStr !== 'string' || !compactStr.includes('.')) {
    return { valid: false, payload: null, reason: 'Invalid compact QR format: missing separator' };
  }

  const parts = compactStr.split('.');
  if (parts.length !== 2) {
    return { valid: false, payload: null, reason: 'Invalid compact QR format: expected payload.signature' };
  }

  const [payloadB64, sigB64] = parts;

  let payload;
  try {
    const jsonStr = base64urlDecode(payloadB64).toString('utf8');
    payload = JSON.parse(jsonStr);
  } catch {
    return { valid: false, payload: null, reason: 'Could not parse payload JSON' };
  }

  const canonicalJson = canonicalJsonStringify(payload);
  const isValid = verify(canonicalJson, sigB64, publicKeyPem);

  if (!isValid) {
    return { valid: false, payload, reason: 'Cryptographic signature verification failed (tampered data)' };
  }

  return { valid: true, payload };
}

