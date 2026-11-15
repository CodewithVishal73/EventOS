import { useState, useEffect, useCallback } from 'react';
import api from '../../../lib/api';
import { useToast } from '../../../context/ToastContext';
import SkeletonLoader from '../../components/SkeletonLoader';
import EmptyState from '../../components/EmptyState';
import { features } from '../../../config/features';

// Lightweight pure SVG bar chart component that handles empty datasets safely
function SvgBarChart({ data = [], xKey = 'label', yKey = 'value', height = 180, color = '#3b82f6' }) {
  if (!data || data.length === 0) {
    return (
      <div style={{ height: `${height}px`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
        No timeline data recorded yet
      </div>
    );
  }

  const maxVal = Math.max(...data.map((d) => d[yKey] || 0), 1);
  const chartHeight = height - 40;

  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <svg width="100%" height={height} viewBox={`0 0 ${Math.max(data.length * 48, 300)} ${height}`} style={{ minWidth: '280px' }}>
        {/* Horizontal grid lines */}
        <line x1="0" y1={chartHeight} x2="100%" y2={chartHeight} stroke="#e2e8f0" strokeWidth="1" />
        <line x1="0" y1={chartHeight / 2} x2="100%" y2={chartHeight / 2} stroke="#f1f5f9" strokeWidth="1" strokeDasharray="4" />

        {data.map((d, idx) => {
          const val = d[yKey] || 0;
          const barHeight = Math.max(4, Math.round((val / maxVal) * (chartHeight - 15)));
          const x = idx * 48 + 12;
          const y = chartHeight - barHeight;

          return (
            <g key={idx}>
              <rect
                x={x}
                y={y}
                width="24"
                height={barHeight}
                fill={color}
                rx="4"
                style={{ transition: 'opacity 0.15s ease' }}
              >
                <title>{`${d[xKey]}: ${val}`}</title>
              </rect>
              {val > 0 && (
                <text
                  x={x + 12}
                  y={y - 4}
                  textAnchor="middle"
                  fill="#475569"
                  fontSize="10"
                  fontWeight="600"
                >
                  {val}
                </text>
              )}
              <text
                x={x + 12}
                y={chartHeight + 18}
                textAnchor="middle"
                fill="#64748b"
                fontSize="9"
              >
                {String(d[xKey]).slice(-5)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function TabAnalytics({ event, permissions = [], userRole = '' }) {
  const toast = useToast();
  const canView = permissions.includes('analytics:view') || ['admin', 'owner', 'viewer', 'manager', 'ops'].includes(userRole);

  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showPostEventSummary, setShowPostEventSummary] = useState(false);

  const fetchAnalytics = useCallback(async () => {
    if (!canView || !event?._id) return;
    setLoading(true);
    try {
      const res = await api.get(`/organizer/events/${event._id}/analytics`);
      if (res.data.success) {
        setAnalytics(res.data.data);
        if (res.data.data.isCompleted) {
          setShowPostEventSummary(true);
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to fetch event analytics');
    } finally {
      setLoading(false);
    }
  }, [event?._id, canView, toast]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const handleExportCsv = () => {
    if (!analytics) return;
    const rows = [
      ['Metric', 'Value'],
      ['Event Name', `"${analytics.eventName}"`],
      ['Status', `"${analytics.status}"`],
      ['Total Registrations', analytics.registrations?.total || 0],
      ['Capacity', analytics.registrations?.capacity || 0],
      ['Capacity Utilization (%)', `${analytics.registrations?.capacityUtilization || 0}%`],
      ['Total Check-ins', analytics.checkins?.total || 0],
      ['Check-in Rate (%)', `${analytics.checkins?.checkInRate || 0}%`],
      ['Total Incidents', analytics.incidents?.total || 0],
      ['Unresolved Incidents', analytics.incidents?.unresolvedCount || 0],
      ['Average Time to Assign (mins)', analytics.incidents?.timing?.avgTimeToAssignMinutes || 0],
      ['Average Time to Arrive (mins)', analytics.incidents?.timing?.avgTimeToArriveMinutes || 0],
      ['Average Time to Resolve (mins)', analytics.incidents?.timing?.avgTimeToResolveMinutes || 0],
      ['Pack Downloads Count', analytics.packDownloads?.total || 0],
      ['Offline Sync Incident Share (%)', `${analytics.incidents?.offlineSyncShare || 0}%`],
    ];

    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((r) => r.join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `analytics-${event.name.replace(/[^a-z0-9]/gi, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Analytics CSV exported');
  };

  if (!canView) {
    return (
      <EmptyState
        icon="🔒"
        title="Analytics Access Restricted"
        description="You do not have permission to inspect attendance and operations analytics for this event."
      />
    );
  }

  if (loading) {
    return (
      <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '1rem' }}>
        <SkeletonLoader count={4} type="card" />
      </div>
    );
  }

  if (!analytics) {
    return (
      <EmptyState
        icon="📊"
        title="Analytics Unavailable"
        description="Could not compile attendance and incident metrics for this event."
      />
    );
  }

  const registrations = analytics.registrations || {};
  const checkins = analytics.checkins || {};
  const incidents = analytics.incidents || {};
  const busiestZones = analytics.busiestZones || analytics.zones?.busiest || [];
  const volunteerWorkload = analytics.volunteerWorkload || analytics.volunteers?.workload || [];
  const packDownloads = analytics.packDownloads || {};
  const zoneStatusHistory = analytics.zoneStatusHistory || [];

  return (
    <div className="tab-analytics-container">
      {/* Top Header & Actions */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '1.5rem',
        }}
      >
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>📈</span> Event Analytics & Operations Intelligence
          </h2>
          <p style={{ fontSize: '0.85rem', color: '#64748b', margin: '4px 0 0' }}>
            Real-time footfall velocity, check-in conversion, and resolution telemetry
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            type="button"
            className={`btn btn-sm ${showPostEventSummary ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setShowPostEventSummary((prev) => !prev)}
          >
            📋 {showPostEventSummary ? 'Hide Post-Event Summary' : 'Post-Event Summary'}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCsv}>
            📥 Export CSV
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
            🖨️ Print
          </button>
        </div>
      </div>

      {/* Post-Event Summary Banner (Executive View) */}
      {showPostEventSummary && (
        <div
          style={{
            background: 'var(--color-paper-2)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-sm)',
            padding: 'var(--space-6)',
            marginBottom: 'var(--space-6)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
            <div>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', color: '#15803d', background: '#dcfce7', padding: '3px 8px', borderRadius: '4px' }}>
                Executive Post-Event Brief
              </span>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', margin: '6px 0 2px' }}>
                Event Performance Retrospective: {analytics.eventName}
              </h3>
              <p style={{ fontSize: '0.85rem', color: '#475569', margin: 0 }}>
                Status: <strong>{analytics.status.toUpperCase()}</strong> • Footfall Conversion: <strong>{checkins.checkInRate}%</strong>
              </p>
            </div>
            <span style={{ fontSize: '2rem' }}>🏆</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: '1.25rem' }}>
            <div style={{ background: '#ffffff', padding: '12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Verified Attendees</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a' }}>{checkins.total}</div>
              <div style={{ fontSize: '0.75rem', color: '#059669' }}>of {registrations.total} registered</div>
            </div>

            <div style={{ background: '#ffffff', padding: '12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Mean Resolution Time</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#2563eb' }}>
                {incidents.timing?.avgTimeToResolveMinutes != null ? (
                  <>
                    {incidents.timing.avgTimeToResolveMinutes} <small style={{ fontSize: '0.8rem' }}>min</small>
                  </>
                ) : (
                  '—'
                )}
              </div>
              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                Median: {incidents.timing?.medianTimeToResolveMinutes != null ? `${incidents.timing.medianTimeToResolveMinutes}m` : '—'}
              </div>
            </div>

            <div style={{ background: '#ffffff', padding: '12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Incidents Resolved</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#059669' }}>
                {(incidents.total - incidents.unresolvedCount)} / {incidents.total}
              </div>
              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                {incidents.total > 0 ? Math.round(((incidents.total - incidents.unresolvedCount) / incidents.total) * 100) : 100}% closed
              </div>
            </div>

            <div style={{ background: '#ffffff', padding: '12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{features.offline ? 'Offline Pack Downloads' : 'Schedule Pack Downloads'}</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#7c3aed' }}>{packDownloads.total}</div>
              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{features.offline ? `Offline sync share: ${incidents.offlineSyncShare}%` : `Direct sync share: ${incidents.offlineSyncShare}%`}</div>
            </div>
          </div>

          {/* Zone Status Changes History */}
          {zoneStatusHistory.length > 0 && (
            <div style={{ background: '#ffffff', padding: '12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
              <h4 style={{ fontSize: '0.85rem', fontWeight: 700, margin: '0 0 8px', color: '#334155' }}>
                📍 Venue Zone Status Changes ({zoneStatusHistory.length})
              </h4>
              <div style={{ maxHeight: '160px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {zoneStatusHistory.map((zh, idx) => (
                  <div key={idx} style={{ fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: '4px' }}>
                    <div>
                      <strong>{zh.zoneName}</strong>: <span style={{ textTransform: 'uppercase', fontWeight: 700, color: zh.status === 'critical' ? '#dc2626' : zh.status === 'warning' ? '#d97706' : '#16a34a' }}>{zh.status}</span>
                      {zh.reason && <span style={{ color: '#64748b' }}> — {zh.reason}</span>}
                    </div>
                    <div style={{ color: '#94a3b8', fontSize: '0.75rem' }}>
                      {new Date(zh.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} by {zh.changedBy}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* KPI Cards Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '1.5rem' }}>
        {/* Registrations */}
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            Total Registrations
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#0f172a', margin: '4px 0' }}>
            {registrations.total}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: '#475569' }}>
            <div style={{ flex: 1, height: '6px', background: '#e2e8f0', borderRadius: '9999px', overflow: 'hidden' }}>
              <div style={{ width: `${Math.min(100, registrations.capacityUtilization)}%`, height: '100%', background: '#3b82f6' }} />
            </div>
            <span>{registrations.capacityUtilization}% of {registrations.capacity}</span>
          </div>
        </div>

        {/* Check-ins */}
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            Gate Check-ins
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#059669', margin: '4px 0' }}>
            {checkins.total}
          </div>
          <div style={{ fontSize: '0.8rem', color: '#059669', fontWeight: 600 }}>
            {checkins.checkInRate}% conversion rate
          </div>
        </div>

        {/* Incidents */}
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            Total Incidents
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#dc2626', margin: '4px 0' }}>
            {incidents.total}
          </div>
          <div style={{ fontSize: '0.8rem', color: incidents.unresolvedCount > 0 ? '#ea580c' : '#059669', fontWeight: 600 }}>
            {incidents.unresolvedCount} active / unresolved
          </div>
        </div>

        {/* Dispatch Velocity */}
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            Resolution Velocity
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#4f46e5', margin: '4px 0' }}>
            {incidents.timing?.avgTimeToResolveMinutes != null ? (
              <>
                {incidents.timing.avgTimeToResolveMinutes} <small style={{ fontSize: '0.9rem' }}>min</small>
              </>
            ) : (
              '—'
            )}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
            Assign: {incidents.timing?.avgTimeToAssignMinutes != null ? `${incidents.timing.avgTimeToAssignMinutes}m` : '—'} • Arrive: {incidents.timing?.avgTimeToArriveMinutes != null ? `${incidents.timing.avgTimeToArriveMinutes}m` : '—'}
          </div>
        </div>
      </div>

      {/* Charts Row: Registrations & Hourly Check-ins */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
        {/* Registration Velocity */}
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', margin: '0 0 12px' }}>
            📅 Registrations Over Time
          </h3>
          <SvgBarChart
            data={registrations.overTime}
            xKey="date"
            yKey="count"
            height={160}
            color="#3b82f6"
          />
        </div>

        {/* Check-ins Timeline */}
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', margin: '0 0 12px' }}>
            🕒 Check-in Hourly Peak Timeline
          </h3>
          <SvgBarChart
            data={checkins.timeline}
            xKey="hour"
            yKey="count"
            height={160}
            color="#10b981"
          />
        </div>
      </div>

      {/* Middle Grid: Incident Breakdown & Busiest Zones */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
        {/* Incident Type & Priority Breakdown */}
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', margin: '0 0 12px' }}>
            🚨 Incidents Breakdown by Priority & Type
          </h3>
          {incidents.total === 0 ? (
            <div style={{ color: '#94a3b8', fontSize: '0.85rem', padding: '2rem 0', textAlign: 'center' }}>
              No incidents reported for this event
            </div>
          ) : (
            <div>
              <div style={{ marginBottom: '12px' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b', marginBottom: '6px' }}>By Priority:</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {Object.entries(incidents.byPriority).map(([prio, count]) => (
                    <div key={prio} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                      <span style={{ textTransform: 'capitalize', fontWeight: 600 }}>{prio}</span>
                      <span style={{ fontWeight: 700 }}>{count} ({Math.round((count / incidents.total) * 100)}%)</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b', marginBottom: '6px' }}>By Type:</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {Object.entries(incidents.byType).map(([typ, count]) => (
                    <span
                      key={typ}
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        padding: '3px 8px',
                        background: '#f1f5f9',
                        color: '#334155',
                        borderRadius: '4px',
                      }}
                    >
                      {typ}: {count}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Busiest Zones Ranking */}
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', margin: '0 0 12px' }}>
            📍 Busiest Venue Zones
          </h3>
          {busiestZones.length === 0 ? (
            <div style={{ color: '#94a3b8', fontSize: '0.85rem', padding: '2rem 0', textAlign: 'center' }}>
              No zone activity recorded
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {busiestZones.map((z, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    background: '#f8fafc',
                    fontSize: '0.85rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontWeight: 800, color: '#94a3b8' }}>#{idx + 1}</span>
                    <span style={{ fontWeight: 600 }}>{z.zoneName || z.name}</span>
                  </div>
                  <span style={{ fontWeight: 700, color: '#dc2626' }}>
                    {z.incidentCount ?? z.count ?? 0} incidents
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Volunteer Field Workload Table */}
      <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
        <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', margin: '0 0 12px' }}>
          🤝 Field Volunteer Dispatch Workload
        </h3>
        {volunteerWorkload.length === 0 ? (
          <div style={{ color: '#94a3b8', fontSize: '0.85rem', padding: '1.5rem 0', textAlign: 'center' }}>
            No volunteer dispatches recorded for this event
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b' }}>
                  <th style={{ padding: '8px 12px' }}>Volunteer Name</th>
                  <th style={{ padding: '8px 12px' }}>Incidents Handled</th>
                  <th style={{ padding: '8px 12px' }}>Avg Resolution Time</th>
                </tr>
              </thead>
              <tbody>
                {volunteerWorkload.map((v, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #f8fafc' }}>
                    <td style={{ padding: '8px 12px', fontWeight: 600, color: '#1e293b' }}>
                      {v.name}
                    </td>
                    <td style={{ padding: '8px 12px' }}>
                      <span style={{ fontWeight: 700, color: '#2563eb' }}>{v.incidentsHandled ?? v.count ?? 0}</span> tasks
                    </td>
                    <td style={{ padding: '8px 12px', color: '#475569' }}>
                      {(v.avgResolutionMinutes || v.avgResolutionTime) > 0 ? `${v.avgResolutionMinutes || v.avgResolutionTime} mins` : '—'}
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
