import { useState, useEffect } from 'react';
import { Building2, UserPlus, Mail, Shield, Check, X, Users, Globe, ExternalLink } from 'lucide-react';
import api from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import Button from '../../ui/Button';
import Pill from '../../ui/Pill';
import Skeleton from '../../ui/Skeleton';
import EmptyState from '../../ui/EmptyState';
import Footer from '../../ui/Footer';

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
      if (colRes.data?.success) {
        setColleges(colRes.data.colleges || []);
        if (colRes.data.colleges?.length > 0 && !inviteForm.college) {
          setInviteForm((prev) => ({ ...prev, college: colRes.data.colleges[0]._id }));
        }
      }
      if (invRes.data?.success) {
        setInvites(invRes.data.invites || []);
      }
      if (orgRes.data?.success) {
        setOrganizers(orgRes.data.organizers || []);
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
      if (res.data?.success) {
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

      if (res.data?.success) {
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

      if (res.data?.success) {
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

  if (loading) {
    return (
      <div style={{ maxWidth: '1100px', margin: '0 auto', padding: 'var(--space-6) var(--space-4)' }}>
        <Skeleton height="36px" width="340px" style={{ marginBottom: '16px' }} />
        <Skeleton height="160px" style={{ marginBottom: '24px' }} />
        <Skeleton height="240px" />
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 'var(--container-app, 1320px)', margin: '0 auto', padding: '40px var(--space-lg, 24px) 80px', boxSizing: 'border-box' }}>
      <header style={{ marginBottom: '32px' }}>
        <h1 style={{ fontSize: '34px', fontWeight: 700, margin: '0 0 8px', color: 'var(--color-ink, #0D0D0D)', letterSpacing: '-0.02em' }}>
          Institutions and staff
        </h1>
        <p style={{ color: 'var(--color-muted, #525252)', margin: 0, fontSize: '15px', maxWidth: '68ch' }}>
          Manage institutional domains for automatic affiliation and issue staff invitations.
        </p>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 'var(--space-6)', marginBottom: 'var(--space-8)' }}>
        {/* Register Institution Well */}
        <section
          className="well"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
            <Building2 size={18} style={{ color: 'var(--color-accent)' }} />
            <h2 style={{ fontSize: '18px', fontWeight: 700, margin: 0, color: 'var(--color-ink)' }}>Register institution</h2>
          </div>
          <form onSubmit={handleCreateCollege} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-ink)', marginBottom: '4px' }}>
                Institution name
              </label>
              <input
                type="text"
                className="ctl"
                placeholder="e.g. Apex Institute of Technology"
                value={collegeForm.name}
                onChange={(e) => setCollegeForm({ ...collegeForm, name: e.target.value })}
                required
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-ink)', marginBottom: '4px' }}>
                Slug
              </label>
              <input
                type="text"
                className="ctl"
                placeholder="e.g. apex-tech"
                value={collegeForm.slug}
                onChange={(e) => setCollegeForm({ ...collegeForm, slug: e.target.value })}
                required
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-ink)', marginBottom: '4px' }}>
                Official email domains (comma separated)
              </label>
              <input
                type="text"
                className="ctl"
                placeholder="e.g. a.edu.example, apex.edu"
                value={collegeForm.emailDomains}
                onChange={(e) => setCollegeForm({ ...collegeForm, emailDomains: e.target.value })}
                required
              />
              <span style={{ color: 'var(--color-muted)', fontSize: '13px', display: 'block', marginTop: '4px' }}>
                Each domain must be globally unique to one institution.
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                id="allow-sub"
                type="checkbox"
                checked={collegeForm.allowSubdomains}
                onChange={(e) => setCollegeForm({ ...collegeForm, allowSubdomains: e.target.checked })}
              />
              <label htmlFor="allow-sub" style={{ fontSize: '13px', cursor: 'pointer', margin: 0, color: 'var(--color-ink-2)' }}>
                Allow departmental subdomains (e.g. <code style={{ fontFamily: 'var(--font-mono)' }}>*.a.edu.example</code>)
              </label>
            </div>

            <Button type="submit" variant="primary" size="md" disabled={creatingCollege} style={{ width: '100%', marginTop: '8px' }}>
              {creatingCollege ? 'Adding...' : 'Register institution'}
            </Button>
          </form>
        </section>

        {/* Invite Organizer Well */}
        <section
          className="well"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
            <UserPlus size={18} style={{ color: 'var(--color-accent)' }} />
            <h2 style={{ fontSize: '18px', fontWeight: 700, margin: 0, color: 'var(--color-ink)' }}>Invite organizer</h2>
          </div>
          <form onSubmit={handleSendInvite} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-ink)', marginBottom: '4px' }}>
                Candidate email
              </label>
              <input
                type="email"
                className="ctl"
                placeholder="candidate@college.edu"
                value={inviteForm.email}
                onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                required
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-ink)', marginBottom: '4px' }}>
                Institutional affiliation
              </label>
              <select
                className="ctl"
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

            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-ink)', marginBottom: '4px' }}>
                Default staff role
              </label>
              <select
                className="ctl"
                value={inviteForm.eventRole}
                onChange={(e) => setInviteForm({ ...inviteForm, eventRole: e.target.value })}
              >
                <option value="owner">Owner (Full operations access)</option>
                <option value="editor">Editor (Events, schedule & content)</option>
                <option value="ops">Ops (Incidents, zones & gate scanner)</option>
                <option value="viewer">Viewer (Read-only)</option>
              </select>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={sendingInvite || colleges.length === 0}
              style={{ width: '100%', marginTop: '8px' }}
            >
              {sendingInvite ? 'Sending...' : 'Dispatch organizer invitation'}
            </Button>
          </form>
        </section>
      </div>

      {/* Colleges List */}
      <section
        style={{
          marginBottom: '40px',
        }}
      >
        <h2 style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 16px', color: 'var(--color-ink)' }}>
          Active institutions ({colleges.length})
        </h2>
        {colleges.length === 0 ? (
          <p style={{ color: 'var(--color-muted)', margin: 0, fontSize: '14px' }}>No institutions registered yet.</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
            {colleges.map((col) => (
              <div
                key={col._id}
                style={{
                  border: '1px solid var(--color-rule)',
                  borderRadius: '12px',
                  padding: '16px',
                  background: 'var(--color-paper-2)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px' }}>
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--color-ink)' }}>{col.name}</h3>
                  <Pill variant={col.status === 'active' ? 'in' : 'danger'}>
                    {col.status}
                  </Pill>
                </div>
                <div style={{ fontSize: '13px', color: 'var(--color-muted)', marginBottom: '8px', fontFamily: 'var(--font-mono)' }}>
                  slug: {col.slug}
                </div>
                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                  {col.emailDomains.map((d) => (
                    <span
                      key={d}
                      style={{
                        fontSize: '12px',
                        background: 'var(--color-paper)',
                        color: 'var(--color-ink)',
                        border: '1px solid var(--color-rule)',
                        padding: '2px 6px',
                        borderRadius: '4px',
                        fontFamily: 'var(--font-mono)',
                      }}
                    >
                      @{d}
                    </span>
                  ))}
                  {col.allowSubdomains && (
                    <span style={{ fontSize: '12px', color: 'var(--color-accent)', alignSelf: 'center' }}>
                      (subdomains enabled)
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Organizers Review & Approval Queue */}
      <section
        style={{
          marginBottom: '40px',
        }}
      >
        <h2 style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 16px', color: 'var(--color-ink)' }}>
          Registered organizers and approval queue ({organizers.length})
        </h2>
        {organizers.length === 0 ? (
          <p style={{ color: 'var(--color-muted)', margin: 0, fontSize: '14px' }}>No organizers registered yet.</p>
        ) : (
          <div style={{ overflowX: 'auto', borderTop: '1px solid var(--color-ink)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--color-rule)', textAlign: 'left', color: 'var(--color-muted)' }}>
                  <th style={{ padding: '12px 8px' }}>Organizer</th>
                  <th style={{ padding: '12px 8px' }}>Email</th>
                  <th style={{ padding: '12px 8px' }}>Affiliation</th>
                  <th style={{ padding: '12px 8px' }}>Status</th>
                  <th style={{ padding: '12px 8px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {organizers.map((org) => (
                  <tr key={org._id} style={{ borderBottom: '1px solid var(--color-rule)' }}>
                    <td style={{ padding: '12px 8px', fontWeight: 600, color: 'var(--color-ink)' }}>{org.name}</td>
                    <td style={{ padding: '12px 8px', color: 'var(--color-ink-2)' }}>{org.email}</td>
                    <td style={{ padding: '12px 8px' }}>
                      {org.college ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Building2 size={13} style={{ color: 'var(--color-accent)' }} /> {org.college.name}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--color-muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Globe size={13} /> Independent
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '12px 8px' }}>
                      <Pill variant={org.status === 'approved' ? 'in' : org.status === 'rejected' ? 'danger' : 'neutral'}>
                        {org.status || 'pending'}
                      </Pill>
                    </td>
                    <td style={{ padding: '12px 8px' }}>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        {org.status !== 'approved' && (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={() => handleUpdateOrganizerStatus(org._id, 'approved')}
                          >
                            <Check size={12} style={{ marginRight: '4px' }} />
                            Approve
                          </Button>
                        )}
                        {org.status !== 'rejected' && (
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            onClick={() => handleUpdateOrganizerStatus(org._id, 'rejected')}
                          >
                            <X size={12} style={{ marginRight: '4px' }} />
                            Reject
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Outgoing Invitations */}
      <section
        style={{
          background: 'var(--color-paper)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-sm)',
          padding: 'var(--space-6)',
        }}
      >
        <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: '0 0 var(--space-4)' }}>
          Outgoing Staff Invitations ({invites.length})
        </h2>
        {invites.length === 0 ? (
          <p style={{ color: 'var(--color-muted)', margin: 0, fontSize: 'var(--text-sm)' }}>No pending staff invitations.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {invites.map((inv) => (
              <div
                key={inv._id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: 'var(--space-3)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--color-paper-2)',
                  fontSize: 'var(--text-xs)',
                }}
              >
                <div>
                  <strong style={{ color: 'var(--color-ink)' }}>{inv.email}</strong>
                  <span style={{ color: 'var(--color-muted)', marginLeft: '8px' }}>
                    Role: {inv.eventRole} • College: {inv.college?.name || 'Assigned'}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Pill variant={inv.status === 'accepted' ? 'in' : 'quiet'}>
                    {inv.status}
                  </Pill>
                  {inv.token && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        const link = `${window.location.origin}/organizer/accept-invite?token=${inv.token}`;
                        navigator.clipboard?.writeText(link);
                        toast.success('Invite link copied to clipboard');
                      }}
                      style={{ minHeight: '26px', padding: '2px 8px' }}
                    >
                      Copy Link
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      <Footer />
    </div>
  );
}
