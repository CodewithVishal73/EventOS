import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useSocket } from '../context/SocketContext';
import EmptyState from '../organizer/components/EmptyState';
import SkeletonLoader from '../organizer/components/SkeletonLoader';

const STATUS_STEPS = ['reported', 'assigned', 'accepted', 'on-the-way', 'arrived', 'resolved'];

export default function MyReportsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const { socket } = useSocket();

  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);

  // Keep ref synchronized to check previous status outside updater callback
  const reportsRef = useRef(reports);
  useEffect(() => {
    reportsRef.current = reports;
  }, [reports]);

  const loadReports = async () => {
    try {
      const res = await api.get('/me/incidents');
      setReports(res.data.data || []);
    } catch (err) {
      toast.error('Failed to load your reported incidents');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  // Real-time listener for user reports
  useEffect(() => {
    if (!socket || !user?._id) return;

    const handleUpdate = (updated) => {
      if (!updated || !updated._id) return;

      const existing = reportsRef.current.find((r) => r._id === updated._id);

      setReports((prev) => {
        const idx = prev.findIndex((r) => r._id === updated._id);
        if (idx !== -1) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], ...updated };
          return copy;
        }
        return [updated, ...prev];
      });

      // Avoid dispatching toast state inside the setReports updater to prevent React warning/error
      if (existing && updated.status && existing.status !== updated.status) {
        toast.info(`Update on incident: "${updated.title || existing.title}" -> ${String(updated.status).toUpperCase()}`);
      }
    };

    socket.on('incident:updated', handleUpdate);
    socket.on('incident:new', handleUpdate);

    return () => {
      socket.off('incident:updated', handleUpdate);
      socket.off('incident:new', handleUpdate);
    };
  }, [socket, user?._id, toast]);

  if (loading) {
    return (
      <div style={{ maxWidth: '800px', margin: '2rem auto', padding: '0 1rem' }}>
        <SkeletonLoader count={3} type="card" />
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', padding: '1.5rem 1rem 4rem' }}>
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
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0, color: '#0f172a' }}>
            📋 My Incident Reports
          </h1>
          <p style={{ fontSize: '0.85rem', color: '#64748b', margin: '4px 0 0' }}>
            Live status, dispatcher updates, and volunteer arrival tracking
          </p>
        </div>

        <Link to="/report-incident" className="btn btn-primary btn-sm">
          🚨 Report New Issue
        </Link>
      </div>

      {reports.length === 0 ? (
        <EmptyState
          icon="🛡️"
          title="No Incident Reports"
          description="You haven't reported any incidents or safety concerns for your registered events."
          action={
            <Link to="/events" className="btn btn-secondary btn-sm">
              Discover Events
            </Link>
          }
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {reports.map((report) => {
            const isResolved = report.status === 'resolved';
            const isCancelled = report.status === 'cancelled';
            const currIdx = STATUS_STEPS.indexOf(report.status);

            return (
              <div
                key={report._id}
                style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '1.25rem',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                }}
              >
                {/* Card Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '10px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          background: report.priority === 'critical' ? '#fee2e2' : '#eff6ff',
                          color: report.priority === 'critical' ? '#dc2626' : '#2563eb',
                        }}
                      >
                        {report.priority}
                      </span>

                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        {report.event?.name || 'Event'} • Reported {new Date(report.createdAt).toLocaleDateString()}
                      </span>
                    </div>

                    <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                      {report.title}
                    </h3>
                  </div>

                  <span
                    style={{
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      padding: '4px 10px',
                      borderRadius: '9999px',
                      background: isResolved ? '#ecfdf5' : isCancelled ? '#f1f5f9' : '#fffbeb',
                      color: isResolved ? '#047857' : isCancelled ? '#475569' : '#b45309',
                    }}
                  >
                    {report.status}
                  </span>
                </div>

                {/* Details */}
                <p style={{ fontSize: '0.9rem', color: '#334155', margin: '0 0 10px' }}>
                  {report.description}
                </p>

                <div style={{ fontSize: '0.85rem', color: '#475569', marginBottom: '1rem' }}>
                  📍 <strong>{report.location || 'Venue'}</strong>
                  {report.zone?.name && <span> ({report.zone.name})</span>}
                </div>

                {/* Dispatch Status */}
                <div
                  style={{
                    background: '#f8fafc',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    marginBottom: '1rem',
                    fontSize: '0.85rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <span style={{ color: '#64748b' }}>Assigned Volunteer: </span>
                      <strong>{report.assignedTo?.name || 'Awaiting dispatch'}</strong>
                      {/* Volunteer phone only shown if shareVolunteerPhone is explicitly true */}
                      {report.assignedTo?.phone && (
                        <span style={{ color: '#059669', marginLeft: '6px' }}>
                          (📞 {report.assignedTo.phone})
                        </span>
                      )}
                    </div>
                    {report.eta && (
                      <span style={{ color: '#d97706', fontWeight: 600 }}>
                        ⏳ ETA: {report.eta}
                      </span>
                    )}
                  </div>
                </div>

                {/* Step Progress Tracker */}
                {!isCancelled && (
                  <div style={{ marginTop: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
                      {STATUS_STEPS.map((st, i) => {
                        const isDone = currIdx >= i;
                        const isCurrent = currIdx === i;

                        return (
                          <div
                            key={st}
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              flex: 1,
                              position: 'relative',
                            }}
                          >
                            <div
                              style={{
                                width: '18px',
                                height: '18px',
                                borderRadius: '50%',
                                background: isDone ? '#10b981' : '#e2e8f0',
                                border: isCurrent ? '3px solid #6ee7b7' : 'none',
                                zIndex: 2,
                              }}
                            />
                            <span
                              style={{
                                fontSize: '0.65rem',
                                marginTop: '4px',
                                textTransform: 'capitalize',
                                color: isDone ? '#047857' : '#94a3b8',
                                fontWeight: isCurrent ? 800 : 500,
                                textAlign: 'center',
                              }}
                            >
                              {st === 'on-the-way' ? 'En Route' : st}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Resolution Note if resolved */}
                {isResolved && report.resolutionNote && (
                  <div
                    style={{
                      marginTop: '12px',
                      background: '#ecfdf5',
                      border: '1px solid #a7f3d0',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      fontSize: '0.85rem',
                      color: '#065f46',
                    }}
                  >
                    <strong>Resolution Note:</strong> {report.resolutionNote}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
