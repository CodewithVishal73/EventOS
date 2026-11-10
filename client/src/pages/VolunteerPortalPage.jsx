import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Users, Radio, CheckCircle, AlertCircle, MapPin, Clock, X, ChevronRight, Check } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useSocket } from '../context/SocketContext';
import { addToSyncQueue } from '../lib/db';
import Button from '../ui/Button';
import Pill from '../ui/Pill';
import Skeleton from '../ui/Skeleton';
import EmptyState from '../ui/EmptyState';

const NEXT_ACTION_META = {
  assigned: { label: 'Accept Assignment', next: 'accepted' },
  accepted: { label: 'On The Way', next: 'on-the-way' },
  'on-the-way': { label: 'Arrived at Location', next: 'arrived' },
  arrived: { label: 'Complete & Resolve', next: 'resolved' },
};

export default function VolunteerPortalPage() {
  const { eventId: paramEventId } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const { socket, connected } = useSocket();

  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [availability, setAvailability] = useState('available');
  const [currentZoneId, setCurrentZoneId] = useState('');
  const [eventZones, setEventZones] = useState([]);

  // Resolve modal state
  const [resolvingIncident, setResolvingIncident] = useState(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Decline modal state
  const [decliningIncident, setDecliningIncident] = useState(null);
  const [declineReason, setDeclineReason] = useState('');

  // 1. Fetch User Assignments
  const loadAssignments = useCallback(async () => {
    try {
      const res = await api.get('/me/assignments');
      let data = res.data?.data || [];
      if (paramEventId) {
        data = data.filter((i) => String(i.event?._id || i.event) === String(paramEventId));
      }
      setAssignments(data);
    } catch (err) {
      console.warn('Failed to load assignments:', err);
      toast.error('Could not load volunteer assignments');
    } finally {
      setLoading(false);
    }
  }, [paramEventId, toast]);

  // 2. Fetch Zones for current event if paramEventId is present
  useEffect(() => {
    if (paramEventId) {
      api.get(`/zones?eventId=${paramEventId}`)
        .then((res) => setEventZones(res.data?.data || []))
        .catch(() => {});
    }
  }, [paramEventId]);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  // 3. Socket real-time listeners for updates
  useEffect(() => {
    if (!socket) return;

    const handleIncidentUpdate = (updated) => {
      setAssignments((prev) => {
        const exists = prev.some((i) => i._id === updated._id);
        if (exists) {
          if (updated.assignedTo?._id && String(updated.assignedTo._id) !== String(user?._id)) {
            toast.info(`Incident "${updated.title}" was reassigned`);
            return prev.filter((i) => i._id !== updated._id);
          }
          return prev.map((i) => (i._id === updated._id ? updated : i));
        }
        if (updated.assignedTo?._id && String(updated.assignedTo._id) === String(user?._id)) {
          toast.success(`New Task Assigned: ${updated.title}`);
          return [updated, ...prev];
        }
        return prev;
      });
    };

    socket.on('incident:updated', handleIncidentUpdate);
    socket.on('incident:new', handleIncidentUpdate);

    return () => {
      socket.off('incident:updated', handleIncidentUpdate);
      socket.off('incident:new', handleIncidentUpdate);
    };
  }, [socket, user?._id, toast]);

  // Update Volunteer Availability
  const handleAvailabilityChange = async (newStatus) => {
    setAvailability(newStatus);
    try {
      await api.patch('/volunteers/me/availability', {
        availability: newStatus,
        zoneId: currentZoneId || null,
        eventId: paramEventId || null,
      });
      toast.success(`Availability updated to ${newStatus}`);
    } catch {
      toast.info(`Status cached as ${newStatus} (offline)`);
    }
  };

  // One-touch Status Progression Handler
  const handleAdvanceStatus = async (incident) => {
    const meta = NEXT_ACTION_META[incident.status];
    if (!meta) return;

    if (meta.next === 'resolved') {
      setResolvingIncident(incident);
      return;
    }

    try {
      setAssignments((prev) =>
        prev.map((i) => (i._id === incident._id ? { ...i, status: meta.next } : i))
      );

      await api.patch(`/incidents/${incident._id}/status`, { status: meta.next });
      toast.success(`Incident updated: ${meta.next}`);
    } catch {
      await addToSyncQueue({
        url: `/incidents/${incident._id}/status`,
        method: 'PATCH',
        payload: { status: meta.next },
      });
      toast.info('Network unavailable: Action queued for synchronization');
    }
  };

  // Submit Resolution Modal
  const handleConfirmResolve = async () => {
    if (!resolvingIncident) return;
    setIsSubmitting(true);
    try {
      await api.patch(`/incidents/${resolvingIncident._id}/status`, {
        status: 'resolved',
        resolutionNote,
      });
      setAssignments((prev) =>
        prev.map((i) =>
          i._id === resolvingIncident._id
            ? { ...i, status: 'resolved', resolutionNote }
            : i
        )
      );
      toast.success('Incident resolved successfully');
      setResolvingIncident(null);
      setResolutionNote('');
    } catch {
      await addToSyncQueue({
        url: `/incidents/${resolvingIncident._id}/status`,
        method: 'PATCH',
        payload: { status: 'resolved', resolutionNote },
      });
      setAssignments((prev) =>
        prev.map((i) =>
          i._id === resolvingIncident._id
            ? { ...i, status: 'resolved', resolutionNote }
            : i
        )
      );
      toast.info('Resolution recorded locally and queued');
      setResolvingIncident(null);
      setResolutionNote('');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Decline
  const handleConfirmDecline = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!decliningIncident) return;
    try {
      await api.patch(`/incidents/${decliningIncident._id}/assign`, {
        volunteerId: null,
        reason: `Volunteer declined: ${declineReason || 'Volunteer declined assignment'}`,
      });
      setAssignments((prev) => prev.filter((i) => i._id !== decliningIncident._id));
      toast.info('Assignment declined. Ops dispatcher has been notified.');
      setDecliningIncident(null);
      setDeclineReason('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not decline assignment');
    }
  };

  const activeTasks = assignments.filter((a) => !['resolved', 'cancelled'].includes(a.status));
  const completedTasks = assignments.filter((a) => ['resolved', 'cancelled'].includes(a.status));

  return (
    <div style={{ maxWidth: '720px', margin: '0 auto', padding: 'var(--space-6) var(--space-4) 5rem' }}>
      {/* Header */}
      <header style={{ marginBottom: 'var(--space-6)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Users size={20} style={{ color: 'var(--color-ink)' }} />
              <h1 style={{ fontSize: 'var(--text-xl)', fontWeight: 700, margin: 0, color: 'var(--color-ink)' }}>
                Volunteer Field Ops
              </h1>
            </div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', marginTop: '2px' }}>
              {user?.name} • One-touch incident dispatch and response
            </div>
          </div>
          <Pill variant={connected ? 'in' : 'neutral'}>
            <Radio size={12} style={{ marginRight: '4px' }} />
            {connected ? 'Ops Live' : 'Offline / Queued'}
          </Pill>
        </div>
      </header>

      {/* Live Availability Bar */}
      <section
        style={{
          background: 'var(--color-paper)',
          borderRadius: 'var(--radius-sm)',
          border: '1px solid var(--color-border)',
          padding: 'var(--space-4)',
          marginBottom: 'var(--space-6)',
        }}
      >
        <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-muted)', marginBottom: 'var(--space-2)', textTransform: 'uppercase' }}>
          My Availability Status
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 'var(--space-2)' }}>
          {[
            { id: 'available', label: 'Available' },
            { id: 'busy', label: 'Busy' },
            { id: 'offline', label: 'Offline' },
          ].map((mode) => {
            const isCurrent = availability === mode.id;
            return (
              <Button
                key={mode.id}
                type="button"
                variant={isCurrent ? 'primary' : 'secondary'}
                size="md"
                onClick={() => handleAvailabilityChange(mode.id)}
                style={{ width: '100%', minHeight: '44px' }}
              >
                {mode.label}
              </Button>
            );
          })}
        </div>

        {eventZones.length > 0 && (
          <div style={{ marginTop: 'var(--space-3)' }}>
            <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-muted)' }}>
              Current Assigned Zone:
            </label>
            <select
              value={currentZoneId}
              onChange={(e) => {
                setCurrentZoneId(e.target.value);
                api.patch('/volunteers/me/availability', {
                  availability,
                  zoneId: e.target.value,
                  eventId: paramEventId,
                }).catch(() => {});
              }}
              style={{
                width: '100%',
                padding: '8px 12px',
                marginTop: '4px',
                background: 'var(--color-paper-2)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-sm)',
                fontSize: 'var(--text-sm)',
                color: 'var(--color-ink)',
              }}
            >
              <option value="">Floating (No specific zone)</option>
              {eventZones.map((z) => (
                <option key={z._id} value={z._id}>
                  {z.name} ({z.status})
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {/* Active Tasks Feed */}
      <section style={{ marginBottom: 'var(--space-8)' }}>
        <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 700, color: 'var(--color-ink)', marginBottom: 'var(--space-3)' }}>
          Active Assignments ({activeTasks.length})
        </h2>

        {loading ? (
          <div>
            <Skeleton height="100px" style={{ marginBottom: '12px' }} />
            <Skeleton height="100px" />
          </div>
        ) : activeTasks.length === 0 ? (
          <EmptyState
            title="All Queues Clear"
            description="No active tasks assigned to you right now. Stay tuned for dispatch updates."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            {activeTasks.map((inc) => {
              const meta = NEXT_ACTION_META[inc.status];
              return (
                <article
                  key={inc._id}
                  style={{
                    background: 'var(--color-paper)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-sm)',
                    padding: 'var(--space-4)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 'var(--space-2)' }}>
                    <div>
                      <h3 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: 0, color: 'var(--color-ink)' }}>
                        {inc.title}
                      </h3>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', display: 'flex', gap: '8px', alignItems: 'center', marginTop: '2px' }}>
                        {inc.location && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <MapPin size={12} /> {inc.location}
                          </span>
                        )}
                        {inc.type && <span>• {inc.type}</span>}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      <Pill variant={inc.priority === 'critical' ? 'danger' : 'neutral'}>
                        {inc.priority}
                      </Pill>
                      <Pill variant={inc.status === 'accepted' ? 'on' : 'quiet'}>
                        {inc.status}
                      </Pill>
                    </div>
                  </div>

                  {inc.description && (
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)', margin: 'var(--space-2) 0' }}>
                      {inc.description}
                    </p>
                  )}

                  <div style={{ display: 'flex', gap: '8px', marginTop: 'var(--space-3)' }}>
                    {meta && (
                      <Button
                        type="button"
                        variant="primary"
                        size="md"
                        onClick={() => handleAdvanceStatus(inc)}
                        style={{ flex: 1 }}
                      >
                        {meta.label}
                      </Button>
                    )}
                    {inc.status === 'assigned' && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="md"
                        onClick={() => setDecliningIncident(inc)}
                      >
                        Decline
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Completed Tasks Feed */}
      {completedTasks.length > 0 && (
        <section>
          <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 700, color: 'var(--color-ink)', marginBottom: 'var(--space-3)' }}>
            Completed Tasks ({completedTasks.length})
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {completedTasks.map((inc) => (
              <div
                key={inc._id}
                style={{
                  background: 'var(--color-paper-2)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-sm)',
                  padding: 'var(--space-3)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 'var(--text-xs)',
                }}
              >
                <div>
                  <strong style={{ color: 'var(--color-ink)' }}>{inc.title}</strong>
                  {inc.location && <span style={{ color: 'var(--color-muted)', marginLeft: '6px' }}>({inc.location})</span>}
                </div>
                <Pill variant="in">Resolved</Pill>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Resolve Modal */}
      {resolvingIncident && (
        <div
          role="dialog"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(18, 18, 18, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            zIndex: 1000,
          }}
        >
          <div
            style={{
              background: 'var(--color-paper)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius-sm)',
              padding: 'var(--space-6)',
              maxWidth: '480px',
              width: '100%',
            }}
          >
            <h3 style={{ fontSize: 'var(--text-lg)', fontWeight: 700, margin: '0 0 var(--space-2)' }}>
              Complete & Resolve Incident
            </h3>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)', marginBottom: 'var(--space-4)' }}>
              {resolvingIncident.title} • {resolvingIncident.location}
            </p>

            <label style={{ display: 'block', fontSize: 'var(--text-xs)', fontWeight: 600, marginBottom: '4px' }}>
              Resolution Summary
            </label>
            <textarea
              style={{
                width: '100%',
                padding: '8px 12px',
                background: 'var(--color-paper-2)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-sm)',
                fontSize: 'var(--text-sm)',
                minHeight: '80px',
                color: 'var(--color-ink)',
                marginBottom: 'var(--space-4)',
              }}
              placeholder="Detail actions taken, team members involved, or facilities repaired..."
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <Button type="button" variant="ghost" size="sm" onClick={() => setResolvingIncident(null)}>
                Cancel
              </Button>
              <Button type="button" variant="primary" size="sm" disabled={isSubmitting} onClick={handleConfirmResolve}>
                {isSubmitting ? 'Resolving...' : 'Confirm Resolution'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Decline Modal */}
      {decliningIncident && (
        <div
          role="dialog"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(18, 18, 18, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            zIndex: 1000,
          }}
        >
          <div
            style={{
              background: 'var(--color-paper)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius-sm)',
              padding: 'var(--space-6)',
              maxWidth: '480px',
              width: '100%',
            }}
          >
            <h3 style={{ fontSize: 'var(--text-lg)', fontWeight: 700, margin: '0 0 var(--space-2)' }}>
              Decline Assignment
            </h3>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)', marginBottom: 'var(--space-4)' }}>
              This task will be returned to the incident dispatcher for re-assignment.
            </p>

            <label style={{ display: 'block', fontSize: 'var(--text-xs)', fontWeight: 600, marginBottom: '4px' }}>
              Reason (Optional)
            </label>
            <input
              type="text"
              style={{
                width: '100%',
                padding: '8px 12px',
                background: 'var(--color-paper-2)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-sm)',
                fontSize: 'var(--text-sm)',
                color: 'var(--color-ink)',
                marginBottom: 'var(--space-4)',
              }}
              placeholder="e.g. Currently occupied at North Gate, off shift..."
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <Button type="button" variant="ghost" size="sm" onClick={() => setDecliningIncident(null)}>
                Back
              </Button>
              <Button type="button" variant="danger" size="sm" onClick={handleConfirmDecline}>
                Confirm Decline
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
