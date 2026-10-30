import { useState, useEffect } from 'react';
import api from '../../../lib/api';
import { useToast } from '../../../context/ToastContext';
import FormField from '../../components/FormField';
import EmptyState from '../../components/EmptyState';
import SkeletonLoader from '../../components/SkeletonLoader';
import ConfirmDialog from '../../components/ConfirmDialog';
import StatusBadge from '../../components/StatusBadge';

export default function TabStaff({ event, permissions = [], userRole = '', onRefreshEvent }) {
  const toast = useToast();
  const canManage = permissions.includes('staff:manage') || userRole === 'admin';

  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);

  // Add staff modal
  const [isAddStaffOpen, setIsAddStaffOpen] = useState(false);
  const [submittingStaff, setSubmittingStaff] = useState(false);
  const [staffForm, setStaffForm] = useState({
    email: '',
    role: 'editor',
  });

  // Invite organizer modal
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [submittingInvite, setSubmittingInvite] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    email: '',
    eventRole: 'editor',
  });

  // Delete staff confirm
  const [deleteId, setDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchStaff = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/organizer/events/${event._id}/staff`);
      if (res.data.success) {
        setStaffList(res.data.data);
      }
    } catch {
      toast.error('Failed to load event staff roster');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStaff();
  }, [event._id]);

  const handleAddStaff = async (e) => {
    e.preventDefault();
    if (!staffForm.email.trim()) {
      toast.error('User email is required');
      return;
    }

    setSubmittingStaff(true);
    try {
      const res = await api.post(`/organizer/events/${event._id}/staff`, {
        email: staffForm.email.trim().toLowerCase(),
        role: staffForm.role,
      });

      if (res.data.success) {
        toast.success('Staff member assigned to event');
        setIsAddStaffOpen(false);
        setStaffForm({ email: '', role: 'editor' });
        fetchStaff();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add staff member');
    } finally {
      setSubmittingStaff(false);
    }
  };

  const handleSendInvite = async (e) => {
    e.preventDefault();
    if (!inviteForm.email.trim()) {
      toast.error('Invitee email is required');
      return;
    }

    setSubmittingInvite(true);
    try {
      const res = await api.post(`/organizer/events/${event._id}/invites`, {
        email: inviteForm.email.trim().toLowerCase(),
        eventRole: inviteForm.eventRole,
      });

      if (res.data.success) {
        toast.success('Organizer invite generated and logged!');
        setIsInviteOpen(false);
        setInviteForm({ email: '', eventRole: 'editor' });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send invite');
    } finally {
      setSubmittingInvite(false);
    }
  };

  const handleRemoveStaff = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await api.delete(`/organizer/events/${event._id}/staff/${deleteId}`);
      toast.success('Staff assignment removed');
      setDeleteId(null);
      fetchStaff();
    } catch {
      toast.error('Failed to remove staff assignment');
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
            Event Staff & Permissions
          </h2>
          <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
            Assign co-organizers, editors, ops teams, and volunteers to this event.
          </p>
        </div>

        {canManage && (
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setIsInviteOpen(true)}
            >
              ✉️ Invite New Organizer
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setIsAddStaffOpen(true)}
            >
              ➕ Assign Staff Member
            </button>
          </div>
        )}
      </div>

      {!canManage && (
        <div
          style={{
            padding: '0.75rem 1rem',
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            color: '#64748b',
            fontSize: '0.85rem',
            marginBottom: '1.25rem',
          }}
        >
          🔒 Staff management is restricted to event owners and administrators.
        </div>
      )}

      {loading ? (
        <SkeletonLoader count={3} type="row" />
      ) : staffList.length === 0 ? (
        <EmptyState
          icon="🛡️"
          title="No staff members assigned"
          description="Assign team members with specific roles (editor, ops, volunteer, viewer)."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {staffList.map((item) => {
            const member = item.user || {};
            const isOwner = item.role === 'owner';

            return (
              <div
                key={item._id}
                style={{
                  background: 'var(--color-surface, #ffffff)',
                  borderRadius: 'var(--radius-sm, 8px)',
                  border: '1px solid var(--color-border, #e2e8f0)',
                  padding: '1rem 1.25rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '1rem',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                      {member.name || 'Unnamed User'}
                    </h3>
                    <StatusBadge status={item.role} />
                  </div>
                  <div style={{ fontSize: '0.85rem', color: '#64748b' }}>
                    {member.email}
                  </div>
                </div>

                {canManage && !isOwner && (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => setDeleteId(item._id)}
                    style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                  >
                    Remove
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add Staff Modal */}
      {isAddStaffOpen && (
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
              maxWidth: '480px',
              width: '100%',
              padding: '1.5rem',
              boxShadow: '0 20px 35px -5px rgba(15, 23, 42, 0.1)',
            }}
          >
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '1rem', color: '#0f172a' }}>
              Assign Existing User to Event Staff
            </h3>

            <form onSubmit={handleAddStaff}>
              <FormField
                label="User Email Address"
                required
                type="email"
                value={staffForm.email}
                onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                placeholder="user@college.edu"
                hint="User must have an existing verified account"
              />

              <FormField
                label="Role for this Event"
                type="select"
                value={staffForm.role}
                onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}
              >
                <option value="editor">Editor (Full edit & schedule/content controls)</option>
                <option value="ops">Ops (Incident response, check-in scanning, zones)</option>
                <option value="volunteer">Volunteer (Assigned tasks & check-in scanning)</option>
                <option value="viewer">Viewer (Read-only analytics and audit log)</option>
              </FormField>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setIsAddStaffOpen(false)}
                  disabled={submittingStaff}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={submittingStaff}
                >
                  {submittingStaff ? 'Assigning...' : 'Assign Role'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invite Organizer Modal */}
      {isInviteOpen && (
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
              maxWidth: '480px',
              width: '100%',
              padding: '1.5rem',
              boxShadow: '0 20px 35px -5px rgba(15, 23, 42, 0.1)',
            }}
          >
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '1rem', color: '#0f172a' }}>
              Invite New Organizer
            </h3>

            <form onSubmit={handleSendInvite}>
              <FormField
                label="Invitee Email Address"
                required
                type="email"
                value={inviteForm.email}
                onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                placeholder="colleague@college.edu"
                hint="An invitation link will be generated for them to join as an organizer"
              />

              <FormField
                label="Initial Event Role"
                type="select"
                value={inviteForm.eventRole}
                onChange={(e) => setInviteForm({ ...inviteForm, eventRole: e.target.value })}
              >
                <option value="editor">Editor</option>
                <option value="ops">Ops</option>
                <option value="viewer">Viewer</option>
              </FormField>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setIsInviteOpen(false)}
                  disabled={submittingInvite}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={submittingInvite}
                >
                  {submittingInvite ? 'Generating...' : 'Send Invite'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteId)}
        title="Remove Staff Member"
        message="Are you sure you want to revoke this staff member's permissions on this event?"
        confirmText="Remove Member"
        confirmVariant="danger"
        loading={deleting}
        onConfirm={handleRemoveStaff}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}

