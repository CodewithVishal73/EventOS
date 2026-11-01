import React, { useState, useEffect } from 'react';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import api from '../lib/api';

let lastUrgentFetchTime = 0;
const URGENT_FETCH_COOLDOWN = 15000;

export default function UrgentBanner() {
  const { user } = useAuth();
  const socket = useSocket();
  const [urgentNotification, setUrgentNotification] = useState(null);

  useEffect(() => {
    if (!user) {
      setUrgentNotification(null);
      return;
    }

    // Check for any unacknowledged urgent notification
    let mounted = true;
    const fetchLatestUrgent = async () => {
      const now = Date.now();
      const storedTime = Number(sessionStorage.getItem('eventos_last_urgent_check') || 0);
      if (now - lastUrgentFetchTime < URGENT_FETCH_COOLDOWN || now - storedTime < URGENT_FETCH_COOLDOWN) return;
      lastUrgentFetchTime = now;
      sessionStorage.setItem('eventos_last_urgent_check', String(now));

      try {
        const res = await api.get('/me/notifications?unreadOnly=true&limit=10');
        if (mounted && res.data?.data) {
          const urgent = res.data.data.find(
            (n) => n.priority === 'urgent' && !localStorage.getItem(`ack_urgent_${n._id}`)
          );
          if (urgent) setUrgentNotification(urgent);
        }
      } catch {
        // Non-fatal
      }
    };

    fetchLatestUrgent();

    // Listen to realtime urgent broadcast
    if (socket) {
      const handleNewNotification = (notif) => {
        if (notif?.priority === 'urgent') {
          setUrgentNotification(notif);
        }
      };

      socket.on('notification:new', handleNewNotification);
      return () => {
        mounted = false;
        socket.off('notification:new', handleNewNotification);
      };
    }

    return () => {
      mounted = false;
    };
  }, [user?._id, socket]);

  if (!urgentNotification) return null;

  const handleAcknowledge = async () => {
    const id = urgentNotification._id;
    try {
      localStorage.setItem(`ack_urgent_${id}`, 'true');
      await api.post(`/me/notifications/${id}/read`);
    } catch {
      // Ignored
    } finally {
      setUrgentNotification(null);
    }
  };

  return (
    <div
      role="alert"
      aria-live="assertive"
      style={{
        background: '#dc2626',
        color: '#ffffff',
        padding: '0.85rem 1.25rem',
        boxShadow: '0 4px 12px rgba(220, 38, 38, 0.35)',
        position: 'sticky',
        top: 0,
        zIndex: 1050,
      }}
    >
      <div
        style={{
          maxWidth: '1200px',
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '1.4rem' }}>🚨</span>
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.95rem', letterSpacing: '-0.01em' }}>
              EMERGENCY BROADCAST: {urgentNotification.title}
            </div>
            <div style={{ fontSize: '0.85rem', opacity: 0.95, marginTop: '2px' }}>
              {urgentNotification.body}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAcknowledge}
          style={{
            background: '#ffffff',
            color: '#dc2626',
            border: 'none',
            borderRadius: '6px',
            padding: '6px 14px',
            fontWeight: 700,
            fontSize: '0.82rem',
            cursor: 'pointer',
            boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
          }}
        >
          I Understand & Acknowledge
        </button>
      </div>
    </div>
  );
}

