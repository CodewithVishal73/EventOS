import { useState, useEffect, useMemo } from 'react';
import api from '../../../lib/api';
import { useToast } from '../../../context/ToastContext';
import FormField from '../../components/FormField';
import EmptyState from '../../components/EmptyState';
import SkeletonLoader from '../../components/SkeletonLoader';
import ConfirmDialog from '../../components/ConfirmDialog';
import StatusBadge from '../../components/StatusBadge';

export default function TabSchedule({ event, permissions = [], userRole = '', onRefreshEvent }) {
  const toast = useToast();
  const canManage = permissions.includes('schedule:manage') || userRole === 'admin';

  const [subEvents, setSubEvents] = useState([]);
  const [places, setPlaces] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modal form state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSubEvent, setEditingSubEvent] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  // Prompt for schedule-change announcement
  const [showAnnouncementPrompt, setShowAnnouncementPrompt] = useState(false);
  const [lastAffectedSubEvent, setLastAffectedSubEvent] = useState(null);

  // Delete confirm
  const [deleteId, setDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    type: 'session',
    startTime: '',
    endTime: '',
    venueName: '',
    status: 'scheduled',
    capacity: '',
    registrationRequired: false,
    rules: '',
  });

  const fetchSubEvents = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/events/${event._id}/sub-events`);
      if (res.data.success) {
        setSubEvents(res.data.data);
      }
    } catch (err) {
      toast.error('Failed to load sub-events');
    } finally {
      setLoading(false);
    }
  };

  const fetchPlaces = async () => {
    try {
      const res = await api.get(`/organizer/events/${event._id}/map/places`);
      if (res.data?.success) {
        setPlaces(res.data.data || []);
      }
    } catch {
      // Non-fatal if map is unconfigured
      setPlaces([]);
    }
  };

  useEffect(() => {
    fetchSubEvents();
    fetchPlaces();
  }, [event._id]);

  // Overlap conflict detection
  const conflicts = useMemo(() => {
    const conflictMap = {}; // id -> [conflicting titles]
    for (let i = 0; i < subEvents.length; i++) {
      for (let j = i + 1; j < subEvents.length; j++) {
        const a = subEvents[i];
        const b = subEvents[j];

        if (a.status === 'cancelled' || b.status === 'cancelled') continue;

        // Same venue check
        const sameVenue = a.venueName && b.venueName && a.venueName.toLowerCase().trim() === b.venueName.toLowerCase().trim();
        const sameZone = a.zone && b.zone && String(a.zone._id || a.zone) === String(b.zone._id || b.zone);

        if (sameVenue || sameZone) {
          const aStart = new Date(a.startTime).getTime();
          const aEnd = new Date(a.endTime).getTime();
          const bStart = new Date(b.startTime).getTime();
          const bEnd = new Date(b.endTime).getTime();

          // Time overlap condition: aStart < bEnd && bStart < aEnd
          if (aStart < bEnd && bStart < aEnd) {
            if (!conflictMap[a._id]) conflictMap[a._id] = [];
            if (!conflictMap[b._id]) conflictMap[b._id] = [];
            conflictMap[a._id].push(b.title);
            conflictMap[b._id].push(a.title);
          }
        }
      }
    }
    return conflictMap;
  }, [subEvents]);

  const openCreateModal = () => {
    setEditingSubEvent(null);
    setForm({
      title: '',
      description: '',
      type: 'session',
      startTime: event.startDate ? new Date(event.startDate).toISOString().slice(0, 16) : '',
      endTime: event.startDate ? new Date(new Date(event.startDate).getTime() + 3600000).toISOString().slice(0, 16) : '',
      venueName: typeof event.venue === 'object' ? event.venue?.name || '' : event.venue || '',
      place: '',
      status: 'scheduled',
      capacity: '',
      registrationRequired: false,
      rules: '',
    });
    setErrors({});
    setIsModalOpen(true);
  };

  const openEditModal = (sub) => {
    setEditingSubEvent(sub);
    setForm({
      title: sub.title || '',
      description: sub.description || '',
      type: sub.type || 'session',
      startTime: sub.startTime ? new Date(sub.startTime).toISOString().slice(0, 16) : '',
      endTime: sub.endTime ? new Date(sub.endTime).toISOString().slice(0, 16) : '',
      venueName: sub.venueName || '',
      place: sub.place?._id || sub.place || '',
      status: sub.status || 'scheduled',
      capacity: sub.capacity ?? '',
      registrationRequired: Boolean(sub.registrationRequired),
      rules: Array.isArray(sub.rules) ? sub.rules.join('\n') : '',
    });
    setErrors({});
    setIsModalOpen(true);
  };

  const handleSaveSubEvent = async (e) => {
    e.preventDefault();
    const newErrors = {};
    if (!form.title.trim()) newErrors.title = 'Title is required';
    if (!form.startTime) newErrors.startTime = 'Start time is required';
    if (!form.endTime) newErrors.endTime = 'End time is required';
    if (form.startTime && form.endTime && new Date(form.endTime) <= new Date(form.startTime)) {
      newErrors.endTime = 'End time must be after start time';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        type: form.type,
        startTime: new Date(form.startTime).toISOString(),
        endTime: new Date(form.endTime).toISOString(),
        venueName: form.venueName.trim() || undefined,
        place: form.place || undefined,
        status: form.status,
        capacity: form.capacity ? parseInt(form.capacity, 10) : undefined,
        registrationRequired: form.registrationRequired,
        rules: form.rules ? form.rules.split('\n').map((r) => r.trim()).filter(Boolean) : undefined,
      };

      let affectsAttendees = false;
      if (editingSubEvent) {
        // Check if change affects attendees (rescheduled, cancelled, or time shifted)
        if (
          editingSubEvent.status !== form.status &&
          ['rescheduled', 'cancelled'].includes(form.status)
        ) {
          affectsAttendees = true;
        } else if (
          new Date(editingSubEvent.startTime).getTime() !== new Date(payload.startTime).getTime()
        ) {
          affectsAttendees = true;
        }

        await api.put(`/organizer/events/${event._id}/sub-events/${editingSubEvent._id}`, payload);
        toast.success('Sub-event updated');
      } else {
        await api.post(`/organizer/events/${event._id}/sub-events`, payload);
        toast.success('Sub-event added to schedule');
      }

      setIsModalOpen(false);
      fetchSubEvents();
      onRefreshEvent();

      if (affectsAttendees) {
        setLastAffectedSubEvent({ title: form.title, status: form.status, venue: form.venueName });
        setShowAnnouncementPrompt(true);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save sub-event');
      if (err.response?.data?.errors) {
        setErrors(err.response.data.errors);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await api.delete(`/organizer/events/${event._id}/sub-events/${deleteId}`);
      toast.success('Sub-event deleted');
      setDeleteId(null);
      fetchSubEvents();
      onRefreshEvent();
    } catch (err) {
      toast.error('Failed to delete sub-event');
    } finally {
      setDeleting(false);
    }
  };

  const handleReorder = async (index, direction) => {
    if (!canManage) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= subEvents.length) return;

    const copy = [...subEvents];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);

    const items = copy.map((item, idx) => ({ id: item._id, order: idx }));
    setSubEvents(copy);

    try {
      await api.post(`/organizer/events/${event._id}/sub-events/reorder`, { items });
      toast.success('Schedule order updated');
      onRefreshEvent();
    } catch {
      toast.error('Failed to update schedule order');
      fetchSubEvents();
    }
  };

  const handleQuickAnnouncement = async () => {
    if (!lastAffectedSubEvent) return;
    try {
      await api.post(`/organizer/events/${event._id}/announcements`, {
        title: `Schedule Notice: ${lastAffectedSubEvent.title}`,
        body: `The session "${lastAffectedSubEvent.title}" has been updated (${lastAffectedSubEvent.status}). Please check the schedule for updated times and location.`,
        kind: 'schedule-change',
        published: true,
      });
      toast.success('Schedule-change announcement broadcasted! 📢');
    } catch {
      toast.error('Failed to broadcast announcement');
    } finally {
      setShowAnnouncementPrompt(false);
    }
  };

  return (
    <div>
      {/* Top action row */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1.5rem',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>
            Event Schedule & Sub-Events
          </h2>
          <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
            Manage talks, tracks, competitions, workshops, and ceremonies.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={openCreateModal}
          >
            ➕ Add Sub-Event
          </button>
        )}
      </div>

      {/* Overlap alert banner if any conflict exists */}
      {Object.keys(conflicts).length > 0 && (
        <div
          style={{
            background: '#fef3c7',
            border: '1px solid #fde68a',
            borderRadius: '8px',
            padding: '0.75rem 1rem',
            color: '#92400e',
            fontSize: '0.85rem',
            fontWeight: 600,
            marginBottom: '1.25rem',
          }}
        >
          ⚠️ Schedule Conflict Warning: Overlapping sessions detected in the same venue or zone. Review the highlighted items below.
        </div>
      )}

      {/* Sub-events list */}
      {loading ? (
        <SkeletonLoader count={4} type="row" />
      ) : subEvents.length === 0 ? (
        <EmptyState
          icon="📅"
          title="No sub-events scheduled yet"
          description="Add sessions, keynotes, or workshops to build the event agenda."
          action={
            canManage ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={openCreateModal}
              >
                Add First Sub-Event
              </button>
            ) : null
          }
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {subEvents.map((sub, idx) => {
            const hasConflict = Boolean(conflicts[sub._id]);
            const startTimeStr = sub.startTime
              ? new Date(sub.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : '';
            const endTimeStr = sub.endTime
              ? new Date(sub.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : '';

            return (
              <div
                key={sub._id}
                style={{
                  background: 'var(--color-surface, #ffffff)',
                  borderRadius: 'var(--radius-sm, 8px)',
                  border: `1px solid ${hasConflict ? '#f59e0b' : 'var(--color-border, #e2e8f0)'}`,
                  padding: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '1rem',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ flex: '1 1 300px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#2563eb' }}>
                      {startTimeStr} – {endTimeStr}
                    </span>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        textTransform: 'uppercase',
                        fontWeight: 700,
                        background: '#f1f5f9',
                        color: '#475569',
                        padding: '1px 6px',
                        borderRadius: '4px',
                      }}
                    >
                      {sub.type}
                    </span>
                    <StatusBadge status={sub.status} />
                    {hasConflict && (
                      <span
                        style={{
                          fontSize: '0.7rem',
                          background: '#fee2e2',
                          color: '#b91c1c',
                          padding: '2px 6px',
                          borderRadius: '4px',
                          fontWeight: 700,
                        }}
                      >
                        ⚠️ Conflict with: {conflicts[sub._id].join(', ')}
                      </span>
                    )}
                  </div>

                  <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', margin: '2px 0' }}>
                    {sub.title}
                  </h3>

                  <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    📍 {sub.venueName || (typeof sub.place === 'object' && sub.place?.name ? sub.place.name : 'Venue TBD')}
                    {sub.place && typeof sub.place === 'object' && (
                      <span style={{ marginLeft: '6px', fontSize: '0.72rem', background: '#e0f2fe', color: '#0369a1', padding: '1px 6px', borderRadius: '4px' }}>
                        POI: {sub.place.name}
                      </span>
                    )}
                    {sub.capacity && ` • Capacity: ${sub.capacity}`}
                  </div>
                </div>

                {canManage && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <button
                        type="button"
                        aria-label="Move Up"
                        disabled={idx === 0}
                        onClick={() => handleReorder(idx, -1)}
                        style={{
                          border: '1px solid #cbd5e1',
                          background: '#f8fafc',
                          borderRadius: '4px',
                          padding: '1px 6px',
                          fontSize: '0.7rem',
                          cursor: idx === 0 ? 'not-allowed' : 'pointer',
                        }}
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        aria-label="Move Down"
                        disabled={idx === subEvents.length - 1}
                        onClick={() => handleReorder(idx, 1)}
                        style={{
                          border: '1px solid #cbd5e1',
                          background: '#f8fafc',
                          borderRadius: '4px',
                          padding: '1px 6px',
                          fontSize: '0.7rem',
                          cursor: idx === subEvents.length - 1 ? 'not-allowed' : 'pointer',
                        }}
                      >
                        ▼
                      </button>
                    </div>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => openEditModal(sub)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => setDeleteId(sub._id)}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Sub-Event Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            background: 'rgba(15, 23, 42, 0.45)',
            backdropFilter: 'blur(3px)',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '12px',
              maxWidth: '550px',
              width: '100%',
              padding: '1.5rem',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 35px -5px rgba(15, 23, 42, 0.1)',
            }}
          >
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '1rem', color: '#0f172a' }}>
              {editingSubEvent ? 'Edit Sub-Event' : 'Add New Sub-Event'}
            </h3>

            <form onSubmit={handleSaveSubEvent}>
              <FormField
                label="Title"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                error={errors.title}
                placeholder="e.g. Keynote Address"
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <FormField
                  label="Type"
                  type="select"
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                >
                  <option value="session">Session</option>
                  <option value="workshop">Workshop</option>
                  <option value="competition">Competition</option>
                  <option value="talk">Talk</option>
                  <option value="break">Break</option>
                  <option value="ceremony">Ceremony</option>
                  <option value="other">Other</option>
                </FormField>

                <FormField
                  label="Status"
                  type="select"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  <option value="scheduled">Scheduled</option>
                  <option value="rescheduled">Rescheduled</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="completed">Completed</option>
                </FormField>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <FormField
                  label="Start Time"
                  type="datetime-local"
                  required
                  value={form.startTime}
                  onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                  error={errors.startTime}
                />

                <FormField
                  label="End Time"
                  type="datetime-local"
                  required
                  value={form.endTime}
                  onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                  error={errors.endTime}
                />
              </div>

              {places.length > 0 && (
                <FormField
                  label="Map Place (POI Link)"
                  type="select"
                  value={form.place || ''}
                  onChange={(e) => {
                    const selId = e.target.value;
                    const found = places.find((p) => p._id === selId);
                    setForm((prev) => ({
                      ...prev,
                      place: selId,
                      venueName: found ? found.name : prev.venueName,
                    }));
                  }}
                >
                  <option value="">-- No map place linked --</option>
                  {places.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name} {p.level !== undefined && p.level !== null ? `(L${p.level})` : ''} - {p.category}
                    </option>
                  ))}
                </FormField>
              )}

              <FormField
                label="Venue / Room Name"
                value={form.venueName}
                onChange={(e) => setForm({ ...form, venueName: e.target.value })}
                placeholder="e.g. Auditorium Hall B"
              />

              <FormField
                label="Description (Optional)"
                type="textarea"
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setIsModalOpen(false)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={submitting}
                >
                  {submitting ? 'Saving...' : 'Save Sub-Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteId)}
        title="Delete Sub-Event"
        message="Are you sure you want to delete this sub-event? This will update the pack version and notify connected attendees."
        confirmText="Delete Sub-Event"
        confirmVariant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />

      {/* Schedule-Change Announcement Broadcast Prompt */}
      <ConfirmDialog
        isOpen={showAnnouncementPrompt}
        title="Broadcast Schedule Change Announcement?"
        message={`You just marked "${lastAffectedSubEvent?.title}" as ${lastAffectedSubEvent?.status}. Would you like to automatically post a schedule-change announcement to alert attendees?`}
        confirmText="Broadcast Announcement"
        cancelText="No, Thanks"
        confirmVariant="primary"
        onConfirm={handleQuickAnnouncement}
        onCancel={() => setShowAnnouncementPrompt(false)}
      />
    </div>
  );
}
