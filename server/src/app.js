import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../.env') });
import express from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';

import { validateEnv } from './config/env.js';
import connectDB from './config/db.js';
import authRoutes from './routes/auth.routes.js';
import organizerAuthRoutes from './routes/organizerAuth.routes.js';
import adminRoutes from './routes/admin.routes.js';
import eventRoutes from './routes/event.routes.js';
import organizerEventRoutes from './routes/organizerEvent.routes.js';
import incidentRoutes from './routes/incident.routes.js';
import zoneRoutes from './routes/zone.routes.js';
import volunteerRoutes from './routes/volunteer.routes.js';
import syncRoutes from './routes/sync.routes.js';
import qrRoutes from './routes/qr.routes.js';
import meRoutes from './routes/me.routes.js';
import { setupSocketHandlers } from './socket/socketHandlers.js';
import { setIo } from './socket/io.js';
import { protectAttendee } from './middleware/auth.middleware.js';
import { getMyRegistrations } from './controllers/event.controller.js';
import { requestLogger, logger } from './services/logger.service.js';

// Validate env before anything else
validateEnv();

// ── Express app ──────────────────────────────────────────────────────────────
const app = express();
const httpServer = createServer(app);

const rawClientOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const isAllowedOrigin = (origin) => {
  if (!origin) return true; // Non-browser, health check or server-to-server requests
  const normalized = origin.replace(/\/+$/, '');
  if (rawClientOrigins.includes(normalized)) return true;
  if (process.env.NODE_ENV !== 'production' && normalized.startsWith('http://localhost:')) {
    return true;
  }
  return false;
};

// Socket.IO
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Blocked by CORS policy'));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true,
  },
});
setIo(io);

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com', 'https://fonts.googleapis.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://*.tile.openstreetmap.org', 'https://unpkg.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        connectSrc: [
          "'self'",
          ...rawClientOrigins,
          'ws:',
          'wss:',
        ],
        objectSrc: ["'none'"],
        upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Blocked by CORS policy'));
    },
    credentials: true,
  })
);

// Rate limiter — strict on auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,                   // 20 attempts per window
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
});

const verificationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many verification attempts, please try again later.' },
});

const syncLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Sync rate limit exceeded, please retry shortly.' },
});

const assistantLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many assistant requests, please try again shortly.' },
});

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
if (process.env.NODE_ENV !== 'test') {
  app.use(requestLogger);
}

// ── ObjectId param and query validation middleware ─────────────────────────
const OBJECTID_RE = /^[a-f\d]{24}$/i;
const KNOWN_ACTIONS = ['create', 'register', 'login', 'me', 'status', 'health', 'ticket', 'update', 'validate', 'resend-verification', 'verify-email', 'accept-invite', 'assistant', 'platform-config'];
const ID_RESOURCES = ['events', 'incidents'];

app.use((req, res, next) => {
  const segments = req.path.split('/').filter(Boolean);
  // Check routes like /api/:resource/:id where resource is in ID_RESOURCES
  if (segments.length >= 3 && segments[0] === 'api' && ID_RESOURCES.includes(segments[1])) {
    const candidateId = segments[2];
    if (!KNOWN_ACTIONS.includes(candidateId)) {
      if (!OBJECTID_RE.test(candidateId)) {
        return res.status(400).json({ success: false, message: `Invalid id: '${candidateId}'` });
      }
    }
  }

  // Check admin subresources like /api/admin/colleges/:id
  if (segments.length >= 4 && segments[0] === 'api' && segments[1] === 'admin' && segments[2] === 'colleges') {
    const candidateId = segments[3];
    if (!OBJECTID_RE.test(candidateId)) {
      return res.status(400).json({ success: false, message: `Invalid id: '${candidateId}'` });
    }
  }

  // Check organizer events subresources like /api/organizer/events/:id
  if (segments.length >= 4 && segments[0] === 'api' && segments[1] === 'organizer' && segments[2] === 'events') {
    const candidateId = segments[3];
    if (!KNOWN_ACTIONS.includes(candidateId)) {
      if (!OBJECTID_RE.test(candidateId)) {
        return res.status(400).json({ success: false, message: `Invalid id: '${candidateId}'` });
      }
    }
  }

  if (req.query.eventId && !OBJECTID_RE.test(req.query.eventId)) {
    return res.status(400).json({ success: false, message: `Invalid eventId query param: '${req.query.eventId}'` });
  }

  next();
});

// ── Health and Readiness checks ───────────────────────────────────────────────
const healthHandler = (req, res) => {
  res.json({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    dbState: mongoose.connection.readyState,
    db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  });
};

const readyHandler = (req, res) => {
  const isDbReady = mongoose.connection.readyState === 1;
  if (!isDbReady) {
    return res.status(503).json({
      status: 'not_ready',
      db: 'disconnected',
      timestamp: new Date().toISOString(),
    });
  }
  res.json({
    status: 'ready',
    db: 'connected',
    timestamp: new Date().toISOString(),
  });
};

app.get('/health', healthHandler);
app.get('/api/health', healthHandler);
app.get('/ready', readyHandler);
app.get('/api/ready', readyHandler);

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/verify-email', verificationLimiter);
app.use('/api/auth/resend-verification', verificationLimiter);
app.use('/api/organizer/auth/register', authLimiter);
app.use('/api/organizer/auth/login', authLimiter);
app.use('/api/sync', syncLimiter);

app.use('/api/auth', authRoutes);
app.use('/api/organizer/auth', organizerAuthRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/organizer/events', organizerEventRoutes);
app.use('/api/me', meRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/zones', zoneRoutes);
app.use('/api/volunteers', volunteerRoutes);
app.use('/api/sync', syncRoutes);
app.use('/api/qr', qrRoutes);

// ── Frontend static serving (if built) or API root status ─────────────────────
const clientDistCandidates = [
  path.resolve(__dirname, '../../client/dist'),
  path.resolve(__dirname, '../../dist'),
];
const clientDistDir = clientDistCandidates.find((dir) =>
  fs.existsSync(path.join(dir, 'index.html'))
);

if (clientDistDir) {
  app.use(express.static(clientDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.json({
      success: true,
      service: 'EventOS API',
      status: 'ok',
      health: '/api/health',
    });
  });
}

// ── Global error handler ──────────────────────────────────────────────────────
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  // Mongoose ValidationError → 400
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message).join(', ');
    return res.status(400).json({ success: false, message: messages });
  }
  // Mongoose CastError (bad ObjectId etc.) → 400
  if (err.name === 'CastError') {
    return res.status(400).json({ success: false, message: `Invalid ${err.path}: '${err.value}'` });
  }
  // MulterError (file size limit, unexpected field) → 400
  if (err.name === 'MulterError') {
    return res.status(400).json({ success: false, message: err.message });
  }

  const isProd = process.env.NODE_ENV === 'production';
  const status = err.status || err.statusCode || 500;
  console.error(err.stack);
  res.status(status).json({
    success: false,
    message: isProd && status === 500 ? 'Internal Server Error' : (err.message || 'Internal Server Error'),
  });
});

// ── Socket handlers ───────────────────────────────────────────────────────────
setupSocketHandlers(io);

export { app, httpServer, io, connectDB };

