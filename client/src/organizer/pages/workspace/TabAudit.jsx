import { useState, useEffect, useCallback } from 'react';
import api from '../../../lib/api';
import { useToast } from '../../../context/ToastContext';
import SkeletonLoader from '../../components/SkeletonLoader';
import EmptyState from '../../components/EmptyState';

export default function TabAudit({ event, permissions = [], userRole = '' }) {
  const toast = useToast();
  const canView = permissions.includes('audit:view') || ['admin', 'owner', 'viewer', 'manager'].includes(userRole);

  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Expanded diff rows
  const [expandedRows, setExpandedRows] = useState(new Set());

  const fetchAuditLogs = useCallback(async () => {
    if (!canView || !event?._id) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
      });
      if (search.trim()) params.append('search', search.trim());
      if (actionFilter) params.append('action', actionFilter);
      if (entityFilter) params.append('entityType', entityFilter);
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);

      const res = await api.get(`/organizer/events/${event._id}/audit?${params.toString()}`);
      if (res.data.success) {
        const logsData = Array.isArray(res.data.data) ? res.data.data : (res.data.data?.logs || []);
        setLogs(logsData);
        setTotal(res.data.data?.total ?? logsData.length);
        setTotalPages(res.data.data?.totalPages ?? 1);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to fetch audit log history');
    } finally {
      setLoading(false);
    }
  }, [event?._id, page, search, actionFilter, entityFilter, startDate, endDate, canView, toast]);

  useEffect(() => {
    fetchAuditLogs();
  }, [fetchAuditLogs]);

  const toggleExpand = (logId) => {
    setExpandedRows((prev) => {
      const copy = new Set(prev);
      if (copy.has(logId)) copy.delete(logId);
      else copy.add(logId);
      return copy;
    });
  };

  const handleExportCsv = () => {
    if (logs.length === 0) {
      toast.info('No audit logs to export');
      return;
    }
    const headers = ['Timestamp', 'Action', 'Actor Name', 'Actor Role', 'Summary', 'Entity Type', 'IP Hash'];
    const rows = logs.map((l) => [
      `"${new Date(l.at).toISOString()}"`,
      `"${l.action}"`,
      `"${l.actor?.name || 'System'}"`,
      `"${l.actor?.role || 'system'}"`,
      `"${(l.summary || '').replace(/"/g, '""')}"`,
      `"${l.entityType || ''}"`,
      `"${l.ip || ''}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `audit-trail-${event.name.replace(/[^a-z0-9]/gi, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Audit trail CSV exported');
  };

  if (!canView) {
    return (
      <EmptyState
        icon="🔒"
        title="Audit Access Restricted"
        description="You do not have permission to inspect historical audit logs for this event."
      />
    );
  }

  return (
    <div className="tab-audit-container">
      {/* Header bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0, color: '#0f172a' }}>
            📜 Event Audit History
          </h2>
          <p style={{ fontSize: '0.85rem', color: '#64748b', margin: '4px 0 0' }}>
            Immutable, append-only security log of all organizer mutations, dispatch actions, and permissions
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={fetchAuditLogs}
            title="Refresh logs"
          >
            🔄 Refresh
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleExportCsv}
            disabled={logs.length === 0}
          >
            📥 Export CSV
          </button>
        </div>
      </div>

      {/* Filter toolbar */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '8px',
          padding: '12px',
          marginBottom: '1rem',
          display: 'flex',
          gap: '10px',
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <input
          type="text"
          className="form-input"
          placeholder="Search by summary, actor, or action..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          style={{ flex: '1 1 200px', fontSize: '0.85rem', padding: '6px 10px' }}
        />

        <select
          className="form-input"
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          style={{ width: 'auto', fontSize: '0.85rem', padding: '6px 10px' }}
        >
          <option value="">All Actions</option>
          <option value="event:create">Event Created</option>
          <option value="event:update">Event Details Updated</option>
          <option value="event:publish">Event Published</option>
          <option value="event:unpublish">Event Unpublished</option>
          <option value="event:visibility">Visibility Changed</option>
          <option value="subevent:create">SubEvent Created</option>
          <option value="announcement:create">Announcement Sent</option>
          <option value="document:upload">Document Uploaded</option>
          <option value="staff:add">Staff Added</option>
          <option value="staff:remove">Staff Removed</option>
          <option value="incident:assign">Incident Assigned</option>
          <option value="incident:reassign">Incident Reassigned</option>
          <option value="incident:status">Incident Status Advanced</option>
          <option value="incident:resolve">Incident Resolved</option>
          <option value="incident:cancel">Incident Cancelled</option>
          <option value="incident:escalate">Incident Escalated</option>
          <option value="zone:status">Zone Status Updated</option>
          <option value="checkin:create">Attendee Checked In</option>
          <option value="permission:denied">Permission Denied Attempt</option>
        </select>

        <select
          className="form-input"
          value={entityFilter}
          onChange={(e) => {
            setEntityFilter(e.target.value);
            setPage(1);
          }}
          style={{ width: 'auto', fontSize: '0.85rem', padding: '6px 10px' }}
        >
          <option value="">All Entities</option>
          <option value="Event">Event</option>
          <option value="Incident">Incident</option>
          <option value="Zone">Zone</option>
          <option value="EventStaff">EventStaff</option>
          <option value="Registration">Registration</option>
          <option value="EventDocument">Document</option>
          <option value="SubEvent">SubEvent</option>
          <option value="Announcement">Announcement</option>
        </select>

        <input
          type="date"
          className="form-input"
          value={startDate}
          onChange={(e) => {
            setStartDate(e.target.value);
            setPage(1);
          }}
          title="From date"
          style={{ width: 'auto', fontSize: '0.85rem', padding: '6px 8px' }}
        />

        <input
          type="date"
          className="form-input"
          value={endDate}
          onChange={(e) => {
            setEndDate(e.target.value);
            setPage(1);
          }}
          title="To date"
          style={{ width: 'auto', fontSize: '0.85rem', padding: '6px 8px' }}
        />
      </div>

      {/* Logs Table */}
      {loading ? (
        <SkeletonLoader count={4} type="row" />
      ) : logs.length === 0 ? (
        <EmptyState
          icon="🛡️"
          title="No Audit Records Found"
          description="No mutations or audit events match your filter criteria."
        />
      ) : (
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b' }}>
                  <th style={{ padding: '10px 14px', width: '150px' }}>Timestamp</th>
                  <th style={{ padding: '10px 14px', width: '160px' }}>Action</th>
                  <th style={{ padding: '10px 14px', width: '160px' }}>Actor</th>
                  <th style={{ padding: '10px 14px' }}>Summary</th>
                  <th style={{ padding: '10px 14px', width: '80px', textAlign: 'center' }}>Diff</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => {
                  const isExpanded = expandedRows.has(log._id);
                  const hasDiff = Boolean(log.before || log.after);

                  const actionColorMap = {
                    'event:publish': { bg: '#ecfdf5', color: '#047857' },
                    'incident:resolve': { bg: '#ecfdf5', color: '#047857' },
                    'incident:assign': { bg: '#eff6ff', color: '#1d4ed8' },
                    'incident:escalate': { bg: '#fee2e2', color: '#b91c1c' },
                    'permission:denied': { bg: '#fef2f2', color: '#dc2626' },
                    'event:unpublish': { bg: '#fff7ed', color: '#c2410c' },
                  };
                  const badgeStyle = actionColorMap[log.action] || { bg: '#f1f5f9', color: '#475569' };

                  return (
                    <tr
                      key={log._id}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        background: isExpanded ? '#fafafa' : '#ffffff',
                      }}
                    >
                      <td style={{ padding: '10px 14px', color: '#64748b', whiteSpace: 'nowrap' }}>
                        <div>{new Date(log.at).toLocaleDateString()}</div>
                        <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                          {new Date(log.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </div>
                      </td>

                      <td style={{ padding: '10px 14px' }}>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            padding: '3px 8px',
                            borderRadius: '4px',
                            background: badgeStyle.bg,
                            color: badgeStyle.color,
                            display: 'inline-block',
                          }}
                        >
                          {log.action}
                        </span>
                      </td>

                      <td style={{ padding: '10px 14px' }}>
                        <div style={{ fontWeight: 600, color: '#1e293b' }}>
                          {log.actor?.name || 'System'}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'capitalize' }}>
                          {log.actor?.role}
                        </div>
                      </td>

                      <td style={{ padding: '10px 14px', color: '#334155' }}>
                        {log.summary}
                        {isExpanded && hasDiff && (
                          <div
                            style={{
                              marginTop: '8px',
                              padding: '8px 12px',
                              background: '#f8fafc',
                              border: '1px solid #e2e8f0',
                              borderRadius: '6px',
                              fontSize: '0.8rem',
                              fontFamily: 'monospace',
                            }}
                          >
                            {log.before && (
                              <div style={{ color: '#b91c1c', marginBottom: '4px' }}>
                                <strong>- Before:</strong> {JSON.stringify(log.before, null, 2)}
                              </div>
                            )}
                            {log.after && (
                              <div style={{ color: '#047857' }}>
                                <strong>+ After:</strong> {JSON.stringify(log.after, null, 2)}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                        {hasDiff ? (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => toggleExpand(log._id)}
                            style={{ fontSize: '0.75rem', padding: '2px 8px' }}
                          >
                            {isExpanded ? 'Hide' : 'Diff'}
                          </button>
                        ) : (
                          <span style={{ color: '#cbd5e1' }}>—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination bar */}
          <div
            style={{
              padding: '10px 14px',
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '0.85rem',
              color: '#64748b',
            }}
          >
            <span>
              Showing {logs.length} of {total} records
            </span>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
              >
                Previous
              </button>
              <span>
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
