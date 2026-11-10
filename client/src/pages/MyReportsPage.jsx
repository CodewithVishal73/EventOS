import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Plus } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useSocket } from '../context/SocketContext';
import Button from '../ui/Button';
import Pill from '../ui/Pill';
import Skeleton from '../ui/Skeleton';
import EmptyState from '../ui/EmptyState';
import styles from './IncidentPages.module.css';

const STATUS_STEPS = ['reported', 'assigned', 'accepted', 'on-the-way', 'arrived', 'resolved'];

export default function MyReportsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const { socket } = useSocket();

  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);

  const reportsRef = useRef(reports);
  useEffect(() => {
    reportsRef.current = reports;
  }, [reports]);

  const loadReports = async () => {
    try {
      const res = await api.get('/me/incidents');
      setReports(res.data.data || []);
    } catch (err) {
      toast.error('Failed to load your reported incidents');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  useEffect(() => {
    if (!socket || !user?._id) return;

    const handleUpdate = (updated) => {
      if (!updated || !updated._id) return;

      const existing = reportsRef.current.find((r) => r._id === updated._id);

      setReports((prev) => {
        const idx = prev.findIndex((r) => r._id === updated._id);
        if (idx !== -1) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], ...updated };
          return copy;
        }
        return [updated, ...prev];
      });

      if (existing && updated.status && existing.status !== updated.status) {
        toast.info(`Update on incident: "${updated.title || existing.title}" -> ${String(updated.status).toUpperCase()}`);
      }
    };

    socket.on('incident:updated', handleUpdate);
    socket.on('incident:new', handleUpdate);

    return () => {
      socket.off('incident:updated', handleUpdate);
      socket.off('incident:new', handleUpdate);
    };
  }, [socket, user?._id, toast]);

  if (loading) {
    return (
      <div className={styles.container}>
        <Skeleton height="32px" width="220px" style={{ marginBottom: '16px' }} />
        <Skeleton height="100px" style={{ marginBottom: '12px' }} />
        <Skeleton height="100px" />
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>My Incident Reports</h1>
          <p className={styles.subtitle}>
            Live status, dispatcher updates, and volunteer arrival tracking
          </p>
        </div>

        <Link to="/report-incident" style={{ textDecoration: 'none' }}>
          <Button variant="primary" size="sm">
            <Plus size={14} style={{ marginRight: '4px' }} />
            New Report
          </Button>
        </Link>
      </header>

      {reports.length === 0 ? (
        <EmptyState
          title="No Incidents Reported"
          description="If you notice medical emergencies, crowd bottlenecks, or facilities issues, submit a report here."
          action={
            <Link to="/report-incident">
              <Button variant="primary" size="sm">Report an Incident</Button>
            </Link>
          }
        />
      ) : (
        <div>
          {reports.map((report) => {
            const currentStepIdx = STATUS_STEPS.indexOf(report.status);
            return (
              <article key={report._id} className={styles.reportItem}>
                <div className={styles.reportHeader}>
                  <div>
                    <h2 className={styles.reportTitle}>{report.title}</h2>
                    <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', marginTop: '2px', display: 'block' }}>
                      Reported {new Date(report.createdAt).toLocaleString()}
                      {report.event?.name && ` • Event: ${report.event.name}`}
                      {report.location && ` • Location: ${report.location}`}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <Pill variant={report.priority === 'critical' ? 'danger' : 'neutral'}>
                      {report.priority}
                    </Pill>
                    <Pill variant={report.status === 'resolved' ? 'in' : 'quiet'}>
                      {report.status}
                    </Pill>
                  </div>
                </div>

                {report.description && (
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)', margin: 'var(--space-2) 0' }}>
                    {report.description}
                  </p>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--text-xs)', margin: 'var(--space-2) 0', color: 'var(--color-muted)' }}>
                  <div>
                    <span>Assigned Volunteer: </span>
                    <strong style={{ color: 'var(--color-ink)' }}>{report.assignedTo?.name || 'Awaiting dispatch'}</strong>
                    {report.assignedTo?.phone && (
                      <span style={{ color: 'var(--color-accent)', marginLeft: '6px' }}>
                        (📞 {report.assignedTo.phone})
                      </span>
                    )}
                  </div>
                  {report.eta && (
                    <span style={{ fontWeight: 600, color: 'var(--color-ink)' }}>
                      ETA: {report.eta}
                    </span>
                  )}
                </div>

                {/* Status progression tracker */}
                <div className={styles.stepTracker}>
                  {STATUS_STEPS.map((step, idx) => {
                    const isDone = currentStepIdx > idx;
                    const isActive = currentStepIdx === idx;
                    return (
                      <span
                        key={step}
                        className={`${styles.stepPill}${isActive ? ` ${styles.stepPillActive}` : ''}${
                          isDone ? ` ${styles.stepPillDone}` : ''
                        }`}
                      >
                        {step.replace('-', ' ')}
                      </span>
                    );
                  })}
                </div>

                <div style={{ marginTop: 'var(--space-3)', display: 'flex', justifyContent: 'flex-end' }}>
                  <Link to={`/incidents/${report._id}`} style={{ textDecoration: 'none' }}>
                    <Button variant="secondary" size="sm">
                      View Details
                    </Button>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
