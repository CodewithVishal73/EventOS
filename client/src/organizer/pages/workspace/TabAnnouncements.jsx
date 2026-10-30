import { useState, useEffect } from 'react';
import api from '../../../lib/api';
import { useToast } from '../../../context/ToastContext';
import FormField from '../../components/FormField';
import EmptyState from '../../components/EmptyState';
import SkeletonLoader from '../../components/SkeletonLoader';
import ConfirmDialog from '../../components/ConfirmDialog';

export default function TabAnnouncements({ event, permissions = [], userRole = '', onRefreshEvent }) {
  const toast = useToast();
  const canManage = permissions.includes('content:manage') || userRole === 'admin';

  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modal / Form state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAnn, setEditingAnn] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  // Delete state
  const [deleteId, setDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    title: '',
    body: '',
    kind: 'info',
    pinned: false,
    published: true,
    expiresAt: '',
  });

  const fetchAnnouncements = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/organizer/events/${event._id}/announcements`);
      if (res.data.success) {
        setAnnouncements(res.data.data);
      }
    } catch {
      toast.error('Failed to load announcements');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnnouncements();
  }, [event._id]);

  const openCreateModal = () => {
    setEditingAnn(null);
    setForm({
      title: '',
      body: '',
      kind: 'info',
      pinned: false,
      published: true,
      expiresAt: '',
    });
    setErrors({});
    setIsModalOpen(true);
  };

  const openEditModal = (ann) => {
    setEditingAnn(ann);
    setForm({
      title: ann.title || '',
      body: ann.body || '',
      kind: ann.kind || 'info',
      pinned: Boolean(ann.pinned),
      published: Boolean(ann.published),
      expiresAt: ann.expiresAt ? new Date(ann.expiresAt).toISOString().slice(0, 16) : '',
    });
    setErrors({});
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setErrors({ title: 'Title is required' });
      return;
    }
    if (!form.body.trim()) {
      setErrors({ body: 'Message body is required' });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: form.title.trim(),
        body: form.body.trim(),
        kind: form.kind,
        pinned: form.pinned,
        published: form.published,
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
      };

      if (editingAnn) {
        await api.put(`/organizer/events/${event._id}/announcements/${editingAnn._id}`, payload);
        toast.success('Announcement updated');
      } else {
        await api.post(`/organizer/events/${event._id}/announcements`, payload);
        toast.success('Announcement broadcasted! 📢');
      }

      setIsModalOpen(false);
      fetchAnnouncements();
      onRefreshEvent();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save announcement');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await api.delete(`/organizer/events/${event._id}/announcements/${deleteId}`);
      toast.success('Announcement deleted');
      setDeleteId(null);
      fetchAnnouncements();
      onRefreshEvent();
    } catch {
      toast.error('Failed to delete announcement');
    } finally {
      setDeleting(false);
    }
  };

  const kindBadge = (kind) => {
    const map = {
      info: { label: 'ℹ️ Info', bg: '#eff6ff', color: '#1d4ed8' },
      'schedule-change': { label: '⏰ Schedule Change', bg: '#fef3c7', color: '#b45309' },
      'venue-change': { label: '📍 Venue Change', bg: '#fef3c7', color: '#b45309' },
      cancellation: { label: '🚫 Cancellation', bg: '#fee2e2', color: '#b91c1c' },
      urgent: { label: '🚨 Urgent Alert', bg: '#fee2e2', color: '#b91c1c' },
    };
    const s = map[kind] || map.info;
    return (
      <span
        style={{
          fontSize: '0.75rem',
          fontWeight: 700,
          background: s.bg,
          color: s.color,
          padding: '2px 8px',
          borderRadius: '4px',
        }}
      >
        {s.label}
      </span>
    );
  };

  return (
    <div>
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
            Live Announcements & Broadcasts
          </h2>
          <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
            Publish real-time alerts, room changes, emergency notices, and reminders.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={openCreateModal}
          >
            📢 Broadcast New Notice
          </button>
        )}
      </div>

      {loading ? (
        <SkeletonLoader count={3} type="row" />
      ) : announcements.length === 0 ? (
        <EmptyState
          icon="📢"
          title="No announcements broadcasted yet"
          description="Send critical updates or reminders to attendees in real time."
          action={
            canManage ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={openCreateModal}
              >
                Broadcast First Notice
              </button>
            ) : null
          }
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {announcements.map((ann) => (
            <div
              key={ann._id}
              style={{
                background: 'var(--color-surface, #ffffff)',
                borderRadius: 'var(--radius-sm, 8px)',
                border: '1px solid var(--color-border, #e2e8f0)',
                padding: '1.25rem',
                borderLeft: ann.kind === 'urgent' ? '4px solid #ef4444' : ann.kind === 'schedule-change' ? '4px solid #f59e0b' : '4px solid #2563eb',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {kindBadge(ann.kind)}
                  {ann.pinned && (
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#4338ca', background: '#e0e7ff', padding: '1px 6px', borderRadius: '4px' }}>
                      📌 Pinned
                    </span>
                  )}
                  {!ann.published && (
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', background: '#f1f5f9', padding: '1px 6px', borderRadius: '4px' }}>
                      Draft (Unpublished)
                    </span>
                  )}
                  <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                    {ann.createdAt ? new Date(ann.createdAt).toLocaleString() : ''}
                  </span>
                </div>

                {canManage && (
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => openEditModal(ann)}
                      style={{ fontSize: '0.75rem', padding: '2px 8px' }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => setDeleteId(ann._id)}
                      style={{ fontSize: '0.75rem', padding: '2px 8px' }}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>

              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.35rem' }}>
                {ann.title}
              </h3>

              <p style={{ fontSize: '0.875rem', color: '#334155', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                {ann.body}
              </p>

              {ann.expiresAt && (
                <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.5rem' }}>
                  ⏳ Expires: {new Date(ann.expiresAt).toLocaleString()}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Broadcast Modal */}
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
              maxWidth: '520px',
              width: '100%',
              padding: '1.5rem',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 35px -5px rgba(15, 23, 42, 0.1)',
            }}
          >
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '1rem', color: '#0f172a' }}>
              {editingAnn ? 'Edit Announcement' : 'Broadcast Live Announcement'}
            </h3>

            <form onSubmit={handleSave}>
              <FormField
                label="Headline / Title"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                error={errors.title}
                placeholder="e.g. Workshop Moved to Room 302"
              />

              <FormField
                label="Announcement Kind"
                type="select"
                value={form.kind}
                onChange={(e) => setForm({ ...form, kind: e.target.value })}
              >
                <option value="info">ℹ️ General Information</option>
                <option value="schedule-change">⏰ Schedule Change</option>
                <option value="venue-change">📍 Venue / Room Change</option>
                <option value="urgent">🚨 Urgent / Emergency Notice</option>
                <option value="cancellation">🚫 Session Cancellation</option>
              </FormField>

              <FormField
                label="Announcement Message"
                type="textarea"
                required
                rows={4}
                value={form.body}
                onChange={(e) => setForm({ ...form, body: e.target.value })}
                error={errors.body}
                placeholder="Details of the announcement..."
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                <FormField
                  label="Expires At (Optional)"
                  type="datetime-local"
                  value={form.expiresAt}
                  onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                  hint="Automatically hides after this time"
                />

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', justifyContent: 'center' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={form.pinned}
                      onChange={(e) => setForm({ ...form, pinned: e.target.checked })}
                    />
                    <span>📌 Pin to Top</span>
                  </label>

                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={form.published}
                      onChange={(e) => setForm({ ...form, published: e.target.checked })}
                    />
                    <span>Publish Immediately</span>
                  </label>
                </div>
              </div>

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
                  {submitting ? 'Broadcasting...' : 'Broadcast Notice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteId)}
        title="Delete Announcement"
        message="Are you sure you want to remove this announcement?"
        confirmText="Delete Notice"
        confirmVariant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}

