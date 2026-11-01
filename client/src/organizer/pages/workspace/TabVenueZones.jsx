import { useState, useEffect, useRef } from 'react';
import api from '../../../lib/api';
import { useToast } from '../../../context/ToastContext';
import FormField from '../../components/FormField';
import EmptyState from '../../components/EmptyState';
import SkeletonLoader from '../../components/SkeletonLoader';
import MapPicker from '../../components/MapPicker';
import MapEditor from '../../components/map/MapEditor';

export const zonesCache = new Map();
export const ZONES_CACHE_TTL = 30000;

export default function TabVenueZones({ event, permissions = [], userRole = '', onRefreshEvent }) {
  const toast = useToast();
  const canManage = permissions.includes('zone:manage') || userRole === 'admin';
  const [activeSubView, setActiveSubView] = useState('map'); // 'map' | 'zones'

  const [zones, setZones] = useState(() => zonesCache.get(event._id)?.zones || []);
  const [loading, setLoading] = useState(() => !zonesCache.has(event._id));
  const [loadError, setLoadError] = useState(false);
  const [expandedHistory, setExpandedHistory] = useState({});

  // Modal / form state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingZone, setEditingZone] = useState(null);

  const [form, setForm] = useState({
    name: '',
    description: '',
    status: 'normal',
    capacity: 100,
    lat: null,
    lng: null,
  });

  const toggleHistory = (zoneId) => {
    setExpandedHistory((prev) => ({
      ...prev,
      [zoneId]: !prev[zoneId],
    }));
  };

  const fetchZones = async (force = false) => {
    const cached = zonesCache.get(event._id);
    if (!force && cached && Date.now() - cached.time < ZONES_CACHE_TTL) {
      setZones(cached.zones);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(false);
    try {
      const res = await api.get(`/zones?eventId=${event._id}`);
      if (res.data.success) {
        zonesCache.set(event._id, { zones: res.data.data, time: Date.now() });
        setZones(res.data.data);
      }
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchZones();
  }, [event._id]);

  const openCreateModal = () => {
    setEditingZone(null);
    setForm({
      name: '',
      description: '',
      status: 'normal',
      capacity: 100,
      lat: event.venue?.lat ?? null,
      lng: event.venue?.lng ?? null,
    });
    setIsModalOpen(true);
  };

  const handleSaveZone = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Zone name is required');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        status: form.status,
        capacity: form.capacity ? parseInt(form.capacity, 10) : undefined,
        coordinates: form.lat && form.lng ? { lat: Number(form.lat), lng: Number(form.lng) } : undefined,
      };

      if (editingZone) {
        await api.put(`/zones/${editingZone._id}?eventId=${event._id}`, payload);
        toast.success('Zone updated');
      } else {
        await api.post(`/zones?eventId=${event._id}`, payload);
        toast.success('Zone created');
      }

      setIsModalOpen(false);
      fetchZones(true);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save zone');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (zoneId, newStatus) => {
    if (!canManage) return;
    const reason = window.prompt(`Reason for updating status to "${newStatus}" (optional):`) || '';
    try {
      const res = await api.patch(`/zones/${zoneId}/status?eventId=${event._id}`, { status: newStatus, reason });
      toast.success(`Zone status updated to ${newStatus}`);
      if (res.data.data) {
        setZones((prev) => prev.map((z) => (z._id === zoneId ? res.data.data : z)));
      } else {
        fetchZones(true);
      }
    } catch {
      toast.error('Failed to update zone status');
    }
  };

  return (
    <div>
      {/* View Switcher Sub-tabs */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          marginBottom: '1.25rem',
          borderBottom: '1px solid #e2e8f0',
          paddingBottom: '0.5rem',
          flexWrap: 'wrap',
        }}
      >
        <button
          type="button"
          onClick={() => setActiveSubView('map')}
          style={{
            padding: '8px 16px',
            borderRadius: '8px',
            border: 'none',
            fontSize: '0.88rem',
            fontWeight: activeSubView === 'map' ? 700 : 500,
            background: activeSubView === 'map' ? '#2563eb' : '#f1f5f9',
            color: activeSubView === 'map' ? '#ffffff' : '#475569',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          🗺️ Interactive Campus Map & Walkway Editor
        </button>
        <button
          type="button"
          onClick={() => setActiveSubView('zones')}
          style={{
            padding: '8px 16px',
            borderRadius: '8px',
            border: 'none',
            fontSize: '0.88rem',
            fontWeight: activeSubView === 'zones' ? 700 : 500,
            background: activeSubView === 'zones' ? '#2563eb' : '#f1f5f9',
            color: activeSubView === 'zones' ? '#ffffff' : '#475569',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          🛡️ Campus Zones & Crowd Control ({zones.length})
        </button>
      </div>

      <div style={{ display: activeSubView === 'map' ? 'block' : 'none' }}>
        <MapEditor
          event={event}
          permissions={permissions}
          userRole={userRole}
          onMapPublished={onRefreshEvent}
        />
      </div>

      {activeSubView === 'zones' && (
        <>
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
                Venue & Campus Zones
              </h2>
              <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
                Manage campus areas, crowd control points, and live zone statuses.
              </p>
            </div>

            {canManage && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={openCreateModal}
              >
                ➕ Add Zone
              </button>
            )}
          </div>

      {/* Main Venue Display Card */}
      <div
        style={{
          background: 'var(--color-surface, #ffffff)',
          borderRadius: 'var(--radius-md, 12px)',
          border: '1px solid var(--color-border, #e2e8f0)',
          padding: '1.25rem',
          marginBottom: '1.5rem',
        }}
      >
        <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.5rem' }}>
          Main Venue Coordinates
        </h3>
        <p style={{ fontSize: '0.85rem', color: '#475569', marginBottom: '0.75rem' }}>
          📍 <strong>{typeof event.venue === 'object' ? event.venue?.name : event.venue || 'Venue TBD'}</strong>
          {event.venue?.address && ` — ${event.venue.address}`}
        </p>

        {event.venue?.lat && event.venue?.lng ? (
          <MapPicker
            lat={event.venue.lat}
            lng={event.venue.lng}
            disabled={true}
            label="Pinned Venue Location"
          />
        ) : (
          <div style={{ fontSize: '0.85rem', color: '#94a3b8', fontStyle: 'italic' }}>
            No GPS coordinates set for the main venue. Set them under the Details tab.
          </div>
        )}
      </div>

      {/* Zones List */}
      {loading ? (
        <SkeletonLoader count={3} type="row" />
      ) : loadError ? (
        <div style={{ textAlign: 'center', padding: '2rem', background: '#fef2f2', borderRadius: '8px', border: '1px solid #fecaca', marginBottom: '1.5rem' }}>
          <p style={{ color: '#b91c1c', marginBottom: '0.75rem', fontWeight: 600 }}>Unable to load campus zones.</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={fetchZones}>
            ↻ Retry
          </button>
        </div>
      ) : zones.length === 0 ? (
        <EmptyState
          icon="🗺️"
          title="No operational zones defined"
          description="Zones allow you to assign volunteers, monitor incidents, and manage crowd flow by area."
          action={
            canManage ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={openCreateModal}
              >
                Create First Zone
              </button>
            ) : null
          }
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1rem' }}>
          {zones.map((zone) => {
            const statusColors = {
              normal: { bg: '#dcfce7', text: '#15803d' },
              warning: { bg: '#fef3c7', text: '#b45309' },
              critical: { bg: '#fee2e2', text: '#b91c1c' },
              active: { bg: '#dcfce7', text: '#15803d' },
              busy: { bg: '#fef3c7', text: '#b45309' },
              evacuated: { bg: '#fee2e2', text: '#b91c1c' },
              closed: { bg: '#f1f5f9', text: '#64748b' },
            };
            const col = statusColors[zone.status] || statusColors.normal;
            const history = zone.statusHistory || [];
            const isHistoryOpen = !!expandedHistory[zone._id];

            return (
              <div
                key={zone._id}
                style={{
                  background: 'var(--color-surface, #ffffff)',
                  borderRadius: 'var(--radius-md, 12px)',
                  border: '1px solid var(--color-border, #e2e8f0)',
                  padding: '1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                      {zone.name}
                    </h3>
                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '9999px',
                        background: col.bg,
                        color: col.text,
                        textTransform: 'uppercase',
                      }}
                    >
                      {zone.status}
                    </span>
                  </div>

                  {zone.description && (
                    <p style={{ fontSize: '0.85rem', color: '#475569', marginBottom: '0.75rem', lineHeight: 1.4 }}>
                      {zone.description}
                    </p>
                  )}

                  <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    👥 Capacity: {zone.capacity || 'Unlimited'}
                  </div>

                  {/* Status History Section */}
                  <div style={{ marginTop: '0.75rem' }}>
                    <button
                      type="button"
                      onClick={() => toggleHistory(zone._id)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#3b82f6',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        padding: 0,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <span>{isHistoryOpen ? '▼ Hide' : '▶ Show'} Status History</span>
                      <span style={{ color: '#64748b', fontWeight: 400 }}>({history.length})</span>
                    </button>

                    {isHistoryOpen && (
                      <div
                        style={{
                          marginTop: '0.5rem',
                          background: '#f8fafc',
                          borderRadius: '6px',
                          padding: '0.5rem 0.75rem',
                          fontSize: '0.75rem',
                          maxHeight: '140px',
                          overflowY: 'auto',
                          border: '1px solid #e2e8f0',
                        }}
                      >
                        {history.length === 0 ? (
                          <div style={{ color: '#94a3b8', fontStyle: 'italic' }}>No status changes recorded</div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            {history.slice().reverse().map((h, i) => (
                              <div
                                key={i}
                                style={{
                                  borderBottom: i < history.length - 1 ? '1px solid #e2e8f0' : 'none',
                                  paddingBottom: '4px',
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <strong style={{ textTransform: 'capitalize', color: '#1e293b' }}>
                                    {h.status}
                                  </strong>
                                  <span style={{ color: '#94a3b8', fontSize: '0.7rem' }}>
                                    {h.timestamp ? new Date(h.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' }) : 'Initial'}
                                  </span>
                                </div>
                                {h.reason && (
                                  <div style={{ color: '#475569', marginTop: '2px' }}>
                                    {h.reason}
                                  </div>
                                )}
                                {h.changedBy && (
                                  <div style={{ color: '#64748b', fontSize: '0.7rem' }}>
                                    by {typeof h.changedBy === 'object' ? (h.changedBy.name || h.changedBy.email) : 'Staff'}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {canManage && (
                  <div style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid #f1f5f9', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>
                      Status:
                    </label>
                    <select
                      value={zone.status}
                      onChange={(e) => handleStatusChange(zone._id, e.target.value)}
                      style={{
                        padding: '4px 8px',
                        borderRadius: '4px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.8rem',
                        background: '#ffffff',
                      }}
                    >
                      <option value="normal">Normal</option>
                      <option value="warning">Warning</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Zone Modal */}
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
              maxWidth: '500px',
              width: '100%',
              padding: '1.5rem',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 35px -5px rgba(15, 23, 42, 0.1)',
            }}
          >
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '1rem', color: '#0f172a' }}>
              {editingZone ? 'Edit Zone' : 'Add Campus Zone'}
            </h3>

            <form onSubmit={handleSaveZone}>
              <FormField
                label="Zone Name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Zone A - Main Stage & Lawn"
              />

              <FormField
                label="Description"
                type="textarea"
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Brief landmark boundaries or instructions..."
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <FormField
                  label="Initial Status"
                  type="select"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  <option value="normal">Normal / Active</option>
                  <option value="warning">Warning / Busy</option>
                  <option value="critical">Critical / Closed</option>
                </FormField>

                <FormField
                  label="Estimated Capacity"
                  type="number"
                  value={form.capacity}
                  onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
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
                  {submitting ? 'Saving...' : 'Save Zone'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}

