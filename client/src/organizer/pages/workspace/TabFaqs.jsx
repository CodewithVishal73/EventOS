import { useState, useEffect } from 'react';
import api from '../../../lib/api';
import { useToast } from '../../../context/ToastContext';
import FormField from '../../components/FormField';
import EmptyState from '../../components/EmptyState';
import SkeletonLoader from '../../components/SkeletonLoader';
import ConfirmDialog from '../../components/ConfirmDialog';

export default function TabFaqs({ event, permissions = [], userRole = '', onRefreshEvent }) {
  const toast = useToast();
  const canManage = permissions.includes('content:manage') || userRole === 'admin';

  const [faqs, setFaqs] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modal / Form state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFaq, setEditingFaq] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  // Delete state
  const [deleteId, setDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    question: '',
    answer: '',
    category: 'General',
    order: 0,
    published: true,
  });

  const fetchFaqs = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/organizer/events/${event._id}/faqs`);
      if (res.data.success) {
        setFaqs(res.data.data);
      }
    } catch {
      toast.error('Failed to load FAQs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFaqs();
  }, [event._id]);

  const openCreateModal = () => {
    setEditingFaq(null);
    setForm({
      question: '',
      answer: '',
      category: 'General',
      order: faqs.length,
      published: true,
    });
    setErrors({});
    setIsModalOpen(true);
  };

  const openEditModal = (faq) => {
    setEditingFaq(faq);
    setForm({
      question: faq.question || '',
      answer: faq.answer || '',
      category: faq.category || 'General',
      order: faq.order ?? 0,
      published: Boolean(faq.published),
    });
    setErrors({});
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.question.trim()) {
      setErrors({ question: 'Question is required' });
      return;
    }
    if (!form.answer.trim()) {
      setErrors({ answer: 'Answer is required' });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        question: form.question.trim(),
        answer: form.answer.trim(),
        category: form.category.trim() || undefined,
        order: Number(form.order) || 0,
        published: form.published,
      };

      if (editingFaq) {
        await api.put(`/organizer/events/${event._id}/faqs/${editingFaq._id}`, payload);
        toast.success('FAQ updated');
      } else {
        await api.post(`/organizer/events/${event._id}/faqs`, payload);
        toast.success('FAQ added');
      }

      setIsModalOpen(false);
      fetchFaqs();
      onRefreshEvent();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save FAQ');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await api.delete(`/organizer/events/${event._id}/faqs/${deleteId}`);
      toast.success('FAQ deleted');
      setDeleteId(null);
      fetchFaqs();
      onRefreshEvent();
    } catch {
      toast.error('Failed to delete FAQ');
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
            Frequently Asked Questions (FAQs)
          </h2>
          <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
            Provide immediate answers so attendees don&apos;t have to ask volunteers.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={openCreateModal}
          >
            ➕ Add FAQ
          </button>
        )}
      </div>

      {loading ? (
        <SkeletonLoader count={3} type="row" />
      ) : faqs.length === 0 ? (
        <EmptyState
          icon="❓"
          title="No FAQs created yet"
          description="Help your attendees find fast answers about food, parking, rules, and timings."
          action={
            canManage ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={openCreateModal}
              >
                Add First FAQ
              </button>
            ) : null
          }
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {faqs.map((faq) => (
            <div
              key={faq._id}
              style={{
                background: 'var(--color-surface, #ffffff)',
                borderRadius: 'var(--radius-sm, 8px)',
                border: '1px solid var(--color-border, #e2e8f0)',
                padding: '1.25rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.35rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      background: '#f1f5f9',
                      color: '#475569',
                      padding: '2px 8px',
                      borderRadius: '4px',
                    }}
                  >
                    {faq.category || 'General'}
                  </span>
                  {!faq.published && (
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8' }}>
                      (Draft)
                    </span>
                  )}
                </div>

                {canManage && (
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => openEditModal(faq)}
                      style={{ fontSize: '0.75rem', padding: '2px 8px' }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => setDeleteId(faq._id)}
                      style={{ fontSize: '0.75rem', padding: '2px 8px' }}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>

              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.35rem' }}>
                Q: {faq.question}
              </h3>

              <p style={{ fontSize: '0.875rem', color: '#475569', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                {faq.answer}
              </p>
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
              maxWidth: '520px',
              width: '100%',
              padding: '1.5rem',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 35px -5px rgba(15, 23, 42, 0.1)',
            }}
          >
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '1rem', color: '#0f172a' }}>
              {editingFaq ? 'Edit FAQ' : 'Add FAQ'}
            </h3>

            <form onSubmit={handleSave}>
              <FormField
                label="Question"
                required
                value={form.question}
                onChange={(e) => setForm({ ...form, question: e.target.value })}
                error={errors.question}
                placeholder="e.g. Is food provided during the 24-hour hackathon?"
              />

              <FormField
                label="Category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="e.g. Food & Logistics, Rules, Parking"
              />

              <FormField
                label="Answer"
                type="textarea"
                required
                rows={4}
                value={form.answer}
                onChange={(e) => setForm({ ...form, answer: e.target.value })}
                error={errors.answer}
                placeholder="Detailed answer..."
              />

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '1.25rem' }}>
                <input
                  type="checkbox"
                  id="faq-published"
                  checked={form.published}
                  onChange={(e) => setForm({ ...form, published: e.target.checked })}
                />
                <label htmlFor="faq-published" style={{ fontSize: '0.85rem', cursor: 'pointer' }}>
                  Publish FAQ to attendees
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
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
                  {submitting ? 'Saving...' : 'Save FAQ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteId)}
        title="Delete FAQ"
        message="Are you sure you want to remove this FAQ entry?"
        confirmText="Delete FAQ"
        confirmVariant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}

