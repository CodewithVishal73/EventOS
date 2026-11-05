import { useState, useEffect, useRef } from 'react';
import api from '../../../lib/api';
import { useToast } from '../../../context/ToastContext';
import FormField from '../../components/FormField';
import EmptyState from '../../components/EmptyState';
import SkeletonLoader from '../../components/SkeletonLoader';
import ConfirmDialog from '../../components/ConfirmDialog';

export default function TabDocuments({ event, permissions = [], userRole = '', onRefreshEvent }) {
  const toast = useToast();
  const fileInputRef = useRef(null);
  const canManage = permissions.includes('content:manage') || userRole === 'admin';

  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  // Upload state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [form, setForm] = useState({
    title: '',
    kind: 'rulebook',
    visibility: 'public',
  });

  // Delete state
  const [deleteId, setDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);

  const fetchDocuments = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await api.get(`/organizer/events/${event._id}/documents`);
      if (res.data.success) {
        setDocuments(res.data.data);
      }
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, [event._id]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        toast.error('File size exceeds the 10 MB limit');
        e.target.value = '';
        return;
      }
      setSelectedFile(file);
      if (!form.title) {
        // Auto-fill title from filename
        setForm((prev) => ({
          ...prev,
          title: file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '),
        }));
      }
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      toast.error('Please select a file to upload');
      return;
    }
    if (!form.title.trim()) {
      toast.error('Document title is required');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('title', form.title.trim());
      formData.append('kind', form.kind);
      formData.append('visibility', form.visibility);

      const res = await api.post(`/organizer/events/${event._id}/documents`, formData);

      if (res.data.success) {
        toast.success('Document uploaded successfully!');
        setIsUploadOpen(false);
        setSelectedFile(null);
        setForm({ title: '', kind: 'rulebook', visibility: 'public' });
        fetchDocuments();
        onRefreshEvent?.();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload document');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (doc) => {
    setDownloadingId(doc._id);
    try {
      const res = await api.get(`/events/${event._id}/documents/${doc._id}/download`, {
        responseType: 'blob',
      });
      const blob = new Blob([res.data], { type: doc.mimeType || 'application/octet-stream' });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.setAttribute('download', doc.fileName || `${doc.title}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
      toast.success('Document downloaded');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to download document');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await api.delete(`/organizer/events/${event._id}/documents/${deleteId}`);
      toast.success('Document deleted');
      setDeleteId(null);
      fetchDocuments();
      onRefreshEvent?.();
    } catch {
      toast.error('Failed to delete document');
    } finally {
      setDeleting(false);
    }
  };

  const formatFileSize = (bytes) => {
    if (!bytes) return '0 KB';
    const kb = bytes / 1024;
    if (kb < 1024) return `${Math.round(kb)} KB`;
    return `${(kb / 1024).toFixed(1)} MB`;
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
            Event Documents & Rulebooks
          </h2>
          <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
            Attach brochures, rulebooks, problem statements, and campus permission letters.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setIsUploadOpen(true)}
          >
            📁 Upload Document
          </button>
        )}
      </div>

      {loading ? (
        <SkeletonLoader count={3} type="row" />
      ) : loadError ? (
        <div style={{ textAlign: 'center', padding: '2rem', background: '#fef2f2', borderRadius: '8px', border: '1px solid #fecaca' }}>
          <p style={{ color: '#b91c1c', marginBottom: '0.75rem', fontWeight: 600 }}>Unable to load documents for this event.</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={fetchDocuments}>
            ↻ Retry
          </button>
        </div>
      ) : documents.length === 0 ? (
        <EmptyState
          icon="📁"
          title="No documents uploaded yet"
          description="Upload PDF rulebooks or brochures for attendees to download."
          action={
            canManage ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setIsUploadOpen(true)}
              >
                Upload First Document
              </button>
            ) : null
          }
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {documents.map((doc) => (
            <div
              key={doc._id}
              style={{
                background: 'var(--color-surface, #ffffff)',
                borderRadius: 'var(--radius-sm, 8px)',
                border: '1px solid var(--color-border, #e2e8f0)',
                padding: '1rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '1rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <span style={{ fontSize: '1.75rem', lineHeight: 1 }}>📄</span>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
                    <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                      {doc.title}
                    </h3>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 600,
                        padding: '1px 6px',
                        borderRadius: '4px',
                        background: doc.visibility === 'public' ? '#dcfce7' : '#fef3c7',
                        color: doc.visibility === 'public' ? '#15803d' : '#b45309',
                      }}
                    >
                      {doc.visibility === 'public' ? 'Public' : 'Registered Only'}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    {doc.fileName} • {formatFileSize(doc.size)} • {doc.kind}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => handleDownload(doc)}
                  disabled={downloadingId === doc._id}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                >
                  {downloadingId === doc._id ? '⏳ Downloading...' : '⬇️ Download'}
                </button>

                {canManage && (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => setDeleteId(doc._id)}
                    style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upload Modal */}
      {isUploadOpen && (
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
              Upload Event Document
            </h3>

            <form onSubmit={handleUpload}>
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: '#0f172a', marginBottom: '0.375rem' }}>
                  Select File (PDF, PNG, JPG, WEBP, TXT — Max 10MB) <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                  onChange={handleFileChange}
                  style={{ width: '100%', fontSize: '0.85rem' }}
                />
              </div>

              <FormField
                label="Document Title"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Official Hackathon Problem Statements"
              />

              <FormField
                label="Document Kind"
                type="select"
                value={form.kind}
                onChange={(e) => setForm({ ...form, kind: e.target.value })}
              >
                <option value="rulebook">📜 Rulebook / Guidelines</option>
                <option value="brochure">📄 Event Brochure</option>
                <option value="map">🗺️ Floor / Venue Map</option>
                <option value="permission">📑 Permission / Approval Letter</option>
                <option value="other">📁 Other Document</option>
              </FormField>

              <FormField
                label="Visibility"
                type="select"
                value={form.visibility}
                onChange={(e) => setForm({ ...form, visibility: e.target.value })}
                hint="Registered-only documents can only be downloaded by registered attendees"
              >
                <option value="public">🌐 Public (All Attendees)</option>
                <option value="registered-only">🔒 Registered Only (Confirmed Registrations)</option>
              </FormField>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setIsUploadOpen(false)}
                  disabled={uploading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={uploading || !selectedFile}
                >
                  {uploading ? 'Uploading...' : 'Upload Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteId)}
        title="Delete Document"
        message="Are you sure you want to remove this document? The file will be unlinked from disk."
        confirmText="Delete File"
        confirmVariant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}

