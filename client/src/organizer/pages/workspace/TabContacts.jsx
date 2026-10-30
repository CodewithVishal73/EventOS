import { useState, useEffect } from 'react';
import api from '../../../lib/api';
import { useToast } from '../../../context/ToastContext';
import FormField from '../../components/FormField';
import EmptyState from '../../components/EmptyState';
import SkeletonLoader from '../../components/SkeletonLoader';
import ConfirmDialog from '../../components/ConfirmDialog';

export default function TabContacts({ event, permissions = [], userRole = '', onRefreshEvent }) {
  const toast = useToast();
  const canManage = permissions.includes('content:manage') || userRole === 'admin';

  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modal / Form
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  // Delete
  const [deleteId, setDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    name: '',
    role: '',
    committee: '',
    phone: '',
    email: '',
    visibility: 'public',
  });

  const fetchContacts = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/organizer/events/${event._id}/contacts`);
      if (res.data.success) {
        setContacts(res.data.data);
      }
    } catch {
      toast.error('Failed to load contacts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchContacts();
  }, [event._id]);

  const openCreateModal = () => {
    setEditingContact(null);
    setForm({
      name: '',
      role: '',
      committee: '',
      phone: '',
      email: '',
      visibility: 'public',
    });
    setErrors({});
    setIsModalOpen(true);
  };

  const openEditModal = (c) => {
    setEditingContact(c);
    setForm({
      name: c.name || '',
      role: c.role || '',
      committee: c.committee || '',
      phone: c.phone || '',
      email: c.email || '',
      visibility: c.visibility || 'public',
    });
    setErrors({});
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setErrors({ name: 'Name is required' });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        role: form.role.trim() || undefined,
        committee: form.committee.trim() || undefined,
        phone: form.phone.trim() || undefined,
        email: form.email.trim() || undefined,
        visibility: form.visibility,
      };

      if (editingContact) {
        await api.put(`/organizer/events/${event._id}/contacts/${editingContact._id}`, payload);
        toast.success('Contact updated');
      } else {
        await api.post(`/organizer/events/${event._id}/contacts`, payload);
        toast.success('Contact added');
      }

      setIsModalOpen(false);
      fetchContacts();
      onRefreshEvent();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save contact');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await api.delete(`/organizer/events/${event._id}/contacts/${deleteId}`);
      toast.success('Contact removed');
      setDeleteId(null);
      fetchContacts();
      onRefreshEvent();
    } catch {
      toast.error('Failed to delete contact');
    } finally {
      setDeleting(false);
    }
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
            Committee & Emergency Contacts
          </h2>
          <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
            Maintain contact details for organizers, mentors, and medical desks.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={openCreateModal}
          >
            ➕ Add Contact
          </button>
        )}
      </div>

      {loading ? (
        <SkeletonLoader count={3} type="row" />
      ) : contacts.length === 0 ? (
        <EmptyState
          icon="📞"
          title="No contacts listed yet"
          description="Add key coordinators and helpdesk numbers for attendees."
          action={
            canManage ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={openCreateModal}
              >
                Add First Contact
              </button>
            ) : null
          }
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
          {contacts.map((c) => (
            <div
              key={c._id}
              style={{
                background: 'var(--color-surface, #ffffff)',
                borderRadius: 'var(--radius-sm, 8px)',
                border: '1px solid var(--color-border, #e2e8f0)',
                padding: '1.25rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      padding: '2px 8px',
                      borderRadius: '4px',
                      background: c.visibility === 'public' ? '#dcfce7' : '#fef3c7',
                      color: c.visibility === 'public' ? '#15803d' : '#b45309',
                    }}
                  >
                    {c.visibility === 'public' ? '🌐 Public Contact' : '🔒 Registered Only'}
                  </span>
                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    {c.committee || 'General'}
                  </span>
                </div>

                <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
                  {c.name}
                </h3>
                {c.role && (
                  <p style={{ fontSize: '0.85rem', color: '#4f46e5', fontWeight: 600, marginBottom: '0.5rem' }}>
                    {c.role}
                  </p>
                )}

                <div style={{ fontSize: '0.85rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  {c.phone && <div>📞 {c.phone}</div>}
                  {c.email && <div>✉️ {c.email}</div>}
                </div>
              </div>

              {canManage && (
                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '1rem', paddingTop: '0.5rem', borderTop: '1px solid #f1f5f9' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => openEditModal(c)}
                    style={{ fontSize: '0.75rem', padding: '2px 8px' }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => setDeleteId(c._id)}
                    style={{ fontSize: '0.75rem', padding: '2px 8px' }}
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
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
              maxWidth: '500px',
              width: '100%',
              padding: '1.5rem',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 35px -5px rgba(15, 23, 42, 0.1)',
            }}
          >
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '1rem', color: '#0f172a' }}>
              {editingContact ? 'Edit Contact' : 'Add Committee Contact'}
            </h3>

            <form onSubmit={handleSave}>
              <FormField
                label="Full Name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                error={errors.name}
                placeholder="e.g. Dr. Priya Sharma"
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <FormField
                  label="Role / Designation"
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                  placeholder="e.g. Faculty Coordinator"
                />

                <FormField
                  label="Committee"
                  value={form.committee}
                  onChange={(e) => setForm({ ...form, committee: e.target.value })}
                  placeholder="e.g. Tech Team, Logistics"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <FormField
                  label="Phone Number"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 98765 43210"
                />

                <FormField
                  label="Email Address"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="priya@college.edu"
                />
              </div>

              <FormField
                label="Visibility"
                type="select"
                value={form.visibility}
                onChange={(e) => setForm({ ...form, visibility: e.target.value })}
                hint="Registered-only contacts are hidden from casual visitors and public APIs"
              >
                <option value="public">🌐 Public (Visible to Everyone)</option>
                <option value="registered-only">🔒 Registered Only (Hidden from Unregistered Attendees)</option>
              </FormField>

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
                  {submitting ? 'Saving...' : 'Save Contact'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteId)}
        title="Delete Contact"
        message="Are you sure you want to remove this committee contact?"
        confirmText="Delete Contact"
        confirmVariant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}

