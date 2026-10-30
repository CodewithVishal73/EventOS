/**
 * client/src/__tests__/offline/verify.test.js
 * Unit tests for client-side WebCrypto signature and pack verification.
 */
import { describe, it, expect } from 'vitest';
import crypto from 'crypto';
import {
  canonicalJsonStringify,
  computeSha256,
  importPublicKey,
  verifySignature,
  verifyCompactQR,
  verifyEventPack,
} from '../../lib/verify';

// Generate a test ECDSA P-256 key pair using Node's crypto
const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
  namedCurve: 'P-256',
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

// Helper to create an IEEE P1363 raw signature in base64url format
function signRaw(dataStr) {
  const signer = crypto.createSign('SHA256');
  signer.update(dataStr, 'utf8');
  signer.end();
  const rawSig = signer.sign({
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return rawSig.toString('base64url');
}

describe('client/src/lib/verify.js', () => {
  describe('canonicalJsonStringify', () => {
    it('sorts keys recursively and handles primitives', () => {
      const a = { b: 2, a: 1, c: { z: 99, m: 50 } };
      const b = { c: { m: 50, z: 99 }, a: 1, b: 2 };
      expect(canonicalJsonStringify(a)).toBe(canonicalJsonStringify(b));
      expect(canonicalJsonStringify(a)).toBe('{"a":1,"b":2,"c":{"m":50,"z":99}}');
    });

    it('preserves array order', () => {
      expect(canonicalJsonStringify([3, 1, 2])).toBe('[3,1,2]');
    });
  });

  describe('computeSha256', () => {
    it('computes expected hex SHA-256 hash', async () => {
      const text = 'EventOS-Test-Payload';
      const expected = crypto.createHash('sha256').update(text).digest('hex');
      const actual = await computeSha256(text);
      expect(actual).toBe(expected);
    });
  });

  describe('importPublicKey and verifySignature', () => {
    it('successfully imports PEM and verifies a valid ECDSA signature', async () => {
      const message = 'Hello EventOS Security';
      const sig = signRaw(message);

      // verifySignature(publicKeyPem, payload, signatureBase64url)
      const isValid = await verifySignature(publicKey, message, sig);
      expect(isValid).toBe(true);
    });

    it('rejects tampered message', async () => {
      const message = 'Valid Ticket';
      const sig = signRaw(message);

      const isValid = await verifySignature(publicKey, 'Tampered Ticket', sig);
      expect(isValid).toBe(false);
    });
  });

  describe('verifyCompactQR (<payloadB64>.<sigB64>)', () => {
    it('verifies valid compact ticket QR', async () => {
      const ticketPayload = {
        v: 1,
        t: 'ticket',
        tid: 'tkt_12345',
        eventId: 'event_abc',
        uid: 'user_xyz',
        role: 'attendee',
        ts: Date.now(),
      };

      const canonical = canonicalJsonStringify(ticketPayload);
      const payloadB64 = Buffer.from(canonical, 'utf8').toString('base64url');
      const sigB64 = signRaw(canonical);

      const qrPayload = `${payloadB64}.${sigB64}`;

      const res = await verifyCompactQR(qrPayload, publicKey);
      expect(res.valid).toBe(true);
      expect(res.payload.tid).toBe(ticketPayload.tid);
      expect(res.payload.eventId).toBe(ticketPayload.eventId);
    });

    it('rejects invalid or corrupted QR format', async () => {
      const res = await verifyCompactQR('INVALID_QR_STRING', publicKey);
      expect(res.valid).toBe(false);
      expect(res.reason).toBeDefined();
    });

    it('rejects tampered payload', async () => {
      const ticketPayload = {
        v: 1,
        t: 'ticket',
        tid: 'tkt_legit',
        eventId: 'event_abc',
      };

      const canonical = canonicalJsonStringify(ticketPayload);
      const sigB64 = signRaw(canonical);

      // Tampered payload
      const tamperedPayload = { ...ticketPayload, tid: 'tkt_forged' };
      const tamperedB64 = Buffer.from(canonicalJsonStringify(tamperedPayload), 'utf8').toString('base64url');
      const qrPayload = `${tamperedB64}.${sigB64}`;

      const res = await verifyCompactQR(qrPayload, publicKey);
      expect(res.valid).toBe(false);
      expect(res.reason).toContain('tampered data');
    });
  });

  describe('verifyEventPack', () => {
    it('validates a full event pack with manifest and contentHash', async () => {
      const packData = {
        event: { name: 'Tech Fest 2026', packVersion: 1 },
        subEvents: [{ title: 'Keynote', startTime: '2026-11-01T10:00:00Z' }],
      };

      const contentHash = crypto.createHash('sha256').update(canonicalJsonStringify(packData)).digest('hex');
      const manifest = {
        eventId: 'event_tech_2026',
        packVersion: 1,
        generatedAt: new Date().toISOString(),
        contentHash,
        keyId: 'test-key-1',
      };

      const manifestStr = canonicalJsonStringify(manifest);
      const signature = signRaw(manifestStr);

      const eventPack = {
        manifest,
        signature,
        publicKey,
        data: packData,
      };

      const res = await verifyEventPack(eventPack);
      expect(res.valid).toBe(true);
    });

    it('rejects event pack when data is modified after signing', async () => {
      const packData = {
        event: { name: 'Tech Fest 2026', packVersion: 1 },
      };

      const contentHash = crypto.createHash('sha256').update(canonicalJsonStringify(packData)).digest('hex');
      const manifest = {
        eventId: 'event_tech_2026',
        packVersion: 1,
        generatedAt: new Date().toISOString(),
        contentHash,
        keyId: 'test-key-1',
      };

      const manifestStr = canonicalJsonStringify(manifest);
      const signature = signRaw(manifestStr);

      // Data is tampered
      const tamperedPackData = {
        event: { name: 'Tampered Fest 2026', packVersion: 1 },
      };

      const eventPack = {
        manifest,
        signature,
        publicKey,
        data: tamperedPackData,
      };

      const res = await verifyEventPack(eventPack);
      expect(res.valid).toBe(false);
      expect(res.reason).toContain('Content hash mismatch');
    });
  });
});
