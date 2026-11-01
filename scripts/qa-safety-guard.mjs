/**
 * QA Safety Guard
 * Enforces that QA and test runs can never point to or read the real database URI.
 */

export function isSafeThrowawayUri(uri) {
  if (!uri || typeof uri !== 'string') return false;
  const lower = uri.toLowerCase();
  // Safe if loopback or in-memory
  return (
    lower.includes('127.0.0.1') ||
    lower.includes('localhost') ||
    lower.startsWith('mongodb+srv://') === false && lower.includes('memory')
  );
}

export function assertSafeQaEnvironment(env = process.env) {
  const uri = env.MONGODB_URI;
  if (uri && !isSafeThrowawayUri(uri)) {
    throw new Error(
      `SAFETY VIOLATION: MONGODB_URI ('${uri.replace(/:\/\/.*@/, '://<redacted>@')}') points to a non-local/remote database. QA runs must strictly use a throwaway instance.`
    );
  }
}

