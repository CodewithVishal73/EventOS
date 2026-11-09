/**
 * server/src/server.js
 * Entry point — connects DB and starts the HTTP server.
 * Business logic lives in app.js so tests can import the app without binding a port.
 */
import dns from 'node:dns';
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (e) {
  // Ignore if not supported in environment
}

import mongoose from 'mongoose';
import { httpServer, connectDB } from './app.js';
import notificationService from './services/notification.service.js';

const PORT = process.env.PORT || 5000;

let serverInstance;

connectDB().then(() => {
  // Initialize Web Push and background notification worker
  try {
    const pushInit = notificationService.initWebPush();
    if (!pushInit.enabled) {
      console.log(`[Push] ${pushInit.reason}`);
    }
  } catch (err) {
    console.error('[Push Init Error]:', err.message);
  }
  notificationService.startNotificationWorker(30000);

  serverInstance = httpServer.listen(PORT, () => {
    console.log(`\n🚀 EventOS Server running on port ${PORT}`);
    console.log(`📡 WebSocket server ready`);
    console.log(`🌐 API available at http://localhost:${PORT}/api\n`);
  });
});

// Graceful shutdown
const gracefulShutdown = async (signal) => {
  console.log(`\nReceived ${signal}. Gracefully shutting down EventOS server...`);
  notificationService.stopNotificationWorker();
  if (serverInstance) {
    serverInstance.close(async () => {
      console.log('HTTP and WebSocket server stopped accepting connections.');
      try {
        await mongoose.connection.close(false);
        console.log('MongoDB connection closed.');
        process.exit(0);
      } catch (err) {
        console.error('Error during database disconnect:', err);
        process.exit(1);
      }
    });
  } else {
    process.exit(0);
  }

  // Fallback hard kill after 10 seconds if connections hang
  setTimeout(() => {
    console.error('Forcefully terminating process due to shutdown timeout.');
    process.exit(1);
  }, 10000).unref();
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
