import { useState, useEffect } from 'react';
import api from '../../lib/api';
import { useToast } from '../../context/ToastContext';

export default function AdminCollegesPage() {
  const toast = useToast();
  const [colleges, setColleges] = useState([]);
  const [invites, setInvites] = useState([]);
  const [organizers, setOrganizers] = useState([]);
  const [loading, setLoading] = useState(true);

  // New college form
  const [collegeForm, setCollegeForm] = useState({
    name: '',
    slug: '',
    emailDomains: '',
    allowSubdomains: false,
  });
  const [creatingCollege, setCreatingCollege] = useState(false);

  // Invite organizer form
  const [inviteForm, setInviteForm] = useState({
    email: '',
    college: '',
    eventRole: 'editor',
  });
  const [sendingInvite, setSendingInvite] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [colRes, invRes, orgRes] = await Promise.all([
        api.get('/admin/colleges'),
        api.get('/admin/organizer-invites'),
        api.get('/admin/organizers'),
      ]);
      if (colRes.data.success) {
        setColleges(colRes.data.colleges);
        if (colRes.data.colleges.length > 0 && !inviteForm.college) {
          setInviteForm((prev) => ({ ...prev, college: colRes.data.colleges[0]._id }));
        }
      }
      if (invRes.data.success) {
        setInvites(invRes.data.invites);
      }
      if (orgRes.data.success) {
        setOrganizers(orgRes.data.organizers);
      }
    } catch {
      toast.error('Failed to load admin data');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateOrganizerStatus = async (id, status) => {
    try {
      const res = await api.patch(`/admin/organizers/${id}/status`, { status });
      if (res.data.success) {
        toast.success(`Organizer ${status === 'approved' ? 'Approved' : 'Rejected'}!`);
        loadData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update organizer status');
    }
  };

  const handleCreateCollege = async (e) => {
    e.preventDefault();
    if (!collegeForm.name || !collegeForm.slug || !collegeForm.emailDomains) {
      toast.warning('Please fill in all college fields');
      return;
    }

    setCreatingCollege(true);
    try {
      const domains = collegeForm.emailDomains
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean);

      const res = await api.post('/admin/colleges', {
        name: collegeForm.name,
        slug: collegeForm.slug.trim().toLowerCase(),
        emailDomains: domains,
        allowSubdomains: collegeForm.allowSubdomains,
      });

      if (res.data.success) {
        toast.success('College Created!', `${res.data.college.name} is now active.`);
        setColleges((prev) => [res.data.college, ...prev]);
        setCollegeForm({ name: '', slug: '', emailDomains: '', allowSubdomains: false });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create college');
    } finally {
      setCreatingCollege(false);
    }
  };

  const handleSendInvite = async (e) => {
    e.preventDefault();
    if (!inviteForm.email || !inviteForm.college) {
      toast.warning('Email and college are required');
      return;
    }

    setSendingInvite(true);
    try {
      const res = await api.post('/admin/organizer-invites', {
        email: inviteForm.email.trim().toLowerCase(),
        college: inviteForm.college,
        eventRole: inviteForm.eventRole,
      });

      if (res.data.success) {
        toast.success('Invite Sent!', `Organizer invitation dispatched to ${inviteForm.email}`);
        setInviteForm((prev) => ({ ...prev, email: '' }));
        if (res.data.invite) {
          setInvites((prev) => [res.data.invite, ...prev]);
        } else {
          loadData();
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send invite');
    } finally {
      setSendingInvite(false);
    }
  };

  return (
    <div className="container" style={{ maxWidth: 1100, padding: '2rem 1rem 5rem' }}>
      <div style={{ marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800, margin: '0 0 0.5rem' }}>
          🏛️ Colleges & Organizer Administration
        </h1>
        <p style={{ color: 'var(--color-text-secondary)', margin: 0, fontSize: '0.95rem' }}>
          Manage institutional domains for automatic attendee affiliation and issue staff invitations.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem', marginBottom: '2.5rem' }}>
        {/* Add College Card */}
        <div className="card" style={{ padding: '1.5rem' }}>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 700, margin: '0 0 1rem' }}>Add New College</h2>
          <form onSubmit={handleCreateCollege}>
            <div className="form-group">
              <label className="form-label">College Name</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g. Apex Institute of Technology"
                value={collegeForm.name}
                onChange={(e) => setCollegeForm({ ...collegeForm, name: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Unique Slug</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g. apex-tech"
                value={collegeForm.slug}
                onChange={(e) => setCollegeForm({ ...collegeForm, slug: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Official Email Domains (comma separated)</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g. a.edu.example, apex.edu"
                value={collegeForm.emailDomains}
                onChange={(e) => setCollegeForm({ ...collegeForm, emailDomains: e.target.value })}
                required
              />
              <small style={{ color: '#64748b', fontSize: '0.75rem', display: 'block', marginTop: '4px' }}>
                Each domain must be globally unique to one college.
              </small>
            </div>

            <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                id="allow-sub"
                type="checkbox"
                checked={collegeForm.allowSubdomains}
                onChange={(e) => setCollegeForm({ ...collegeForm, allowSubdomains: e.target.checked })}
              />
              <label htmlFor="allow-sub" style={{ fontSize: '0.85rem', cursor: 'pointer', margin: 0 }}>
                Allow departmental subdomains (e.g. <code>*.a.edu.example</code>)
              </label>
            </div>

            <button type="submit" className="btn btn-primary btn-full" disabled={creatingCollege}>
              {creatingCollege ? 'Adding...' : 'Register College'}
            </button>
          </form>
        </div>

        {/* Invite Organizer Card */}
        <div className="card" style={{ padding: '1.5rem' }}>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 700, margin: '0 0 1rem' }}>Invite Organizer</h2>
          <form onSubmit={handleSendInvite}>
            <div className="form-group">
              <label className="form-label">Candidate Email</label>
              <input
                type="email"
                className="form-control"
                placeholder="candidate@college.edu"
                value={inviteForm.email}
                onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Institutional Affiliation</label>
              <select
                className="form-control"
                value={inviteForm.college}
                onChange={(e) => setInviteForm({ ...inviteForm, college: e.target.value })}
                required
              >
                {colleges.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.emailDomains.join(', ')})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Default Staff Role</label>
              <select
                className="form-control"
                value={inviteForm.eventRole}
                onChange={(e) => setInviteForm({ ...inviteForm, eventRole: e.target.value })}
              >
                <option value="owner">Owner (Full Operations Access)</option>
                <option value="editor">Editor (Events, Schedule & Content)</option>
                <option value="ops">Ops (Incidents, Zones & Gate Scanner)</option>
                <option value="viewer">Viewer (Read-only)</option>
              </select>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-full"
              style={{ background: '#4f46e5' }}
              disabled={sendingInvite || colleges.length === 0}
            >
              {sendingInvite ? 'Sending...' : 'Dispatch Organizer Invitation'}
            </button>
          </form>
        </div>
      </div>

      {/* Colleges List */}
      <div className="card" style={{ padding: '1.5rem', marginBottom: '2rem' }}>
        <h2 style={{ fontSize: '1.2rem', fontWeight: 700, margin: '0 0 1rem' }}>
          Active Colleges ({colleges.length})
        </h2>
        {colleges.length === 0 ? (
          <p style={{ color: 'var(--color-text-secondary)', margin: 0 }}>No colleges registered yet.</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
            {colleges.map((col) => (
              <div
                key={col._id}
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  padding: '1rem',
                  background: 'var(--color-surface, #fff)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <h3 style={{ margin: '0 0 0.25rem', fontSize: '1.05rem', fontWeight: 700 }}>{col.name}</h3>
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      padding: '2px 8px',
                      borderRadius: '12px',
                      background: col.status === 'active' ? '#ecfdf5' : '#fef2f2',
                      color: col.status === 'active' ? '#059669' : '#dc2626',
                    }}
                  >
                    {col.status}
                  </span>
                </div>
                <div style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: '0.5rem' }}>Slug: {col.slug}</div>
                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                  {col.emailDomains.map((d) => (
                    <span
                      key={d}
                      style={{
                        fontSize: '0.75rem',
                        background: '#eff6ff',
                        color: '#1d4ed8',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        fontFamily: 'monospace',
                      }}
                    >
                      @{d}
                    </span>
                  ))}
                  {col.allowSubdomains && (
                    <span style={{ fontSize: '0.7rem', color: '#059669', alignSelf: 'center' }}>
                      (subdomains enabled)
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Organizers Review & Approval Queue */}
      <div className="card" style={{ padding: '1.5rem', marginBottom: '2.5rem' }}>
        <h2 style={{ fontSize: '1.2rem', fontWeight: 700, margin: '0 0 1rem' }}>
          Registered Organizers & Approval Queue ({organizers.length})
        </h2>
        {organizers.length === 0 ? (
          <p style={{ color: 'var(--color-text-secondary)', margin: 0 }}>No organizers registered yet.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                  <th style={{ padding: '8px' }}>Organizer Name</th>
                  <th style={{ padding: '8px' }}>Email</th>
                  <th style={{ padding: '8px' }}>Affiliation</th>
                  <th style={{ padding: '8px' }}>Status</th>
                  <th style={{ padding: '8px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {organizers.map((org) => (
                  <tr key={org._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px 8px', fontWeight: 600 }}>{org.name}</td>
                    <td style={{ padding: '10px 8px' }}>{org.email}</td>
                    <td style={{ padding: '10px 8px' }}>
                      {org.college ? (
                        <span>🏛️ {org.college.name}</span>
                      ) : (
                        <span style={{ color: '#64748b' }}>🌐 Independent</span>
                      )}
                    </td>
                    <td style={{ padding: '10px 8px' }}>
                      {org.organizerStatus === 'approved' ? (
                        <span style={{ color: '#059669', fontWeight: 600 }}>✅ Approved</span>
                      ) : org.organizerStatus === 'pending' ? (
                        <span style={{ color: '#d97706', fontWeight: 600 }}>⏳ Pending Review</span>
                      ) : org.organizerStatus === 'rejected' ? (
                        <span style={{ color: '#dc2626', fontWeight: 600 }}>❌ Rejected</span>
                      ) : (
                        <span style={{ color: '#64748b' }}>None</span>
                      )}
                    </td>
                    <td style={{ padding: '10px 8px' }}>
                      {org.organizerStatus === 'pending' ? (
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ background: '#059669', borderColor: '#059669', padding: '2px 8px', fontSize: '0.75rem' }}
                            onClick={() => handleUpdateOrganizerStatus(org._id, 'approved')}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '2px 8px', fontSize: '0.75rem', color: '#dc2626' }}
                            onClick={() => handleUpdateOrganizerStatus(org._id, 'rejected')}
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>Active</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Organizer Invites List */}
      <div className="card" style={{ padding: '1.5rem' }}>
        <h2 style={{ fontSize: '1.2rem', fontWeight: 700, margin: '0 0 1rem' }}>
          Organizer Invitations ({invites.length})
        </h2>
        {invites.length === 0 ? (
          <p style={{ color: 'var(--color-text-secondary)', margin: 0 }}>No invites dispatched yet.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                  <th style={{ padding: '8px' }}>Candidate Email</th>
                  <th style={{ padding: '8px' }}>College</th>
                  <th style={{ padding: '8px' }}>Role</th>
                  <th style={{ padding: '8px' }}>Status</th>
                  <th style={{ padding: '8px' }}>Expires</th>
                </tr>
              </thead>
              <tbody>
                {invites.map((inv) => (
                  <tr key={inv._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px 8px', fontWeight: 600 }}>{inv.email}</td>
                    <td style={{ padding: '10px 8px' }}>{inv.college?.name || '—'}</td>
                    <td style={{ padding: '10px 8px', textTransform: 'capitalize' }}>{inv.eventRole}</td>
                    <td style={{ padding: '10px 8px' }}>
                      {inv.usedAt ? (
                        <span style={{ color: '#059669', fontWeight: 600 }}>✅ Accepted</span>
                      ) : new Date(inv.expiresAt) < new Date() ? (
                        <span style={{ color: '#dc2626' }}>❌ Expired</span>
                      ) : (
                        <span style={{ color: '#f59e0b', fontWeight: 600 }}>⏳ Pending</span>
                      )}
                    </td>
                    <td style={{ padding: '10px 8px', color: '#64748b' }}>
                      {new Date(inv.expiresAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

