import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../../lib/api';

let cachedEvents = null;
let lastFetchTime = 0;
const CACHE_TTL_MS = 15000;

export default function EventSwitcher({ currentEventId = '' }) {
  const [events, setEvents] = useState(cachedEvents || []);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const params = useParams();

  const activeId = currentEventId || params.id || '';

  useEffect(() => {
    let mounted = true;
    const now = Date.now();

    if (cachedEvents && now - lastFetchTime < CACHE_TTL_MS) {
      setEvents(cachedEvents);
      return;
    }

    const fetchEvents = async () => {
      setLoading(true);
      try {
        const res = await api.get('/organizer/events');
        if (mounted && res.data?.success && Array.isArray(res.data.data)) {
          cachedEvents = res.data.data;
          lastFetchTime = Date.now();
          setEvents(res.data.data);
        }
      } catch {
        // Silently ignore
      } finally {
        if (mounted) setLoading(false);
      }
    };
    fetchEvents();
    return () => {
      mounted = false;
    };
  }, []);

  const eventList = Array.isArray(events) ? events : [];
  if (eventList.length === 0) return null;

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
      <label
        htmlFor="event-switcher-select"
        style={{
          position: 'absolute',
          width: '1px',
          height: '1px',
          padding: 0,
          margin: '-1px',
          overflow: 'hidden',
          clip: 'rect(0,0,0,0)',
          border: 0,
        }}
      >
        Switch Event
      </label>
      <select
        id="event-switcher-select"
        value={activeId}
        disabled={loading}
        onChange={(e) => {
          const val = e.target.value;
          if (val === 'all') {
            navigate('/organizer/dashboard');
          } else if (val === 'new') {
            navigate('/organizer/events/new');
          } else if (val) {
            navigate(`/organizer/events/${val}`);
          }
        }}
        style={{
          padding: '4px 10px',
          borderRadius: 'var(--radius-sm)',
          border: '1px solid var(--color-border)',
          background: 'var(--color-paper)',
          color: 'var(--color-ink)',
          fontSize: 'var(--text-xs)',
          fontWeight: 600,
          cursor: 'pointer',
          maxWidth: '220px',
        }}
      >
        <option value="all">All Events</option>
        <optgroup label="Switch Workspace">
          {eventList.map((ev) => (
            <option key={ev._id} value={ev._id}>
              {ev.name} ({ev.status})
            </option>
          ))}
        </optgroup>
        <option value="new">Create New Event...</option>
      </select>
    </div>
  );
}
