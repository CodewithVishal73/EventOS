/**
 * server/src/socket/io.js
 * Singleton Socket.IO instance so controllers can import { io } without
 * creating a circular dependency on server.js.
 */
let _io = null;

export function setIo(ioInstance) {
  _io = ioInstance;
}

export function getIo() {
  return _io;
}

// Named export for convenience — controllers that previously imported
// { io } from '../server.js' now import { io } from '../socket/io.js'
export const io = {
  // Proxy common calls so controllers don't need to know about the singleton pattern
  to: (...args) => _io?.to(...args),
  emit: (...args) => _io?.emit(...args),
  in: (...args) => _io?.in(...args),
};

