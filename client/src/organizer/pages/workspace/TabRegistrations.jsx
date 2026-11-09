import { useState, useEffect } from 'react';
import api from '../../../lib/api';
import { useToast } from '../../../context/ToastContext';
import EmptyState from '../../components/EmptyState';
import SkeletonLoader from '../../components/SkeletonLoader';
import Pagination from '../../components/Pagination';
import StatusBadge from '../../components/StatusBadge';

export default function TabRegistrations({ event, permissions = [], userRole = '' }) {
  const toast = useToast();
  const canView = permissions.includes('content:manage') ||
                  permissions.includes('event:edit') ||
                  permissions.includes('checkin:scan') ||
                  userRole === 'admin';

  const [registrations, setRegistrations] = useState([]);
  const [financials, setFinancials] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, pages: 1 });

  const [selectedAnswers, setSelectedAnswers] = useState(null);

  const handleUpdateStatus = async (regId, status) => {
    try {
      const res = await api.patch(`/organizer/events/${event._id}/registrations/${regId}/status`, { status });
      if (res.data.success) {
        toast.success(`Registration marked as ${status}!`);
        fetchRegistrations();
      }
    } catch (err) {
      toast.error('Status Update Failed', err.response?.data?.message || 'Could not update registration status.');
    }
  };

  const fetchRegistrations = async () => {
    if (!canView) return;
    setLoading(true);
    try {
      const q = new URLSearchParams({
        page: String(page),
        limit: '20',
      });
      if (search.trim()) q.append('search', search.trim());
      if (statusFilter) q.append('status', statusFilter);

      const res = await api.get(`/organizer/events/${event._id}/registrations?${q.toString()}`);
      if (res.data.success) {
        setRegistrations(res.data.data);
        if (res.data.financials) {
          setFinancials(res.data.financials);
        }
        if (res.data.pagination) {
          setPagination(res.data.pagination);
        }
      }
    } catch {
      toast.error('Failed to load registrations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRegistrations();
  }, [event._id, page, statusFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchRegistrations();
  };

  const handleExportCsv = async () => {
    try {
      const res = await api.get(`/organizer/events/${event._id}/registrations/export`, {
        responseType: 'blob',
      });

      const blob = new Blob([res.data], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `registrations-${event.slug || event._id}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success('Registrations exported as CSV! 📥');
    } catch {
      toast.error('Failed to export CSV');
    }
  };

  if (!canView) {
    return (
      <EmptyState
        icon="🔒"
        title="Access Restricted"
        description="You do not have permission to view or export registration rosters for this event."
      />
    );
  }

  return (
    <div>
      {/* Header & Export button */}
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
            Attendee Registrations
          </h2>
          <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
            {pagination.total} registered attendees for this event.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={handleExportCsv}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <span>📥</span>
          <span>Export CSV</span>
        </button>
      </div>

      {/* Financial & Revenue Highlights */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            Event Ticket Pricing
          </div>
          <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
            {financials?.isPaid || event.isPaid ? (
              <span style={{ color: '#4338ca' }}>
                ${financials?.ticketPrice ?? event.price} {financials?.currency || event.currency || 'USD'}
              </span>
            ) : (
              <span style={{ color: '#059669' }}>Free Admission</span>
            )}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px' }}>
            {financials?.isPaid || event.isPaid ? 'Processed via Master Stripe' : 'Open RSVP ticket'}
          </div>
        </div>

        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            Total Revenue Collected
          </div>
          <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#059669', marginTop: '4px' }}>
            ${(financials?.totalRevenue || 0).toLocaleString()} {financials?.currency || event.currency || 'USD'}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#059669', fontWeight: 600, marginTop: '2px' }}>
            {financials?.paidCount || 0} Paid Registrations
          </div>
        </div>

        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            Total Roster Volume
          </div>
          <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
            {pagination.total} Passes
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px' }}>
            {financials?.freeCount || 0} Free / Unpaid RSVPs
          </div>
        </div>
      </div>

      {/* Filter toolbar */}
      <form
        onSubmit={handleSearchSubmit}
        style={{
          display: 'flex',
          gap: '0.75rem',
          alignItems: 'center',
          marginBottom: '1.25rem',
          flexWrap: 'wrap',
        }}
      >
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by ticket ID, attendee name or email..."
          style={{
            flex: '1 1 250px',
            padding: '6px 12px',
            borderRadius: '6px',
            border: '1px solid #cbd5e1',
            fontSize: '0.85rem',
          }}
        />

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          style={{
            padding: '6px 10px',
            borderRadius: '6px',
            border: '1px solid #cbd5e1',
            fontSize: '0.85rem',
            background: '#ffffff',
          }}
        >
          <option value="">All Statuses</option>
          <option value="registered">Registered</option>
          <option value="pending_approval">Pending Approval</option>
          <option value="waitlisted">Waitlisted</option>
          <option value="cancelled">Cancelled</option>
          <option value="rejected">Rejected</option>
        </select>

        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          style={{
            padding: '6px 10px',
            borderRadius: '6px',
            border: '1px solid #cbd5e1',
            fontSize: '0.85rem',
            background: '#ffffff',
          }}
        >
          <option value="">All Payments</option>
          <option value="paid">Paid Passes Only</option>
          <option value="free">Free Passes Only</option>
        </select>

        <button type="submit" className="btn btn-primary btn-sm">
          Search
        </button>
      </form>

      {/* Table list */}
      {loading ? (
        <SkeletonLoader count={4} type="row" />
      ) : registrations.length === 0 ? (
        <EmptyState
          icon="🎟️"
          title="No registrations found"
          description={search ? 'No tickets match your search criteria.' : 'No attendees have registered for this event yet.'}
        />
      ) : (
        <div
          style={{
            background: 'var(--color-surface, #ffffff)',
            borderRadius: 'var(--radius-md, 12px)',
            border: '1px solid var(--color-border, #e2e8f0)',
            overflowX: 'auto',
          }}
        >
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '0.85rem',
              textAlign: 'left',
            }}
          >
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Ticket ID</th>
                <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Attendee</th>
                <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Email</th>
                <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Status</th>
                <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Payment & Amount</th>
                <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Answers</th>
                <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {registrations
                .filter((reg) => {
                  if (paymentFilter === 'paid') return reg.paymentStatus === 'completed' || Number(reg.amountPaid) > 0;
                  if (paymentFilter === 'free') return reg.paymentStatus === 'free' || !reg.amountPaid;
                  return true;
                })
                .map((reg) => (
                <tr key={reg._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '0.75rem 1rem', fontFamily: 'monospace', fontWeight: 600 }}>
                    {reg.ticketId || reg._id}
                  </td>
                  <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#0f172a' }}>
                    {reg.user?.name || 'Unknown'}
                  </td>
                  <td style={{ padding: '0.75rem 1rem', color: '#64748b' }}>
                    {reg.user?.email || 'N/A'}
                  </td>
                  <td style={{ padding: '0.75rem 1rem' }}>
                    <StatusBadge status={reg.status} />
                  </td>
                  <td style={{ padding: '0.75rem 1rem' }}>
                    {reg.paymentStatus === 'completed' ? (
                      <div>
                        <span
                          style={{
                            display: 'inline-block',
                            background: '#ecfdf5',
                            color: '#059669',
                            border: '1px solid #a7f3d0',
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontWeight: 700,
                            fontSize: '0.75rem',
                          }}
                        >
                          ✓ Paid ${reg.amountPaid || event.price} {reg.currency || event.currency || 'USD'}
                        </span>
                        {reg.paymentId && (
                          <div
                            style={{
                              fontSize: '0.7rem',
                              fontFamily: 'monospace',
                              color: '#64748b',
                              marginTop: '2px',
                            }}
                            title={`Order ID: ${reg.paymentId}`}
                          >
                            {reg.paymentId.length > 20 ? `${reg.paymentId.slice(0, 18)}…` : reg.paymentId}
                          </div>
                        )}
                      </div>
                    ) : reg.paymentStatus === 'free' ? (
                      <span
                        style={{
                          display: 'inline-block',
                          background: '#f1f5f9',
                          color: '#64748b',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontWeight: 600,
                          fontSize: '0.75rem',
                        }}
                      >
                        Free Entry
                      </span>
                    ) : (
                      <span
                        style={{
                          display: 'inline-block',
                          background: '#fef3c7',
                          color: '#b45309',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontWeight: 600,
                          fontSize: '0.75rem',
                          textTransform: 'capitalize',
                        }}
                      >
                        {reg.paymentStatus || 'Free'}
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '0.75rem 1rem' }}>
                    {Array.isArray(reg.answers) && reg.answers.length > 0 ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '2px 8px', fontSize: '0.75rem' }}
                        onClick={() => setSelectedAnswers({ name: reg.user?.name, answers: reg.answers })}
                      >
                        📝 Answers ({reg.answers.length})
                      </button>
                    ) : (
                      <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>None</span>
                    )}
                  </td>
                  <td style={{ padding: '0.75rem 1rem' }}>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {reg.status === 'pending_approval' && (
                        <>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ background: '#059669', borderColor: '#059669', padding: '2px 8px', fontSize: '0.75rem' }}
                            onClick={() => handleUpdateStatus(reg._id, 'registered')}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '2px 8px', fontSize: '0.75rem', color: '#dc2626' }}
                            onClick={() => handleUpdateStatus(reg._id, 'rejected')}
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {reg.status === 'waitlisted' && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{ background: '#4f46e5', borderColor: '#4f46e5', padding: '2px 8px', fontSize: '0.75rem' }}
                          onClick={() => handleUpdateStatus(reg._id, 'registered')}
                        >
                          Promote to Registered
                        </button>
                      )}
                      {reg.status === 'registered' && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '2px 8px', fontSize: '0.75rem', color: '#dc2626' }}
                          onClick={() => handleUpdateStatus(reg._id, 'cancelled')}
                        >
                          Cancel
                        </button>
                      )}
                      {['cancelled', 'rejected'].includes(reg.status) && (
                        <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>—</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ padding: '0 1rem' }}>
            <Pagination
              currentPage={page}
              totalPages={pagination.pages || 1}
              totalItems={pagination.total}
              onPageChange={(p) => setPage(p)}
            />
          </div>
        </div>
      )}

      {/* Answers Dialog */}
      {selectedAnswers && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            backdropFilter: 'blur(4px)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '12px',
              maxWidth: '480px',
              width: '100%',
              padding: '1.5rem',
              boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#0f172a' }}>
                Registration Responses: {selectedAnswers.name}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedAnswers(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {selectedAnswers.answers.map((ans, i) => (
                <div key={i} style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', marginBottom: '2px' }}>
                    {ans.questionLabel || ans.questionId}
                  </div>
                  <div style={{ fontSize: '0.9rem', color: '#0f172a', fontWeight: 500 }}>
                    {String(ans.answer)}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.25rem' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedAnswers(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

