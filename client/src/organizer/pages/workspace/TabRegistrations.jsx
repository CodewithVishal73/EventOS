import { useState, useEffect } from 'react';
import api from '../../../lib/api';
import { useToast } from '../../../context/ToastContext';
import EmptyState from '../../../ui/EmptyState';
import Skeleton from '../../../ui/Skeleton';
import Pagination from '../../components/Pagination';
import Pill, { statusVariant, statusLabel } from '../../../ui/Pill';
import Button from '../../../ui/Button';
import styles from './TabRegistrations.module.css';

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
        toast.success(`Registration marked as ${status}`);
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
      toast.success('Registrations exported as CSV');
    } catch {
      toast.error('Failed to export CSV');
    }
  };

  if (!canView) {
    return (
      <EmptyState
        title="Access restricted"
        description="You do not have permission to view or export registration rosters for this event."
      />
    );
  }

  return (
    <div>
      {/* Header & Export button */}
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>Registrations</h2>
          <p className={styles.desc}>
            {pagination.total} registered attendees for this event.
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={handleExportCsv}
        >
          Export CSV
        </Button>
      </div>

      {/* Figures Row (§8.3 & §10: plain figures in Epilogue 700 with muted labels) */}
      <div className={styles.figures}>
        <div className={styles.figureBlock}>
          <b className={styles.figureNum}>{pagination.total}</b>
          Total registered
        </div>
        <div className={styles.figureBlock}>
          <b className={styles.figureNum}>{financials?.paidCount || 0}</b>
          Paid passes
        </div>
        <div className={styles.figureBlock}>
          <b className={styles.figureNum}>
            ${(financials?.totalRevenue || 0).toLocaleString()}
          </b>
          Revenue collected
        </div>
      </div>

      {/* Filter toolbar */}
      <form onSubmit={handleSearchSubmit} className={styles.filterBar}>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by ticket ID, attendee name or email..."
          className={styles.filterInput}
        />

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className={styles.filterSelect}
        >
          <option value="">All statuses</option>
          <option value="registered">Registered</option>
          <option value="pending_approval">Pending approval</option>
          <option value="waitlisted">Waitlisted</option>
          <option value="cancelled">Cancelled</option>
          <option value="rejected">Rejected</option>
        </select>

        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className={styles.filterSelect}
        >
          <option value="">All payments</option>
          <option value="paid">Paid passes only</option>
          <option value="free">Free passes only</option>
        </select>

        <Button type="submit" variant="primary">
          Search
        </Button>
      </form>

      {/* Table list */}
      {loading ? (
        <Skeleton type="row" count={5} />
      ) : registrations.length === 0 ? (
        <EmptyState
          title="No registrations found"
          description={search ? 'No tickets match your search criteria.' : 'No attendees have registered for this event yet.'}
        />
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Attendee</th>
                <th>Ticket</th>
                <th>Email</th>
                <th>Status</th>
                <th>Payment</th>
                <th>Answers</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {registrations
                .filter((reg) => {
                  if (paymentFilter === 'paid') return reg.paymentMethod && reg.paymentMethod !== 'free';
                  if (paymentFilter === 'free') return !reg.paymentMethod || reg.paymentMethod === 'free';
                  return true;
                })
                .map((reg) => {
                  const attendeeName = reg.user?.name || reg.name || 'Anonymous Attendee';
                  const attendeeEmail = reg.user?.email || reg.email || '—';

                  return (
                    <tr key={reg._id}>
                      <td>{attendeeName}</td>
                      <td className="font-mono">{reg.ticketId ? `EV-${reg.ticketId.slice(0, 8).toUpperCase()}` : '—'}</td>
                      <td>{attendeeEmail}</td>
                      <td>
                        <Pill variant={statusVariant(reg.status)}>
                          {statusLabel(reg.status)}
                        </Pill>
                      </td>
                      <td>
                        {reg.paymentMethod && reg.paymentMethod !== 'free' ? (
                          <span style={{ fontWeight: 600, color: 'var(--color-ink)' }}>
                            ${reg.paymentAmount || event.price} ({reg.paymentMethod})
                          </span>
                        ) : (
                          <span style={{ color: 'var(--color-muted)' }}>Free</span>
                        )}
                      </td>
                      <td>
                        {reg.answers && reg.answers.length > 0 ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedAnswers(reg.answers)}
                          >
                            View ({reg.answers.length})
                          </Button>
                        ) : (
                          <span style={{ color: 'var(--color-muted)' }}>—</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {reg.status === 'pending_approval' ? (
                          <div style={{ display: 'inline-flex', gap: 'var(--space-xs)' }}>
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => handleUpdateStatus(reg._id, 'registered')}
                            >
                              Approve
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => handleUpdateStatus(reg._id, 'rejected')}
                            >
                              Reject
                            </Button>
                          </div>
                        ) : reg.status === 'waitlisted' ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => handleUpdateStatus(reg._id, 'registered')}
                          >
                            Promote
                          </Button>
                        ) : reg.status === 'registered' ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleUpdateStatus(reg._id, 'cancelled')}
                            style={{ color: 'var(--color-danger)' }}
                          >
                            Cancel
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>

          <Pagination
            currentPage={page}
            totalPages={pagination.pages || 1}
            totalItems={pagination.total}
            onPageChange={(p) => setPage(p)}
          />
        </div>
      )}

      {/* Answers modal */}
      {selectedAnswers && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalDialog}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-md)' }}>
              <h3 style={{ fontSize: 'var(--text-lg)', fontWeight: 700, margin: 0 }}>
                Registration answers
              </h3>
              <button
                type="button"
                onClick={() => setSelectedAnswers(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--color-muted)' }}
              >
                ✕
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
              {selectedAnswers.map((ans, idx) => (
                <div key={idx} className="well" style={{ padding: 'var(--space-sm)' }}>
                  <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-muted)' }}>
                    {ans.questionLabel || ans.questionId}
                  </div>
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink)', marginTop: '2px' }}>
                    {String(ans.answer)}
                  </div>
                </div>
              ))}
            </div>
            <div style={{ textAlign: 'right', marginTop: 'var(--space-lg)' }}>
              <Button type="button" variant="secondary" onClick={() => setSelectedAnswers(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
