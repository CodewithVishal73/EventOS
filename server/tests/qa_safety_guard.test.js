import { describe, it, expect } from 'vitest';
import { isSafeThrowawayUri, assertSafeQaEnvironment } from '../../scripts/qa-safety-guard.mjs';

describe('QA Stack Safety Guard', () => {
  it('identifies local and in-memory MongoDB URIs as safe', () => {
    expect(isSafeThrowawayUri('mongodb://127.0.0.1:27017/qa_test')).toBe(true);
    expect(isSafeThrowawayUri('mongodb://localhost:5099/test_db')).toBe(true);
    expect(isSafeThrowawayUri('mongodb://127.0.0.1:54321/qa-db')).toBe(true);
  });

  it('rejects remote Atlas, cluster, or external URIs as unsafe', () => {
    expect(isSafeThrowawayUri('mongodb+srv://cluster0.example.net/production')).toBe(false);
    expect(isSafeThrowawayUri('mongodb://db.prod.company.internal:27017/eventos')).toBe(false);
    expect(isSafeThrowawayUri('')).toBe(false);
    expect(isSafeThrowawayUri(null)).toBe(false);
  });

  it('assertSafeQaEnvironment passes with safe local URI and throws with remote URI', () => {
    expect(() => {
      assertSafeQaEnvironment({ MONGODB_URI: 'mongodb://127.0.0.1:27017/test' });
    }).not.toThrow();

    expect(() => {
      assertSafeQaEnvironment({ MONGODB_URI: 'mongodb+srv://admin:pass@cluster0.ajvopga.mongodb.net/eventos' });
    }).toThrow(/SAFETY VIOLATION/);
  });
});

