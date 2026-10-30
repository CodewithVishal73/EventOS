import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useSocket } from '../context/SocketContext';
import { addToSyncQueue } from '../lib/db';

const NEXT_ACTION_META = {
  assigned: { label: '🤝 Accept Assignment', next: 'accepted', color: '#16a34a' },
  accepted: { label: '🚗 On The Way', next: 'on-the-way', color: '#2563eb' },
  'on-the-way': { label: '📍 Arrived at Location', next: 'arrived', color: '#7c3aed' },
  arrived: { label: '✅ Complete & Resolve', next: 'resolved', color: '#059669' },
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
      let data = res.data.data || [];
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
        .then((res) => setEventZones(res.data.data || []))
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
          // If reassigned away from this volunteer, remove it
          if (updated.assignedTo?._id && String(updated.assignedTo._id) !== String(user?._id)) {
            toast.info(`Incident "${updated.title}" was reassigned`);
            return prev.filter((i) => i._id !== updated._id);
          }
          return prev.map((i) => (i._id === updated._id ? updated : i));
        }
        // If newly assigned to this user, add it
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
  const handleAvailabilityChange = async (newAvail) => {
    setAvailability(newAvail);
    try {
      await api.patch('/volunteers/me/availability', {
        availability: newAvail,
        zoneId: currentZoneId || undefined,
        eventId: paramEventId || assignments[0]?.event?._id || assignments[0]?.event,
      });
      toast.success(`Status updated to ${newAvail.toUpperCase()}`);
    } catch (err) {
      console.warn('Availability update fallback:', err);
      toast.info(`Availability set locally: ${newAvail.toUpperCase()}`);
    }
  };

  // Progression Action
  const handleProgress = async (incident) => {
    const action = NEXT_ACTION_META[incident.status];
    if (!action) return;

    if (action.next === 'resolved') {
      setResolvingIncident(incident);
      setResolutionNote('');
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const opId = `inc_stat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await addToSyncQueue({
        operationId: opId,
        entityType: 'incident',
        action: 'status',
        entityId: incident._id,
        eventId: incident.event?._id || incident.event,
        payload: { status: action.next },
        clientTimestamp: new Date().toISOString(),
        label: `Incident ${action.next.toUpperCase()}: ${incident.title}`,
      });
      setAssignments((prev) =>
        prev.map((i) => (i._id === incident._id ? { ...i, status: action.next, offlineQueued: true } : i))
      );
      toast.info('Queued Offline 📦', 'Update will sync once connected');
      return;
    }

    try {
      const res = await api.patch(`/incidents/${incident._id}/status`, {
        status: action.next,
      });
      setAssignments((prev) => prev.map((i) => (i._id === incident._id ? res.data.data : i)));
      toast.success(`Status updated: ${action.next.toUpperCase()}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Update failed');
    }
  };

  // Submit Resolution
  const handleResolveSubmit = async (e) => {
    e.preventDefault();
    if (!resolutionNote.trim()) {
      toast.error('A resolution note is required to resolve this incident');
      return;
    }

    setIsSubmitting(true);
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const opId = `inc_stat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        await addToSyncQueue({
          operationId: opId,
          entityType: 'incident',
          action: 'status',
          entityId: resolvingIncident._id,
          eventId: resolvingIncident.event?._id || resolvingIncident.event,
          payload: { status: 'resolved', note: resolutionNote },
          clientTimestamp: new Date().toISOString(),
          label: `Resolved: ${resolvingIncident.title}`,
        });
        setAssignments((prev) =>
          prev.map((i) =>
            i._id === resolvingIncident._id
              ? { ...i, status: 'resolved', resolutionNote, offlineQueued: true }
              : i
          )
        );
        toast.info('Queued Offline 📦', 'Resolution will sync when online');
        setResolvingIncident(null);
        return;
      }

      const res = await api.patch(`/incidents/${resolvingIncident._id}/status`, {
        status: 'resolved',
        note: resolutionNote,
      });
      setAssignments((prev) => prev.map((i) => (i._id === resolvingIncident._id ? res.data.data : i)));
      toast.success('Incident resolved! Great work.');
      setResolvingIncident(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to resolve incident');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Decline Assignment
  const handleDeclineSubmit = async (e) => {
    e.preventDefault();
    if (!declineReason.trim()) {
      toast.error('Please enter a reason for declining');
      return;
    }

    setIsSubmitting(true);
    try {
      // Reassignment request: resets assignment on server
      await api.patch(`/incidents/${decliningIncident._id}/assign`, {
        volunteerId: null,
        reason: `Volunteer declined: ${declineReason}`,
      });
      setAssignments((prev) => prev.filter((i) => i._id !== decliningIncident._id));
      toast.info('Assignment declined. Dispatchers notified.');
      setDecliningIncident(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not decline assignment');
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeTasks = assignments.filter((a) => !['resolved', 'cancelled'].includes(a.status));
  const completedTasks = assignments.filter((a) => ['resolved', 'cancelled'].includes(a.status));

  return (
    <div style={{ maxWidth: '680px', margin: '0 auto', padding: '1rem 1rem 5rem' }}>
      {/* Header */}
      <div style={{ marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <div>
            <h1 style={{ fontSize: '1.4rem', fontWeight: 800, margin: 0, color: '#0f172a' }}>
              🤝 Volunteer Field Ops
            </h1>
            <div style={{ fontSize: '0.85rem', color: '#64748b' }}>
              {user?.name} • One-touch incident dispatch & response
            </div>
          </div>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: connected ? '#16a34a' : '#d97706' }}>
            {connected ? '🟢 Ops Live' : '🟠 Offline / Queued'}
          </div>
        </div>
      </div>

      {/* Live Availability Bar (Big touch pills) */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1rem',
          marginBottom: '1.5rem',
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        }}
      >
        <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#475569', marginBottom: '8px', textTransform: 'uppercase' }}>
          My Availability Status
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
          {[
            { id: 'available', label: '🟢 Available', bg: '#ecfdf5', color: '#047857', activeBg: '#10b981', activeColor: '#ffffff' },
            { id: 'busy', label: '🟠 Busy', bg: '#fff7ed', color: '#c2410c', activeBg: '#f97316', activeColor: '#ffffff' },
            { id: 'offline', label: '⚪ Offline', bg: '#f1f5f9', color: '#475569', activeBg: '#64748b', activeColor: '#ffffff' },
          ].map((mode) => {
            const isCurrent = availability === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => handleAvailabilityChange(mode.id)}
                style={{
                  minHeight: '48px',
                  borderRadius: '8px',
                  fontWeight: 700,
                  fontSize: '0.9rem',
                  border: isCurrent ? 'none' : '1px solid #cbd5e1',
                  background: isCurrent ? mode.activeBg : mode.bg,
                  color: isCurrent ? mode.activeColor : mode.color,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {mode.label}
              </button>
            );
          })}
        </div>

        {eventZones.length > 0 && (
          <div style={{ marginTop: '12px' }}>
            <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>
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
              className="form-input"
              style={{ marginTop: '4px', fontSize: '0.85rem' }}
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
      </div>

      {/* Active Tasks Feed */}
      <div style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#1e293b', marginBottom: '12px' }}>
          Active Assignments ({activeTasks.length})
        </h2>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '2rem' }}>
            <div className="spinner spinner-md" />
          </div>
        ) : activeTasks.length === 0 ? (
          <div
            style={{
              background: '#f8fafc',
              border: '2px dashed #cbd5e1',
              borderRadius: '12px',
              padding: '2.5rem 1rem',
              textAlign: 'center',
            }}
          >
            <span style={{ fontSize: '2.5rem' }}>🎯</span>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '8px 0 4px', color: '#334155' }}>
              No Active Tasks
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748b', margin: 0 }}>
              Dispatchers will route incidents to you based on your zone and availability.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {activeTasks.map((inc) => {
              const actionMeta = NEXT_ACTION_META[inc.status];
              const isCrit = inc.priority === 'critical';

              return (
                <div
                  key={inc._id}
                  style={{
                    background: '#ffffff',
                    border: isCrit ? '2px solid #ef4444' : '1px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '1.25rem',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        background: isCrit ? '#fee2e2' : '#eff6ff',
                        color: isCrit ? '#dc2626' : '#2563eb',
                      }}
                    >
                      {inc.priority} • {inc.type}
                    </span>

                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        color: '#64748b',
                      }}
                    >
                      {inc.status}
                    </span>
                  </div>

                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: '0 0 6px', color: '#0f172a' }}>
                    {inc.title}
                  </h3>

                  <div style={{ fontSize: '0.9rem', color: '#334155', marginBottom: '10px' }}>
                    📍 <strong>{inc.location || 'Venue'}</strong>
                    {inc.zone?.name && <span> ({inc.zone.name})</span>}
                  </div>

                  {inc.description && (
                    <p style={{ fontSize: '0.85rem', color: '#64748b', background: '#f8fafc', padding: '8px 12px', borderRadius: '6px', margin: '0 0 12px' }}>
                      {inc.description}
                    </p>
                  )}

                  {/* Big Touch Action Buttons (min 48px height for thumbs) */}
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {actionMeta && (
                      <button
                        type="button"
                        onClick={() => handleProgress(inc)}
                        style={{
                          flex: 1,
                          minHeight: '48px',
                          background: actionMeta.color,
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '8px',
                          fontWeight: 700,
                          fontSize: '0.95rem',
                          cursor: 'pointer',
                          boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                        }}
                      >
                        {actionMeta.label}
                      </button>
                    )}

                    {inc.status === 'assigned' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDecliningIncident(inc);
                          setDeclineReason('');
                        }}
                        style={{
                          minHeight: '48px',
                          padding: '0 16px',
                          background: '#fef2f2',
                          color: '#dc2626',
                          border: '1px solid #fecaca',
                          borderRadius: '8px',
                          fontWeight: 700,
                          fontSize: '0.85rem',
                          cursor: 'pointer',
                        }}
                      >
                        Decline
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Completed Tasks Accordion */}
      {completedTasks.length > 0 && (
        <div>
          <h2 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '8px' }}>
            Completed Tasks ({completedTasks.length})
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {completedTasks.map((inc) => (
              <div
                key={inc._id}
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  padding: '10px 14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  opacity: 0.8,
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem', color: '#1e293b' }}>
                    {inc.title}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    {inc.location || 'Venue'}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    color: inc.status === 'resolved' ? '#059669' : '#64748b',
                  }}
                >
                  {inc.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Resolve Incident Modal (requires resolution note) */}
      {resolvingIncident && (
        <div className="modal-backdrop" style={{ zIndex: 1200 }}>
          <div className="modal-content" style={{ maxWidth: '440px' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: '0 0 8px', color: '#059669' }}>
              ✅ Resolve Incident
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
              Please provide a resolution note summarizing what action was taken to address: <strong>{resolvingIncident.title}</strong>
            </p>
            <form onSubmit={handleResolveSubmit}>
              <div style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">
                  Resolution Note <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <textarea
                  className="form-input"
                  rows={3}
                  placeholder="e.g. First aid administered, attendee resting in med tent"
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setResolvingIncident(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={isSubmitting || !resolutionNote.trim()}
                  style={{ background: '#059669', borderColor: '#059669' }}
                >
                  {isSubmitting ? 'Saving...' : 'Mark Resolved'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Decline Assignment Modal */}
      {decliningIncident && (
        <div className="modal-backdrop" style={{ zIndex: 1200 }}>
          <div className="modal-content" style={{ maxWidth: '440px' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: '0 0 8px', color: '#dc2626' }}>
              Decline Assignment
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
              Please let dispatchers know why you cannot take this task so it can be routed to another volunteer:
            </p>
            <form onSubmit={handleDeclineSubmit}>
              <div style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">
                  Reason <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Assisting another visitor / out of range"
                  value={declineReason}
                  onChange={(e) => setDeclineReason(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setDecliningIncident(null)}
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="btn btn-danger btn-sm"
                  disabled={isSubmitting || !declineReason.trim()}
                >
                  {isSubmitting ? 'Declining...' : 'Confirm Decline'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

