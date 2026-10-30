/**
 * client/src/lib/verify.js
 * Browser-native WebCrypto (SubtleCrypto) ECDSA P-256 signature verification.
 * Enables zero-internet device verification of Event Packs, signed QR tickets, and QR updates.
 */

// ── Canonical JSON Serialization (mirrors server) ────────────────────────────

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

// ── Binary & Base64URL Helpers ───────────────────────────────────────────────

export function base64urlToBytes(str) {
  let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) {
    b64 += '=';
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function bytesToBase64url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function pemToSpkiBytes(pem) {
  const b64 = pem
    .replace(/-----BEGIN PUBLIC KEY-----|\r?\n|-----END PUBLIC KEY-----/g, '')
    .trim();
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// Key cache to avoid re-importing identical public keys
const keyCache = new Map();

export async function importPublicKey(pemString) {
  if (keyCache.has(pemString)) {
    return keyCache.get(pemString);
  }

  const cryptoObj = window.crypto || globalThis.crypto;
  const spkiBytes = pemToSpkiBytes(pemString);

  const key = await cryptoObj.subtle.importKey(
    'spki',
    spkiBytes,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify']
  );

  keyCache.set(pemString, key);
  return key;
}

// ── SHA-256 Digest ───────────────────────────────────────────────────────────

export async function computeSha256(payload) {
  const cryptoObj = window.crypto || globalThis.crypto;
  const str = typeof payload === 'object' ? canonicalJsonStringify(payload) : String(payload);
  const data = new TextEncoder().encode(str);
  const digestBuf = await cryptoObj.subtle.digest('SHA-256', data);
  const digestBytes = new Uint8Array(digestBuf);

  return Array.from(digestBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// ── Signature Verification ───────────────────────────────────────────────────

/**
 * Verifies an ECDSA P-256 (SHA-256, IEEE P1363 raw 64-byte) signature.
 * @param {string} publicKeyPem 
 * @param {object|string} payload 
 * @param {string} signatureBase64url 
 * @returns {Promise<boolean>}
 */
export async function verifySignature(publicKeyPem, payload, signatureBase64url) {
  try {
    const cryptoObj = window.crypto || globalThis.crypto;
    const cryptoKey = await importPublicKey(publicKeyPem);
    const dataStr = typeof payload === 'object' ? canonicalJsonStringify(payload) : String(payload);
    const dataBytes = new TextEncoder().encode(dataStr);
    const sigBytes = base64urlToBytes(signatureBase64url);

    return await cryptoObj.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      cryptoKey,
      sigBytes,
      dataBytes
    );
  } catch (err) {
    console.warn('[WebCrypto] Signature verification error:', err);
    return false;
  }
}

/**
 * Decodes and verifies a compact signed QR string: base64url(payload) + '.' + base64url(sig)
 * @param {string} compactString 
 * @param {string} publicKeyPem 
 * @returns {Promise<{ valid: boolean, payload: object|null, reason?: string }>}
 */
export async function verifyCompactQR(compactString, publicKeyPem) {
  if (!compactString || typeof compactString !== 'string') {
    return { valid: false, payload: null, reason: 'Empty or invalid QR text' };
  }

  const parts = compactString.trim().split('.');
  if (parts.length !== 2) {
    return { valid: false, payload: null, reason: 'Invalid format: QR does not contain signed payload' };
  }

  const [payloadB64, sigB64] = parts;

  let payload;
  try {
    const jsonStr = new TextDecoder().decode(base64urlToBytes(payloadB64));
    payload = JSON.parse(jsonStr);
  } catch {
    return { valid: false, payload: null, reason: 'Malformed payload: could not decode JSON' };
  }

  if (!publicKeyPem) {
    return { valid: false, payload, reason: 'No public key available for verification. Please download the Event Pack first.' };
  }

  const canonical = canonicalJsonStringify(payload);
  const isValid = await verifySignature(publicKeyPem, canonical, sigB64);

  if (!isValid) {
    return { valid: false, payload, reason: 'Cryptographic signature verification failed (tampered data)' };
  }

  return { valid: true, payload };
}

/**
 * Verifies a downloaded Event Pack's authenticity and content integrity:
 * 1. Checks that the manifest signature is mathematically valid using the public key.
 * 2. Computes the SHA-256 hash of the pack data and ensures it matches manifest.contentHash.
 * @param {object} packObj 
 * @returns {Promise<{ valid: boolean, reason?: string }>}
 */
export async function verifyEventPack(packObj) {
  if (!packObj) {
    return { valid: false, reason: 'No pack object provided' };
  }

  const manifest = packObj.manifest;
  const signature = packObj.signature;
  const publicKey = packObj.publicKey;
  const data = packObj.data;

  if (!manifest || !signature || !publicKey || !data) {
    return { valid: false, reason: 'Incomplete pack structure: missing manifest, signature, publicKey, or data' };
  }

  // 1. Verify manifest signature
  const isManifestSigned = await verifySignature(publicKey, manifest, signature);
  if (!isManifestSigned) {
    return { valid: false, reason: 'Pack manifest signature is invalid (tampered manifest)' };
  }

  // 2. Compute contentHash over data and compare with manifest
  let payloadToHash = data;
  if (data && typeof data === 'object' && 'contentHash' in data) {
    const { contentHash: _ch, ...rest } = data;
    payloadToHash = rest;
  }
  const computedHash = await computeSha256(payloadToHash);
  if (computedHash !== manifest.contentHash) {
    return {
      valid: false,
      reason: `Content hash mismatch! Manifest expected ${manifest.contentHash.slice(0, 8)}..., computed ${computedHash.slice(0, 8)}...`,
    };
  }

  return { valid: true };
}
