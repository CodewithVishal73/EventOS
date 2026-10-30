import jwt from 'jsonwebtoken';
import User from '../models/User.model.js';
import Event from '../models/Event.model.js';
import { canViewEvent, canManageEvent } from '../services/eventAccess.service.js';

export const setupSocketHandlers = (io) => {
  // Auth middleware for socket connections
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).populate('college').select('-password');

      if (!user) return next(new Error('User not found'));
      if (!user.isActive) return next(new Error('User account is deactivated'));
      if (user.tokenVersion !== decoded.tokenVersion) {
        return next(new Error('Session invalidated'));
      }

      socket.user = user;
      next();
    } catch {
      next(new Error('Invalid or expired socket token'));
    }
  });

  io.on('connection', (socket) => {
    // Automatically join personal user room for direct notifications
    const userRoom = `user:${socket.user._id}`;
    socket.join(userRoom);

    // Track rooms joined by this socket instance for clean tracking
    const joinedRooms = new Set([userRoom]);

    // 1. Join public event announcements room (requires canViewEvent with fresh DB lookup)
    socket.on('join:event', async (eventId) => {
      try {
        if (!eventId) {
          return socket.emit('join:error', { message: 'eventId is required' });
        }

        // Re-validate user status from DB
        const freshUser = await User.findById(socket.user._id).populate('college');
        if (!freshUser || !freshUser.isActive) {
          socket.emit('join:error', { eventId, message: 'User account invalid or deactivated' });
          return socket.disconnect(true);
        }

        const event = await Event.findById(eventId);
        if (!event) {
          return socket.emit('join:error', { eventId, message: 'Event not found' });
        }

        const visible = await canViewEvent(freshUser, event);
        if (!visible) {
          return socket.emit('join:error', { eventId, message: 'Not authorized to join this event room' });
        }

        const roomName = `event:${eventId}`;
        socket.join(roomName);
        joinedRooms.add(roomName);
        socket.emit('joined', { eventId, room: roomName, message: 'Joined event room' });
      } catch (err) {
        socket.emit('join:error', { eventId, message: err.message });
      }
    });

    // 2. Join operations room for incidents/zones (requires incident:view with fresh DB lookup)
    socket.on('join:event:ops', async (eventId) => {
      try {
        if (!eventId) {
          return socket.emit('join:ops:error', { message: 'eventId is required' });
        }

        // Re-validate user status from DB
        const freshUser = await User.findById(socket.user._id).populate('college');
        if (!freshUser || !freshUser.isActive) {
          socket.emit('join:ops:error', { eventId, message: 'User account invalid or deactivated' });
          return socket.disconnect(true);
        }

        const event = await Event.findById(eventId);
        if (!event) {
          return socket.emit('join:ops:error', { eventId, message: 'Event not found' });
        }

        const canOps = await canManageEvent(freshUser, event, 'incident:view');
        if (!canOps) {
          return socket.emit('join:ops:error', { eventId, message: 'Not authorized for ops room' });
        }

        const roomName = `event:${eventId}:ops`;
        socket.join(roomName);
        joinedRooms.add(roomName);
        socket.emit('joined:ops', { eventId, room: roomName, message: 'Joined ops room' });
      } catch (err) {
        socket.emit('join:ops:error', { eventId, message: err.message });
      }
    });

    // Leave rooms
    socket.on('leave:event', (eventId) => {
      const roomName = `event:${eventId}`;
      socket.leave(roomName);
      joinedRooms.delete(roomName);
    });

    socket.on('leave:event:ops', (eventId) => {
      const roomName = `event:${eventId}:ops`;
      socket.leave(roomName);
      joinedRooms.delete(roomName);
    });

    // Authorized organizer announcements (requires event:publish or staff)
    socket.on('announcement', async ({ eventId, message, type }) => {
      try {
        const freshUser = await User.findById(socket.user._id);
        const event = await Event.findById(eventId);
        if (!event || !freshUser) return;

        const canAnnounce =
          (await canManageEvent(freshUser, event, 'event:publish')) ||
          (await canManageEvent(freshUser, event, 'event:edit'));

        if (!canAnnounce) return;

        io.to(`event:${eventId}`).emit('announcement', {
          message,
          type: type || 'info',
          sentBy: freshUser.name,
          timestamp: new Date().toISOString(),
        });
      } catch {
        // Drop unauthorized relay
      }
    });

    // Server-side cleanup on disconnect
    socket.on('disconnect', () => {
      for (const room of joinedRooms) {
        socket.leave(room);
      }
      joinedRooms.clear();
    });
  });
};
