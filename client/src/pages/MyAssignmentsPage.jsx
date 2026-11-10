import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Check, MapPin, Clock, ArrowRight, ShieldAlert, CheckCircle2 } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useSocket } from '../context/SocketContext';
import { addToSyncQueue } from '../lib/db';
import Button from '../ui/Button';
import Pill from '../ui/Pill';
import Skeleton from '../ui/Skeleton';
import EmptyState from '../ui/EmptyState';
import styles from './IncidentPages.module.css';

const STATUS_FLOW = ['reported', 'assigned', 'accepted', 'on-the-way', 'arrived', 'resolved'];
const NEXT_ACTION = {
  assigned: { label: 'Accept Assignment', next: 'accepted' },
  accepted: { label: 'On The Way', next: 'on-the-way' },
  'on-the-way': { label: 'Arrived at Location', next: 'arrived' },
  arrived: { label: 'Mark Resolved', next: 'resolved' },
};

export default function MyAssignmentsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const { socket } = useSocket();
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadIncidents = async () => {
    try {
      const res = await api.get(`/incidents?assignedTo=${user._id}`);
      setIncidents(res.data?.data || []);
    } catch {
      toast.error('Error', 'Could not load assignments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIncidents();
  }, []);

  // Real-time updates
  useEffect(() => {
    if (!socket) return;
    const handler = (incident) => {
      setIncidents((prev) =>
        prev.some((i) => i._id === incident._id)
          ? prev.map((i) => (i._id === incident._id ? incident : i))
          : [incident, ...prev]
      );
    };
    socket.on('incident:updated', handler);
    return () => socket.off('incident:updated', handler);
  }, [socket]);

  const updateStatus = async (incident, newStatus) => {
    try {
      await api.patch(`/incidents/${incident._id}/status`, { status: newStatus });
      setIncidents((prev) =>
        prev.map((i) => (i._id === incident._id ? { ...i, status: newStatus } : i))
      );
      toast.success('Status updated', `Incident marked as ${newStatus}`);
    } catch {
      // Offline fallback: queue update
      await addToSyncQueue({
        url: `/incidents/${incident._id}/status`,
        method: 'PATCH',
        payload: { status: newStatus },
      });
      setIncidents((prev) =>
        prev.map((i) => (i._id === incident._id ? { ...i, status: newStatus } : i))
      );
      toast.info('Offline', 'Status queued for synchronization');
    }
  };

  const activeIncidents = incidents.filter((i) => i.status !== 'resolved');
  const resolvedIncidents = incidents.filter((i) => i.status === 'resolved');

  if (loading) {
    return (
      <div className={styles.container}>
        <Skeleton height="32px" width="220px" style={{ marginBottom: '16px' }} />
        <Skeleton height="120px" style={{ marginBottom: '12px' }} />
        <Skeleton height="120px" />
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>My Operations Assignments</h1>
          <p className={styles.subtitle}>
            Incidents dispatched to you for on-ground response and resolution.
          </p>
        </div>
      </header>

      {/* Active Incidents */}
      <section style={{ marginBottom: 'var(--space-8)' }}>
        <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: '0 0 var(--space-4)', color: 'var(--color-ink)' }}>
          Active Tasks ({activeIncidents.length})
        </h2>

        {activeIncidents.length === 0 ? (
          <EmptyState
            title="No Active Assignments"
            description="You currently have no open incidents dispatched to your queue."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            {activeIncidents.map((incident) => {
              const currentStepIdx = STATUS_FLOW.indexOf(incident.status);
              const next = NEXT_ACTION[incident.status];

              return (
                <article key={incident._id} className={styles.reportItem}>
                  <div className={styles.reportHeader}>
                    <div>
                      <h3 className={styles.reportTitle}>{incident.title}</h3>
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', display: 'block', marginTop: '2px' }}>
                        {incident.location && `Location: ${incident.location} • `}
                        Reported {new Date(incident.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <Pill variant={incident.priority === 'critical' ? 'danger' : 'neutral'}>
                        {incident.priority}
                      </Pill>
                      <Pill variant="quiet">{incident.category}</Pill>
                    </div>
                  </div>

                  {incident.description && (
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)', margin: 'var(--space-2) 0' }}>
                      {incident.description}
                    </p>
                  )}

                  {/* Flow tracker */}
                  <div className={styles.stepTracker}>
                    {STATUS_FLOW.map((s, idx) => {
                      const isDone = currentStepIdx > idx;
                      const isActive = currentStepIdx === idx;
                      return (
                        <span
                          key={s}
                          className={`${styles.stepPill}${isActive ? ` ${styles.stepPillActive}` : ''}${
                            isDone ? ` ${styles.stepPillDone}` : ''
                          }`}
                        >
                          {s.replace('-', ' ')}
                        </span>
                      );
                    })}
                  </div>

                  <div style={{ marginTop: 'var(--space-4)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Link to={`/incidents/${incident._id}`} style={{ textDecoration: 'none' }}>
                      <Button variant="ghost" size="sm">
                        View Details
                      </Button>
                    </Link>

                    {next && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => updateStatus(incident, next.next)}
                      >
                        {next.label}
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Resolved Incidents */}
      {resolvedIncidents.length > 0 && (
        <section>
          <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: '0 0 var(--space-4)', color: 'var(--color-ink)' }}>
            Completed Tasks ({resolvedIncidents.length})
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {resolvedIncidents.map((incident) => (
              <div
                key={incident._id}
                style={{
                  background: 'var(--color-paper-2)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-sm)',
                  padding: 'var(--space-3) var(--space-4)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 'var(--text-xs)',
                }}
              >
                <div>
                  <strong style={{ color: 'var(--color-ink)' }}>{incident.title}</strong>
                  {incident.location && <span style={{ color: 'var(--color-muted)', marginLeft: '8px' }}>({incident.location})</span>}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Pill variant="in">Resolved</Pill>
                  <Link to={`/incidents/${incident._id}`} style={{ textDecoration: 'none' }}>
                    <Button variant="ghost" size="sm" style={{ minHeight: '26px', padding: '2px 8px' }}>
                      View
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
