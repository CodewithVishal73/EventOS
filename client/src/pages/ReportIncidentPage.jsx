import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import api from '../lib/api';
import { addToSyncQueue } from '../lib/db';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Button from '../ui/Button';
import Pill from '../ui/Pill';
import styles from './IncidentPages.module.css';
import { features } from '../config/features';

const INCIDENT_TYPES = [
  { value: 'medical', label: 'Medical' },
  { value: 'crowd', label: 'Crowd' },
  { value: 'access', label: 'Access' },
  { value: 'infrastructure', label: 'Infrastructure' },
  { value: 'lost-found', label: 'Lost & Found' },
  { value: 'fire', label: 'Fire' },
  { value: 'security', label: 'Security' },
  { value: 'other', label: 'Other' },
];

const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

export default function ReportIncidentPage() {
  const isOnline = useOnlineStatus();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryEventId = searchParams.get('eventId') || searchParams.get('event');
  const [events, setEvents] = useState([]);
  const [zones, setZones] = useState([]);
  const [form, setForm] = useState({
    event: queryEventId || '',
    type: 'medical',
    priority: 'medium',
    title: '',
    description: '',
    location: '',
    zoneName: '',
    zone: '',
  });
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    api.get('/events').then((res) => {
      const evs = res.data.data || [];
      setEvents(evs);
      if (queryEventId && evs.some((e) => e._id === queryEventId)) {
        setForm((prev) => ({ ...prev, event: queryEventId }));
      }
    }).catch(() => {});
  }, [queryEventId]);

  useEffect(() => {
    if (form.event) {
      api.get(`/zones?eventId=${form.event}`)
        .then((res) => setZones(res.data.data || []))
        .catch(() => setZones([]));
    } else {
      setZones([]);
    }
  }, [form.event]);

  const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.event || !form.title.trim()) {
      toast.warning('Missing fields', 'Please fill in event and incident title.');
      return;
    }
    setLoading(true);

    const payload = {
      ...form,
      title: form.title.trim(),
      description: form.description?.trim() || '',
      location: form.location?.trim() || '',
      zoneName: form.zoneName?.trim() || '',
      zone: form.zone && /^[a-f\d]{24}$/i.test(form.zone) ? form.zone : undefined,
      reportedBy: user?._id,
    };
    if (!payload.zone) delete payload.zone;

    try {
      if (isOnline) {
        await api.post('/incidents', payload);
        toast.success('Incident Reported', 'Organizers have been notified.');
      } else {
        const opId = typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `op_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

        await addToSyncQueue({
          operationId: opId,
          entityType: 'incident',
          action: 'create',
          payload,
          clientTimestamp: new Date().toISOString(),
        });
        toast.warning('Saved Offline', 'Incident will sync when you reconnect.');
      }
      setSubmitted(true);
    } catch (err) {
      toast.error('Report Failed', err.response?.data?.message || 'Try again later');
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <div className={styles.container} style={{ maxWidth: '560px', textAlign: 'center', margin: '4rem auto' }}>
        <div style={{ display: 'inline-flex', padding: 'var(--space-3)', background: 'var(--color-accent-soft)', borderRadius: 'var(--radius-sm)', color: 'var(--color-accent)', marginBottom: 'var(--space-3)' }}>
          <CheckCircle2 size={32} />
        </div>
        <h1 className={styles.title}>
          {features.offline && !isOnline ? 'Saved for Sync' : 'Incident Reported'}
        </h1>
        <p className={styles.subtitle} style={{ marginBottom: 'var(--space-6)' }}>
          {features.offline && !isOnline
            ? 'Incident saved locally. It will sync automatically when you reconnect.'
            : 'The organizer team has been alerted. Operations staff will review shortly.'}
        </p>
        <div style={{ display: 'flex', gap: 'var(--space-3)', justifyContent: 'center' }}>
          <Button variant="primary" onClick={() => navigate('/my-reports')}>
            Track in My Reports
          </Button>
          <Button variant="secondary" onClick={() => setSubmitted(false)}>
            Report Another
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.container} style={{ maxWidth: '640px' }}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Report Incident</h1>
          <p className={styles.subtitle}>
            {features.offline && !isOnline ? 'Offline — will sync when reconnected' : 'Alert event organizers immediately'}
          </p>
        </div>
      </header>

      <form onSubmit={handleSubmit}>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Event & Location</h2>
          <div className={styles.formGroup}>
            <label className={styles.label} htmlFor="incident-event">Event *</label>
            <select
              id="incident-event"
              name="event"
              className={styles.select}
              value={form.event}
              onChange={handleChange}
              required
            >
              <option value="">Select Event</option>
              {events.map((e) => (
                <option key={e._id} value={e._id}>{e.name}</option>
              ))}
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
            <div className={styles.formGroup}>
              <label className={styles.label} htmlFor="incident-location">Location / Gate</label>
              <input
                id="incident-location"
                name="location"
                className={styles.input}
                placeholder="e.g. Gate 2, Main Hall"
                value={form.location}
                onChange={handleChange}
              />
            </div>
            <div className={styles.formGroup}>
              <label className={styles.label} htmlFor="incident-zone">Zone</label>
              {zones.length > 0 ? (
                <select
                  id="incident-zone"
                  name="zone"
                  className={styles.select}
                  value={form.zone}
                  onChange={(e) => {
                    const selected = zones.find((z) => z._id === e.target.value);
                    setForm((prev) => ({ ...prev, zone: e.target.value, zoneName: selected?.name || '' }));
                  }}
                >
                  <option value="">Select Venue Zone</option>
                  {zones.map((z) => (
                    <option key={z._id} value={z._id}>
                      {z.name} ({z.status})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="incident-zone"
                  name="zoneName"
                  className={styles.input}
                  placeholder="e.g. Zone A"
                  value={form.zoneName}
                  onChange={handleChange}
                />
              )}
            </div>
          </div>
        </section>

        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Incident Type</h2>
          <div className={styles.typeGrid}>
            {INCIDENT_TYPES.map((t) => (
              <label
                key={t.value}
                className={`${styles.typeOption}${form.type === t.value ? ` ${styles.typeOptionSelected}` : ''}`}
              >
                <input
                  type="radio"
                  name="type"
                  value={t.value}
                  checked={form.type === t.value}
                  onChange={handleChange}
                  hidden
                />
                {t.label}
              </label>
            ))}
          </div>
        </section>

        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Priority</h2>
          <div className={styles.priorityRow}>
            {PRIORITIES.map((p) => (
              <label
                key={p.value}
                className={`${styles.priorityOption}${form.priority === p.value ? ` ${styles.priorityOptionSelected}` : ''}`}
              >
                <input
                  type="radio"
                  name="priority"
                  value={p.value}
                  checked={form.priority === p.value}
                  onChange={handleChange}
                  hidden
                />
                {p.label}
              </label>
            ))}
          </div>
        </section>

        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Details</h2>
          <div className={styles.formGroup}>
            <label className={styles.label} htmlFor="incident-title">Incident Title *</label>
            <input
              id="incident-title"
              name="title"
              className={styles.input}
              placeholder="Brief description of the incident"
              value={form.title}
              onChange={handleChange}
              required
            />
          </div>
          <div className={styles.formGroup}>
            <label className={styles.label} htmlFor="incident-desc">Additional Details</label>
            <textarea
              id="incident-desc"
              name="description"
              className={styles.textarea}
              rows={4}
              placeholder="Describe the situation in detail..."
              value={form.description}
              onChange={handleChange}
            />
          </div>
        </section>

        <Button
          id="submit-incident-btn"
          type="submit"
          variant={form.priority === 'critical' ? 'danger' : 'primary'}
          size="lg"
          loading={loading}
          fullWidth
        >
          {form.priority === 'critical' ? 'Report Critical Incident' : 'Report Incident'}
        </Button>
      </form>
    </div>
  );
}
