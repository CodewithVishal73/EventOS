/**
 * server/src/services/logger.service.js
 * Minimal structured logger with automatic secret scrubbing.
 * Outputs JSON in production, human-readable colorized text in development.
 */

const SENSITIVE_KEYS = new Set([
  'password',
  'token',
  'secret',
  'jwt',
  'authorization',
  'cookie',
  'refreshtoken',
  'accesstoken',
  'privatekey',
  'publickey',
]);

function scrubMetadata(obj, depth = 0) {
  if (!obj || depth > 4 || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map((item) => scrubMetadata(item, depth + 1));

  const clean = {};
  for (const [key, value] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      clean[key] = '[REDACTED]';
    } else if (typeof value === 'object' && value !== null) {
      clean[key] = scrubMetadata(value, depth + 1);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

function formatLog(level, message, meta = {}) {
  const timestamp = new Date().toISOString();
  const cleanMeta = scrubMetadata(meta);

  if (process.env.NODE_ENV === 'production') {
    return JSON.stringify({
      timestamp,
      level,
      message,
      ...(Object.keys(cleanMeta).length > 0 ? { meta: cleanMeta } : {}),
    });
  }

  const metaStr = Object.keys(cleanMeta).length > 0 ? ` ${JSON.stringify(cleanMeta)}` : '';
  return `[${timestamp}] [${level.toUpperCase()}] ${message}${metaStr}`;
}

export const logger = {
  info(message, meta) {
    console.log(formatLog('info', message, meta));
  },
  warn(message, meta) {
    console.warn(formatLog('warn', message, meta));
  },
  error(message, meta) {
    console.error(formatLog('error', message, meta));
  },
  debug(message, meta) {
    if (process.env.NODE_ENV !== 'production' || process.env.LOG_LEVEL === 'debug') {
      console.debug(formatLog('debug', message, meta));
    }
  },
};

/**
 * Express middleware for structured HTTP access logging.
 */
export function requestLogger(req, res, next) {
  const start = Date.now();
  const { method, originalUrl } = req;

  // Don't log spammy health pings in dev
  if (originalUrl === '/api/health' || originalUrl === '/health') {
    return next();
  }

  res.on('finish', () => {
    const duration = Date.now() - start;
    const statusCode = res.statusCode;
    const meta = {
      method,
      url: originalUrl,
      status: statusCode,
      durationMs: duration,
      ip: req.ip,
    };

    if (statusCode >= 500) {
      logger.error(`HTTP ${method} ${originalUrl} ${statusCode} - ${duration}ms`, meta);
    } else if (statusCode >= 400) {
      logger.warn(`HTTP ${method} ${originalUrl} ${statusCode} - ${duration}ms`, meta);
    } else {
      logger.info(`HTTP ${method} ${originalUrl} ${statusCode} - ${duration}ms`, meta);
    }
  });

  next();
}

