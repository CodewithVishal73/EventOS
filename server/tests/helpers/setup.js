/**
 * server/tests/helpers/setup.js
 * Shared test setup: in-memory MongoDB, app without listening.
 */
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import path from 'path';
import os from 'os';
import fs from 'fs';

let mongod = null;

export async function startDb() {
  delete process.env.MONGODB_URI;
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-at-least-32-chars-long!!';
  process.env.NODE_ENV = 'test';

  const localMongodPath = path.join(
    os.homedir(),
    '.cache',
    'mongodb-binaries',
    'mongodb-win32-x86_64-windows-7.0.14',
    'bin',
    'mongod.exe'
  );

  if (!mongod) {
    mongod = await MongoMemoryServer.create({
      binary: {
        version: '7.0.14',
        ...(fs.existsSync(localMongodPath) ? { systemBinary: localMongodPath } : {}),
      },
    });
  }
  const uri = mongod.getUri();
  process.env.MONGODB_URI = uri;

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(uri);
  }
}

export async function stopDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongod) {
    await mongod.stop();
    mongod = null;
  }
}

export async function clearDb() {
  if (mongoose.connection.readyState !== 0) {
    const collections = mongoose.connection.collections;
    for (const key in collections) {
      await collections[key].deleteMany({});
    }
  }
}
