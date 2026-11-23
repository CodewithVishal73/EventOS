import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { user, organizerUser } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const socketRef = useRef(null);

  const activeUser = organizerUser || user;

  useEffect(() => {
    // Prefer organizer token if in organizer context, else attendee token
    const token =
      localStorage.getItem('eventos_organizer_token') ||
      localStorage.getItem('eventos_token');

    if (activeUser && token) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }

      const socketUrl = import.meta.env.VITE_API_URL
        ? import.meta.env.VITE_API_URL.replace(/\/+$/, '')
        : '/';

      const s = io(socketUrl, {
        auth: { token },
        autoConnect: true,
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 2000,
        transports: ['polling', 'websocket'],
      });

      s.on('connect', () => setConnected(true));
      s.on('disconnect', () => setConnected(false));
      s.on('connect_error', (err) => {
        console.warn('[Socket] connect_error:', err.message);
      });

      socketRef.current = s;
      setSocket(s);
    } else {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocket(null);
      setConnected(false);
    }

    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [activeUser?._id]);

  const joinEvent = useCallback((eventId) => {
    socketRef.current?.emit('join:event', eventId);
  }, []);

  const leaveEvent = useCallback((eventId) => {
    socketRef.current?.emit('leave:event', eventId);
  }, []);

  const joinOps = useCallback((eventId) => {
    socketRef.current?.emit('join:event:ops', eventId);
  }, []);

  const leaveOps = useCallback((eventId) => {
    socketRef.current?.emit('leave:event:ops', eventId);
  }, []);

  const sendAnnouncement = useCallback((eventId, message, type) => {
    socketRef.current?.emit('announcement', { eventId, message, type });
  }, []);

  return (
    <SocketContext.Provider
      value={{
        socket,
        connected,
        joinEvent,
        leaveEvent,
        joinOps,
        leaveOps,
        sendAnnouncement,
        on: (...args) => socket?.on(...args),
        off: (...args) => socket?.off(...args),
        emit: (...args) => socket?.emit(...args),
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => useContext(SocketContext);
