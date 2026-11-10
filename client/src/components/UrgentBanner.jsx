import { useState, useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import api from '../lib/api';
import styles from './UrgentBanner.module.css';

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
    <div className={styles.urgentBanner} role="alert" aria-live="assertive">
      <div className={styles.inner}>
        <div className={styles.content}>
          <span className={styles.icon}>
            <AlertTriangle size={20} strokeWidth={2} />
          </span>
          <div>
            <div className={styles.title}>
              Emergency broadcast: {urgentNotification.title}
            </div>
            <div className={styles.body}>{urgentNotification.body}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAcknowledge}
          className={styles.ackButton}
        >
          I Understand & Acknowledge
        </button>
      </div>
    </div>
  );
}
