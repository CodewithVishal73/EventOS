import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, AlertTriangle, UserCheck, Clock, MapPin } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Button from '../ui/Button';
import Pill from '../ui/Pill';
import Skeleton from '../ui/Skeleton';
import EmptyState from '../ui/EmptyState';
import styles from './IncidentPages.module.css';

export default function IncidentDetailPage() {
  const { id } = useParams();
  const { user, isOrganizer } = useAuth();
  const toast = useToast();
  const [incident, setIncident] = useState(null);
  const [volunteers, setVolunteers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [assigning, setAssigning] = useState(false);
  const [selectedVol, setSelectedVol] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const [incRes, volRes] = await Promise.all([
          api.get(`/incidents/${id}`),
          api.get(`/volunteers?availability=available`).catch(() => ({ data: { data: [] } })),
        ]);
        setIncident(incRes.data.data);
        setVolunteers(volRes.data.data || []);
      } catch {
        toast.error('Error', 'Could not load incident details');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id, toast]);

  const handleAssign = async () => {
    if (!selectedVol) {
      toast.warning('Select a volunteer', '');
      return;
    }
    setAssigning(true);
    try {
      const res = await api.patch(`/incidents/${id}/assign`, { volunteerId: selectedVol });
      setIncident(res.data.data);
      toast.success('Volunteer Assigned', 'Incident has been assigned.');
    } catch (err) {
      toast.error('Error', err.response?.data?.message || 'Assignment failed');
    } finally {
      setAssigning(false);
    }
  };

  if (loading) {
    return (
      <div className={styles.container}>
        <Skeleton height="32px" width="220px" style={{ marginBottom: '16px' }} />
        <Skeleton height="120px" />
      </div>
    );
  }

  if (!incident) {
    return (
      <div className={styles.container} style={{ maxWidth: '600px', margin: '4rem auto', textAlign: 'center' }}>
        <EmptyState
          title="Incident Not Found"
          description="The requested incident could not be found."
          action={
            <Link to="/my-reports">
              <Button variant="primary" size="sm">Back to My Reports</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className={styles.container} style={{ maxWidth: '640px' }}>
      <Link to="/my-reports" className={styles.backLink}>
        <ArrowLeft size={14} /> Back to My Reports
      </Link>

      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>{incident.title}</h1>
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)' }}>
            Reported on {new Date(incident.createdAt).toLocaleString()}
          </span>
        </div>

        <div style={{ display: 'flex', gap: '6px' }}>
          <Pill variant={incident.priority === 'critical' ? 'danger' : 'neutral'}>
            {incident.priority}
          </Pill>
          <Pill variant={incident.status === 'resolved' ? 'in' : 'quiet'}>
            {incident.status}
          </Pill>
        </div>
      </header>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Incident Details</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)' }}>
          <div>
            <strong style={{ color: 'var(--color-ink)' }}>Type: </strong>
            <span style={{ textTransform: 'capitalize' }}>{incident.type}</span>
          </div>
          {incident.event?.name && (
            <div>
              <strong style={{ color: 'var(--color-ink)' }}>Event: </strong>
              <span>{incident.event.name}</span>
            </div>
          )}
          {incident.location && (
            <div>
              <strong style={{ color: 'var(--color-ink)' }}>Location: </strong>
              <span>{incident.location}</span>
            </div>
          )}
          {incident.zoneName && (
            <div>
              <strong style={{ color: 'var(--color-ink)' }}>Zone: </strong>
              <span>{incident.zoneName}</span>
            </div>
          )}
          {incident.description && (
            <div style={{ marginTop: 'var(--space-2)', paddingTop: 'var(--space-2)', borderTop: '1px solid var(--color-border)', lineHeight: 'var(--leading-normal)' }}>
              {incident.description}
            </div>
          )}
        </div>
      </section>

      {/* Volunteer Assignment Section for Organizers / Staff */}
      {isOrganizer && incident.status !== 'resolved' && (
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Dispatch Volunteer</h2>
          <div className={styles.formGroup}>
            <label className={styles.label} htmlFor="select-volunteer">Available Volunteers</label>
            <select
              id="select-volunteer"
              value={selectedVol}
              onChange={(e) => setSelectedVol(e.target.value)}
              className={styles.select}
            >
              <option value="">Select Volunteer</option>
              {volunteers.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.name} ({v.phone || 'Available'})
                </option>
              ))}
            </select>
          </div>
          <Button
            type="button"
            variant="primary"
            onClick={handleAssign}
            loading={assigning}
          >
            Assign Volunteer
          </Button>
        </section>
      )}

      {incident.assignedTo && (
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Assigned Responder</h2>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)' }}>
            <strong>{incident.assignedTo.name || 'Volunteer Assigned'}</strong>
            {incident.assignedTo.phone && (
              <span style={{ display: 'block', marginTop: '2px' }}>
                Contact: {incident.assignedTo.phone}
              </span>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
