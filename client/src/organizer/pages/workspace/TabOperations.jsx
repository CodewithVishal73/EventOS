import { useState, useEffect, useRef, useCallback } from 'react';
import api from '../../../lib/api';
import { useSocket } from '../../../context/SocketContext';
import { useToast } from '../../../context/ToastContext';
import EmptyState from '../../components/EmptyState';
import { zonesCache, ZONES_CACHE_TTL } from './TabVenueZones';

// Web Audio synthesizer for critical incident alert (no external mp3 file required)
function playCriticalAlertSound() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.35);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch (e) {
    // Audio autoplay blocked or unsupported
  }
}

export default function TabOperations({ event, permissions = [], userRole }) {
  const toast = useToast();
  const { socket, connected, joinOps, leaveOps } = useSocket();

  const [incidents, setIncidents] = useState([]);
  const [volunteers, setVolunteers] = useState([]);
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [zoneFilter, setZoneFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Selected incident for detail drawer & action modals
  const [selectedIncident, setSelectedIncident] = useState(null);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [isReassigning, setIsReassigning] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);
  const [targetOverrideStatus, setTargetOverrideStatus] = useState('');

  // Suggestions state
  const [suggestions, setSuggestions] = useState([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [selectedVolunteerId, setSelectedVolunteerId] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [actionReason, setActionReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Add Volunteer modal state
  const [addVolunteerModalOpen, setAddVolunteerModalOpen] = useState(false);
  const [newVolunteerForm, setNewVolunteerForm] = useState({
    email: '',
    name: '',
    zoneId: '',
    availability: 'available',
  });
  const [isAddingVolunteer, setIsAddingVolunteer] = useState(false);

  // Log Incident modal state
  const [logIncidentModalOpen, setLogIncidentModalOpen] = useState(false);
  const [newIncidentForm, setNewIncidentForm] = useState({
    title: '',
    type: 'medical',
    priority: 'medium',
    location: '',
    zone: '',
    description: '',
  });
  const [isLoggingIncident, setIsLoggingIncident] = useState(false);

  // Audio & visual alerts
  const [isMuted, setIsMuted] = useState(() => localStorage.getItem('eventos_ops_muted') === 'true');
  const [criticalBanner, setCriticalBanner] = useState(null);

  // Polling fallback ref
  const pollingTimerRef = useRef(null);

  const canAssign = permissions.includes('incident:assign') || ['admin', 'owner', 'manager', 'lead'].includes(userRole);
  const canManageZones = permissions.includes('zone:manage') || ['admin', 'owner', 'manager', 'lead'].includes(userRole);

  // 1. Initial Data Fetch
  const fetchData = useCallback(async () => {
    if (!event?._id) return;
    try {
      const cachedZones = zonesCache.get(event._id);
      const needZones = !cachedZones || Date.now() - cachedZones.time >= ZONES_CACHE_TTL;

      const [incRes, volRes, zoneRes] = await Promise.allSettled([
        api.get(`/incidents?eventId=${event._id}`),
        api.get(`/organizer/events/${event._id}/volunteers`),
        needZones ? api.get(`/zones?eventId=${event._id}`) : Promise.resolve({ data: { success: true, data: cachedZones.zones } }),
      ]);

      if (incRes.status === 'fulfilled') {
        setIncidents(incRes.value.data.data || []);
      }
      if (volRes.status === 'fulfilled') {
        setVolunteers(volRes.value.data.data || []);
      }
      if (zoneRes.status === 'fulfilled') {
        const fetched = zoneRes.value.data?.data || [];
        if (needZones) {
          zonesCache.set(event._id, { zones: fetched, time: Date.now() });
        }
        setZones(fetched);
      }
    } catch (err) {
      console.error('Failed to load operations data:', err);
    } finally {
      setLoading(false);
    }
  }, [event?._id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // 2. Real-time Ops Room & Fallback Polling
  useEffect(() => {
    if (!event?._id) return;

    if (connected) {
      joinOps(event._id);
      if (pollingTimerRef.current) {
        clearInterval(pollingTimerRef.current);
        pollingTimerRef.current = null;
      }
    } else {
      // Offline / disconnected: start 20s polling fallback
      pollingTimerRef.current = setInterval(() => {
        fetchData();
      }, 20000);
    }

    return () => {
      leaveOps(event._id);
      if (pollingTimerRef.current) {
        clearInterval(pollingTimerRef.current);
      }
    };
  }, [connected, event?._id, joinOps, leaveOps, fetchData]);

  // 3. Socket event listeners
  useEffect(() => {
    if (!socket) return;

    const handleIncidentNew = (newInc) => {
      if (String(newInc.event) !== String(event._id)) return;
      setIncidents((prev) => [newInc, ...prev.filter((i) => i._id !== newInc._id)]);

      // Critical Alert
      if (newInc.priority === 'critical') {
        setCriticalBanner(`🚨 CRITICAL INCIDENT REPORTED: ${newInc.title}`);
        if (!isMuted) {
          playCriticalAlertSound();
        }
      }
      toast.info(`New incident: ${newInc.title}`);
    };

    const handleIncidentUpdated = (updatedInc) => {
      if (String(updatedInc.event) !== String(event._id)) return;
      setIncidents((prev) => prev.map((i) => (i._id === updatedInc._id ? updatedInc : i)));
      setSelectedIncident((prev) => (prev?._id === updatedInc._id ? updatedInc : prev));
    };

    const handleVolunteerUpdated = (updatedVol) => {
      if (String(updatedVol.event) !== String(event._id)) return;
      setVolunteers((prev) =>
        prev.map((v) => (v._id === updatedVol._id ? { ...v, ...updatedVol } : v))
      );
    };

    const handleZoneUpdated = (updatedZone) => {
      if (String(updatedZone.event) !== String(event._id)) return;
      setZones((prev) => prev.map((z) => (z._id === updatedZone._id ? updatedZone : z)));
    };

    socket.on('incident:new', handleIncidentNew);
    socket.on('incident:updated', handleIncidentUpdated);
    socket.on('volunteer:updated', handleVolunteerUpdated);
    socket.on('zone:updated', handleZoneUpdated);

    return () => {
      socket.off('incident:new', handleIncidentNew);
      socket.off('incident:updated', handleIncidentUpdated);
      socket.off('volunteer:updated', handleVolunteerUpdated);
      socket.off('zone:updated', handleZoneUpdated);
    };
  }, [socket, event._id, isMuted, toast]);

  const toggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      localStorage.setItem('eventos_ops_muted', String(next));
      return next;
    });
  };

  // Fetch Suggestions when opening assign modal
  const openAssignModal = async (incident, isReassign = false) => {
    setSelectedIncident(incident);
    setIsReassigning(isReassign);
    setSelectedVolunteerId('');
    setAssignNote('');
    setActionReason('');
    setAssignModalOpen(true);
    setLoadingSuggestions(true);

    try {
      const res = await api.get(
        `/organizer/events/${event._id}/incidents/${incident._id}/suggestions`
      );
      const list = res.data.data || [];
      if (list.length > 0) {
        setSuggestions(list);
        const firstId = list[0].volunteer?._id || list[0]._id;
        setSelectedVolunteerId(firstId || '');
      } else {
        // Fallback to all event volunteers if ranking returns empty
        const fallback = volunteers.map((v) => ({
          volunteer: v,
          user: v.user,
          score: v.availability === 'available' ? 100 : 30,
          reason: v.availability === 'available' ? 'Available volunteer' : `Status: ${v.availability}`,
        }));
        setSuggestions(fallback);
        if (fallback.length > 0) {
          setSelectedVolunteerId(fallback[0].volunteer?._id || fallback[0]._id);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch suggestions, falling back to all volunteers:', err);
      const fallback = volunteers.map((v) => ({
        volunteer: v,
        user: v.user,
        score: v.availability === 'available' ? 100 : 30,
        reason: v.availability,
      }));
      setSuggestions(fallback);
      if (fallback.length > 0) {
        setSelectedVolunteerId(fallback[0].volunteer?._id || fallback[0]._id);
      }
    } finally {
      setLoadingSuggestions(false);
    }
  };

  // Perform Assignment or Reassignment
  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!selectedVolunteerId) {
      toast.error('Please select a volunteer');
      return;
    }

    const selectedEntry = suggestions.find(
      (s) => (s.volunteer?._id || s._id) === selectedVolunteerId
    );
    const isBusy = (selectedEntry?.volunteer?.availability || selectedEntry?.availability) !== 'available';

    if (isReassigning && !actionReason.trim()) {
      toast.error('A reason is required to reassign this incident');
      return;
    }

    if (isBusy && !actionReason.trim()) {
      toast.error('An override reason is required because the selected volunteer is busy or offline');
      return;
    }

    const targetUserId =
      selectedEntry?.user?._id ||
      selectedEntry?.volunteer?.user?._id ||
      selectedEntry?.volunteer?.user ||
      selectedVolunteerId;

    setIsSubmitting(true);
    try {
      const res = await api.patch(`/incidents/${selectedIncident._id}/assign`, {
        volunteerId: targetUserId,
        note: assignNote,
        reason: actionReason,
        override: isBusy,
        overrideReason: isBusy ? actionReason : undefined,
      });

      toast.success(isReassigning ? 'Incident reassigned successfully' : 'Volunteer assigned');
      setIncidents((prev) => prev.map((i) => (i._id === res.data.data._id ? res.data.data : i)));
      setSelectedIncident(res.data.data);
      setAssignModalOpen(false);
      fetchData(); // Refresh volunteers roster
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to assign volunteer');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Add Volunteer handler
  const handleAddVolunteerSubmit = async (e) => {
    e.preventDefault();
    if (!newVolunteerForm.email.trim()) {
      toast.error('Volunteer email is required');
      return;
    }

    setIsAddingVolunteer(true);
    try {
      const res = await api.post(`/organizer/events/${event._id}/volunteers`, {
        email: newVolunteerForm.email.trim(),
        name: newVolunteerForm.name.trim() || undefined,
        zoneId: newVolunteerForm.zoneId || undefined,
        availability: newVolunteerForm.availability,
      });

      toast.success(res.data.message || 'Volunteer added successfully');
      setAddVolunteerModalOpen(false);
      setNewVolunteerForm({
        email: '',
        name: '',
        zoneId: '',
        availability: 'available',
      });
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add volunteer');
    } finally {
      setIsAddingVolunteer(false);
    }
  };

  // Remove Volunteer handler
  const handleRemoveVolunteer = async (volunteerId, volunteerName) => {
    if (!window.confirm(`Are you sure you want to remove ${volunteerName || 'this volunteer'} from this event?`)) {
      return;
    }
    try {
      await api.delete(`/organizer/events/${event._id}/volunteers/${volunteerId}`);
      toast.success('Volunteer removed from event');
      setVolunteers((prev) => prev.filter((v) => v._id !== volunteerId));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to remove volunteer');
    }
  };

  // Log Incident handler
  const handleLogIncidentSubmit = async (e) => {
    e.preventDefault();
    if (!newIncidentForm.title.trim()) {
      toast.error('Incident title is required');
      return;
    }

    setIsLoggingIncident(true);
    try {
      const payload = {
        ...newIncidentForm,
        event: event._id,
        zone: newIncidentForm.zone && /^[a-f\d]{24}$/i.test(newIncidentForm.zone) ? newIncidentForm.zone : undefined,
      };
      if (!payload.zone) delete payload.zone;

      const res = await api.post('/incidents', payload);
      toast.success('Incident logged successfully');
      setLogIncidentModalOpen(false);
      setNewIncidentForm({
        title: '',
        type: 'medical',
        priority: 'medium',
        location: '',
        zone: '',
        description: '',
      });
      setIncidents((prev) => [res.data.data, ...prev]);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to log incident');
    } finally {
      setIsLoggingIncident(false);
    }
  };

  // Cancel Incident
  const handleCancelSubmit = async (e) => {
    e.preventDefault();
    if (!actionReason.trim()) {
      toast.error('A reason is required to cancel this incident');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.patch(`/incidents/${selectedIncident._id}/status`, {
        status: 'cancelled',
        overrideReason: actionReason,
        reason: actionReason,
      });

      toast.success('Incident cancelled');
      setIncidents((prev) => prev.map((i) => (i._id === res.data.data._id ? res.data.data : i)));
      setSelectedIncident(res.data.data);
      setCancelModalOpen(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to cancel incident');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Organizer Override Progression
  const handleOverrideSubmit = async (e) => {
    e.preventDefault();
    if (!actionReason.trim()) {
      toast.error('An explicit override reason is required');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.patch(`/incidents/${selectedIncident._id}/status`, {
        status: targetOverrideStatus,
        overrideReason: actionReason,
        note: actionReason,
      });

      toast.success(`Status updated to ${targetOverrideStatus}`);
      setIncidents((prev) => prev.map((i) => (i._id === res.data.data._id ? res.data.data : i)));
      setSelectedIncident(res.data.data);
      setOverrideModalOpen(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update status');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Change Zone Status
  const handleZoneStatusChange = async (zoneId, currentStatus) => {
    const nextStatus = currentStatus === 'normal' ? 'warning' : currentStatus === 'warning' ? 'critical' : 'normal';
    const reason = window.prompt(`Update zone status to "${nextStatus}"? Optional reason:`);
    if (reason === null) return;

    try {
      const res = await api.patch(`/zones/${zoneId}/status`, {
        status: nextStatus,
        reason: reason || `Updated by organizer (${userRole})`,
      });
      toast.success(`Zone status updated to ${nextStatus}`);
      setZones((prev) => prev.map((z) => (z._id === zoneId ? res.data.data : z)));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update zone status');
    }
  };

  // Filtered incidents
  const filteredIncidents = incidents.filter((inc) => {
    if (statusFilter !== 'all' && inc.status !== statusFilter) return false;
    if (priorityFilter !== 'all' && inc.priority !== priorityFilter) return false;
    if (zoneFilter !== 'all' && inc.zone?._id !== zoneFilter && inc.zone !== zoneFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = inc.title?.toLowerCase().includes(q);
      const matchLoc = inc.location?.toLowerCase().includes(q);
      const matchDesc = inc.description?.toLowerCase().includes(q);
      const matchAssignee = inc.assignedTo?.name?.toLowerCase().includes(q);
      if (!matchTitle && !matchLoc && !matchDesc && !matchAssignee) return false;
    }
    return true;
  });

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)')?.matches;

  return (
    <div className="ops-command-center">
      {/* Top Banner Alert for Critical Incidents */}
      {criticalBanner && (
        <div
          className={`critical-alert-banner ${prefersReducedMotion ? '' : 'pulse-anim'}`}
          style={{
            background: '#b91c1c',
            color: '#ffffff',
            padding: '12px 16px',
            borderRadius: '8px',
            marginBottom: '1rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontWeight: 700,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>⚠️</span>
            <span>{criticalBanner}</span>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            style={{ background: 'rgba(255,255,255,0.2)', color: '#fff', border: 'none' }}
            onClick={() => setCriticalBanner(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Control Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          background: '#ffffff',
          padding: '1rem',
          borderRadius: '8px',
          border: '1px solid #e2e8f0',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>🚨</span> Operations Command Center
          </h2>
          <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '2px' }}>
            Live incident triage, automated volunteer matching, and venue status telemetry
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {/* Socket Connection status */}
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.8rem',
              fontWeight: 600,
              padding: '4px 10px',
              borderRadius: '9999px',
              background: connected ? '#ecfdf5' : '#fff7ed',
              color: connected ? '#065f46' : '#9a3412',
              border: `1px solid ${connected ? '#a7f3d0' : '#fed7aa'}`,
            }}
          >
            <span
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background: connected ? '#10b981' : '#f97316',
              }}
            />
            {connected ? 'Live Ops Connected' : 'Polling (20s)'}
          </span>

          {/* Mute Audio Toggle */}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={toggleMute}
            title={isMuted ? 'Unmute Critical Siren' : 'Mute Critical Siren'}
          >
            {isMuted ? '🔇 Muted' : '🔔 Audio On'}
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={fetchData}
            title="Refresh Operations Board"
          >
            🔄 Refresh
          </button>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setLogIncidentModalOpen(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            🚨 Log Incident
          </button>
        </div>
      </div>

      {/* Zone Status Telemetry Bar */}
      {zones.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            overflowX: 'auto',
            padding: '10px 14px',
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            marginBottom: '1.25rem',
          }}
        >
          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>
            📍 Venue Zones:
          </span>
          {zones.map((zone) => {
            const isCrit = zone.status === 'critical';
            const isWarn = zone.status === 'warning';
            const bg = isCrit ? '#fee2e2' : isWarn ? '#fef3c7' : '#ecfdf5';
            const color = isCrit ? '#b91c1c' : isWarn ? '#b45309' : '#047857';
            const border = isCrit ? '#fca5a5' : isWarn ? '#fcd34d' : '#a7f3d0';

            return (
              <button
                key={zone._id}
                type="button"
                onClick={() => canManageZones && handleZoneStatusChange(zone._id, zone.status)}
                disabled={!canManageZones}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: bg,
                  color,
                  border: `1px solid ${border}`,
                  padding: '4px 10px',
                  borderRadius: '6px',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: canManageZones ? 'pointer' : 'default',
                  whiteSpace: 'nowrap',
                }}
                title={canManageZones ? 'Click to toggle status' : zone.name}
              >
                <span>{isCrit ? '🔴' : isWarn ? '🟡' : '🟢'}</span>
                <span>{zone.name}</span>
                <span style={{ textTransform: 'uppercase', fontSize: '0.65rem' }}>({zone.status})</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Main Grid: Left Roster & Filters, Center Incident Board */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 280px', gap: '1.25rem' }}>
        {/* Left / Main Column: Filters & Incident Cards */}
        <div>
          {/* Filters Bar */}
          <div
            style={{
              display: 'flex',
              gap: '8px',
              flexWrap: 'wrap',
              marginBottom: '1rem',
              alignItems: 'center',
            }}
          >
            <input
              type="text"
              placeholder="Search incidents, places, volunteers..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              style={{ flex: '1 1 200px', fontSize: '0.85rem', padding: '6px 12px' }}
            />

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="form-input"
              style={{ width: 'auto', fontSize: '0.85rem', padding: '6px 10px' }}
            >
              <option value="all">All Statuses</option>
              <option value="reported">Reported</option>
              <option value="assigned">Assigned</option>
              <option value="accepted">Accepted</option>
              <option value="on-the-way">On the way</option>
              <option value="arrived">Arrived</option>
              <option value="resolved">Resolved</option>
              <option value="cancelled">Cancelled</option>
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="form-input"
              style={{ width: 'auto', fontSize: '0.85rem', padding: '6px 10px' }}
            >
              <option value="all">All Priorities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            {zones.length > 0 && (
              <select
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value)}
                className="form-input"
                style={{ width: 'auto', fontSize: '0.85rem', padding: '6px 10px' }}
              >
                <option value="all">All Zones</option>
                {zones.map((z) => (
                  <option key={z._id} value={z._id}>
                    {z.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Incident Table / List */}
          {loading ? (
            <div style={{ padding: '3rem', textAlign: 'center' }}>
              <div className="spinner spinner-lg" />
            </div>
          ) : filteredIncidents.length === 0 ? (
            <EmptyState
              icon="✅"
              title="No Incidents Found"
              description={
                incidents.length === 0
                  ? 'All clear! No incidents have been reported for this event yet.'
                  : 'No incidents match your current filter parameters.'
              }
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {filteredIncidents.map((inc) => {
                const isSelected = selectedIncident?._id === inc._id;
                const isCrit = inc.priority === 'critical';
                const isHigh = inc.priority === 'high';
                const prioColor = isCrit ? '#dc2626' : isHigh ? '#ea580c' : '#2563eb';
                const prioBg = isCrit ? '#fef2f2' : isHigh ? '#fff7ed' : '#eff6ff';

                return (
                  <div
                    key={inc._id}
                    onClick={() => setSelectedIncident(inc)}
                    style={{
                      background: '#ffffff',
                      border: isSelected ? '2px solid #3b82f6' : '1px solid #e2e8f0',
                      borderLeft: `5px solid ${prioColor}`,
                      borderRadius: '8px',
                      padding: '12px 16px',
                      cursor: 'pointer',
                      boxShadow: isSelected ? '0 4px 12px rgba(59, 130, 246, 0.15)' : '0 1px 3px rgba(0,0,0,0.02)',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 800,
                              textTransform: 'uppercase',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              background: prioBg,
                              color: prioColor,
                            }}
                          >
                            {inc.priority}
                          </span>

                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              textTransform: 'capitalize',
                              padding: '2px 8px',
                              borderRadius: '9999px',
                              background:
                                inc.status === 'resolved'
                                  ? '#ecfdf5'
                                  : inc.status === 'cancelled'
                                  ? '#f1f5f9'
                                  : '#fef3c7',
                              color:
                                inc.status === 'resolved'
                                  ? '#047857'
                                  : inc.status === 'cancelled'
                                  ? '#475569'
                                  : '#b45309',
                            }}
                          >
                            {inc.status}
                          </span>

                          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            {inc.type} • {new Date(inc.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>

                        <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '6px 0 2px', color: '#0f172a' }}>
                          {inc.title}
                        </h3>

                        <div style={{ fontSize: '0.85rem', color: '#475569' }}>
                          📍 {inc.location || inc.zone?.name || 'Venue location'}
                        </div>
                      </div>

                      <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {inc.assignedTo ? (
                          <div style={{ fontSize: '0.8rem', color: '#059669', fontWeight: 600 }}>
                            👤 {inc.assignedTo.name}
                          </div>
                        ) : (
                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              color: '#dc2626',
                              background: '#fee2e2',
                              padding: '2px 8px',
                              borderRadius: '4px',
                            }}
                          >
                            Unassigned
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Live Volunteer Roster */}
        <div>
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              padding: '1rem',
              position: 'sticky',
              top: '80px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>👥 Volunteers</span>
                <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 400 }}>
                  ({volunteers.length})
                </span>
              </h3>
              <button
                type="button"
                className="btn btn-outline btn-xs"
                onClick={() => setAddVolunteerModalOpen(true)}
                style={{ padding: '3px 8px', fontSize: '0.75rem', borderRadius: '4px' }}
                title="Add a volunteer to this event"
              >
                ➕ Add
              </button>
            </div>

            {volunteers.length === 0 ? (
              <div style={{ fontSize: '0.8rem', color: '#94a3b8', textAlign: 'center', padding: '1.5rem 0' }}>
                <div>No registered volunteers for this event.</div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setAddVolunteerModalOpen(true)}
                  style={{ marginTop: '10px', fontSize: '0.75rem' }}
                >
                  ➕ Add Volunteer
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '500px', overflowY: 'auto' }}>
                {volunteers.map((vol) => {
                  const isAvail = vol.availability === 'available';
                  const isBusy = vol.availability === 'busy';
                  const dotColor = isAvail ? '#10b981' : isBusy ? '#f59e0b' : '#94a3b8';

                  return (
                    <div
                      key={vol._id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '6px 8px',
                        borderRadius: '6px',
                        background: '#f8fafc',
                        border: '1px solid #f1f5f9',
                        fontSize: '0.8rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, flex: 1 }}>
                        <span
                          style={{
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            background: dotColor,
                            flexShrink: 0,
                          }}
                          title={`Availability: ${vol.availability}`}
                        />
                        <div style={{ minWidth: 0, overflow: 'hidden' }}>
                          <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {vol.user?.name || 'Volunteer'}
                          </div>
                          <div style={{ fontSize: '0.7rem', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {vol.user?.email || ''}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, marginLeft: '8px' }}>
                        <div style={{ fontSize: '0.7rem', color: '#64748b', textAlign: 'right' }}>
                          {vol.zone?.name || 'Floating'}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveVolunteer(vol._id, vol.user?.name)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#94a3b8',
                            cursor: 'pointer',
                            fontSize: '0.85rem',
                            padding: '2px 4px',
                            borderRadius: '3px',
                            lineHeight: 1,
                          }}
                          onMouseEnter={(e) => (e.target.style.color = '#ef4444')}
                          onMouseLeave={(e) => (e.target.style.color = '#94a3b8')}
                          title="Remove volunteer from event"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Incident Detail Drawer / Panel */}
      {selectedIncident && (
        <div
          className="incident-detail-overlay"
          style={{
            position: 'fixed',
            top: 0,
            right: 0,
            bottom: 0,
            width: '100%',
            maxWidth: '540px',
            background: '#ffffff',
            boxShadow: '-4px 0 24px rgba(0,0,0,0.15)',
            zIndex: 1000,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {/* Drawer Header */}
          <div
            style={{
              padding: '1.25rem',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  padding: '2px 8px',
                  borderRadius: '4px',
                  background: selectedIncident.priority === 'critical' ? '#fee2e2' : '#eff6ff',
                  color: selectedIncident.priority === 'critical' ? '#dc2626' : '#2563eb',
                }}
              >
                {selectedIncident.priority} Priority
              </span>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 800, margin: '6px 0 0', color: '#0f172a' }}>
                {selectedIncident.title}
              </h2>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSelectedIncident(null)}
              style={{ fontSize: '1.2rem', padding: '4px 8px' }}
            >
              ✕
            </button>
          </div>

          {/* Drawer Body */}
          <div style={{ padding: '1.25rem', flex: 1, overflowY: 'auto' }}>
            {/* Status & Quick Actions Bar */}
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                padding: '12px',
                borderRadius: '8px',
                marginBottom: '1rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Current Status</span>
                <span
                  style={{
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    color: '#1d4ed8',
                  }}
                >
                  {selectedIncident.status}
                </span>
              </div>

              {/* Action Buttons */}
              {canAssign && (
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {selectedIncident.status === 'reported' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => openAssignModal(selectedIncident, false)}
                    >
                      🎯 Dispatch Volunteer
                    </button>
                  )}

                  {selectedIncident.status === 'assigned' && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => openAssignModal(selectedIncident, true)}
                    >
                      🔄 Reassign Volunteer
                    </button>
                  )}

                  {['reported', 'assigned', 'accepted'].includes(selectedIncident.status) && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ color: '#dc2626' }}
                      onClick={() => {
                        setActionReason('');
                        setCancelModalOpen(true);
                      }}
                    >
                      🚫 Cancel Incident
                    </button>
                  )}

                  {['assigned', 'accepted', 'on-the-way', 'arrived'].includes(selectedIncident.status) && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        const allowed = {
                          assigned: 'accepted',
                          accepted: 'on-the-way',
                          'on-the-way': 'arrived',
                          arrived: 'resolved',
                        };
                        setTargetOverrideStatus(allowed[selectedIncident.status]);
                        setActionReason('');
                        setOverrideModalOpen(true);
                      }}
                    >
                      ⚡ Override Progression
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Description & Location */}
            <div style={{ marginBottom: '1.25rem' }}>
              <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>Description</h4>
              <p style={{ fontSize: '0.9rem', color: '#1e293b', margin: 0 }}>
                {selectedIncident.description || 'No description provided.'}
              </p>
            </div>

            <div style={{ marginBottom: '1.25rem' }}>
              <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>Location</h4>
              <p style={{ fontSize: '0.9rem', color: '#1e293b', margin: 0 }}>
                📍 {selectedIncident.location || 'Not specified'}
                {selectedIncident.zone?.name ? ` (${selectedIncident.zone.name})` : ''}
              </p>
              {selectedIncident.coordinates?.lat && (
                <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
                  Coordinates: {selectedIncident.coordinates.lat.toFixed(5)}, {selectedIncident.coordinates.lng.toFixed(5)}
                </div>
              )}
            </div>

            {/* Personnel: Reporter & Assignee */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '1.25rem' }}>
              <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '6px' }}>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Reported By</div>
                <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                  {selectedIncident.reportedBy?.name || 'Anonymous'}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                  {selectedIncident.reportedBy?.email}
                </div>
              </div>

              <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '6px' }}>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Assigned Volunteer</div>
                <div style={{ fontWeight: 600, fontSize: '0.85rem', color: selectedIncident.assignedTo ? '#059669' : '#dc2626' }}>
                  {selectedIncident.assignedTo?.name || 'None Assigned'}
                </div>
                {selectedIncident.assignedTo?.phone && (
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    📞 {selectedIncident.assignedTo.phone}
                  </div>
                )}
              </div>
            </div>

            {/* Timeline */}
            <div>
              <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: '#475569', marginBottom: '8px' }}>
                Audit Timeline ({selectedIncident.timeline?.length || 0})
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {(selectedIncident.timeline || []).map((entry, idx) => (
                  <div
                    key={idx}
                    style={{
                      borderLeft: '2px solid #cbd5e1',
                      paddingLeft: '12px',
                      position: 'relative',
                    }}
                  >
                    <div
                      style={{
                        position: 'absolute',
                        left: '-5px',
                        top: '4px',
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        background: '#3b82f6',
                      }}
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                      <strong style={{ textTransform: 'capitalize' }}>{entry.status}</strong>
                      <span style={{ color: '#94a3b8' }}>
                        {new Date(entry.at || entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    {entry.note && (
                      <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '2px' }}>
                        {entry.note}
                      </div>
                    )}
                    {entry.override && (
                      <div style={{ fontSize: '0.75rem', color: '#b45309', fontWeight: 600, marginTop: '2px' }}>
                        ⚡ Organizer Override: {entry.reason}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Assignment Modal (with automated suggestion engine) */}
      {assignModalOpen && (
        <div className="modal-backdrop" style={{ zIndex: 1100 }}>
          <div className="modal-content" style={{ maxWidth: '520px' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: '0 0 12px' }}>
              {isReassigning ? '🔄 Reassign Incident' : '🎯 Dispatch Volunteer'}
            </h3>

            {loadingSuggestions ? (
              <div style={{ padding: '2rem', textAlign: 'center' }}>
                <div className="spinner spinner-sm" />
                <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '8px' }}>
                  Ranking volunteers by zone and availability...
                </div>
              </div>
            ) : (
              <form onSubmit={handleAssignSubmit}>
                <div style={{ marginBottom: '1rem' }}>
                  <label className="form-label">Recommended Volunteers</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '240px', overflowY: 'auto' }}>
                    {suggestions.length === 0 ? (
                      <div style={{ textAlign: 'center', padding: '1.5rem', color: '#64748b' }}>
                        <p style={{ margin: '0 0 10px', fontSize: '0.85rem' }}>No volunteers currently available for this event.</p>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            setAssignModalOpen(false);
                            setAddVolunteerModalOpen(true);
                          }}
                        >
                          ➕ Add New Volunteer
                        </button>
                      </div>
                    ) : (
                      suggestions.map((sug) => {
                        const volId = sug.volunteer?._id || sug._id;
                        const isSelected = selectedVolunteerId === volId;
                        const isAvail = (sug.volunteer?.availability || sug.availability) === 'available';

                        return (
                          <div
                            key={volId}
                            onClick={() => setSelectedVolunteerId(volId)}
                            style={{
                              padding: '10px 12px',
                              borderRadius: '6px',
                              border: isSelected ? '2px solid #2563eb' : '1px solid #e2e8f0',
                              background: isSelected ? '#eff6ff' : '#ffffff',
                              cursor: 'pointer',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                            }}
                          >
                            <div>
                              <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                                {sug.user?.name || sug.volunteer?.user?.name || 'Volunteer'}
                              </div>
                              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                💡 {sug.reason || 'Match candidate'}
                              </div>
                            </div>

                            <div style={{ textAlign: 'right' }}>
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  textTransform: 'capitalize',
                                  padding: '2px 8px',
                                  borderRadius: '9999px',
                                  background: isAvail ? '#ecfdf5' : '#fee2e2',
                                  color: isAvail ? '#047857' : '#dc2626',
                                }}
                              >
                                {sug.volunteer?.availability || sug.availability || 'offline'}
                              </span>
                              {sug.score !== undefined && (
                                <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                                  Score: {sug.score}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {isReassigning && (
                  <div style={{ marginBottom: '1rem' }}>
                    <label className="form-label">
                      Reassignment Reason <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Previous volunteer stuck in crowd"
                      value={actionReason}
                      onChange={(e) => setActionReason(e.target.value)}
                      required
                    />
                  </div>
                )}

                {/* If selected volunteer is busy or offline, require override reason */}
                {(() => {
                  const entry = suggestions.find((s) => (s.volunteer?._id || s._id) === selectedVolunteerId);
                  const isBusy = entry && (entry.volunteer?.availability || entry.availability) !== 'available';
                  if (isBusy) {
                    const statusStr = entry.volunteer?.availability || entry.availability;
                    return (
                      <div
                        style={{
                          marginBottom: '1rem',
                          background: '#fff7ed',
                          border: '1px solid #fed7aa',
                          padding: '10px',
                          borderRadius: '6px',
                        }}
                      >
                        <div style={{ fontSize: '0.8rem', color: '#9a3412', fontWeight: 600, marginBottom: '6px' }}>
                          ⚠️ Volunteer is currently {statusStr}. An override reason is required:
                        </div>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Reason to assign busy/offline volunteer"
                          value={actionReason}
                          onChange={(e) => setActionReason(e.target.value)}
                          required
                        />
                      </div>
                    );
                  }
                  return null;
                })()}

                <div style={{ marginBottom: '1.25rem' }}>
                  <label className="form-label">Dispatcher Note (Optional)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Instructions for volunteer..."
                    value={assignNote}
                    onChange={(e) => setAssignNote(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setAssignModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={isSubmitting || !selectedVolunteerId}
                  >
                    {isSubmitting ? 'Dispatching...' : 'Confirm Assignment'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Cancel Modal */}
      {cancelModalOpen && (
        <div className="modal-backdrop" style={{ zIndex: 1100 }}>
          <div className="modal-content" style={{ maxWidth: '440px' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 10px', color: '#dc2626' }}>
              🚫 Cancel Incident
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
              Cancelling this incident will mark it cancelled and release any assigned volunteer back to available.
            </p>
            <form onSubmit={handleCancelSubmit}>
              <div style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">
                  Cancellation Reason <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <textarea
                  className="form-input"
                  rows={3}
                  placeholder="e.g. False alarm reported by attendee"
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setCancelModalOpen(false)}
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="btn btn-danger btn-sm"
                  disabled={isSubmitting || !actionReason.trim()}
                >
                  {isSubmitting ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Organizer Override Modal */}
      {overrideModalOpen && (
        <div className="modal-backdrop" style={{ zIndex: 1100 }}>
          <div className="modal-content" style={{ maxWidth: '440px' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 10px' }}>
              ⚡ Override Progression to: {targetOverrideStatus}
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
              As an organizer, you may override the volunteer status progression. Your name and explicit reason will be recorded in the audit timeline.
            </p>
            <form onSubmit={handleOverrideSubmit}>
              <div style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">
                  Explicit Reason for Override <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <textarea
                  className="form-input"
                  rows={3}
                  placeholder="e.g. Confirmed verbal check-in via radio"
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setOverrideModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={isSubmitting || !actionReason.trim()}
                >
                  {isSubmitting ? 'Saving...' : 'Apply Override'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Volunteer Modal */}
      {addVolunteerModalOpen && (
        <div className="modal-backdrop" style={{ zIndex: 1100 }}>
          <div className="modal-content" style={{ maxWidth: '440px' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: '0 0 12px' }}>
              ➕ Enroll Event Volunteer
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
              Add a volunteer to this event. If they don't have an account yet, one will be created automatically.
            </p>
            <form onSubmit={handleAddVolunteerSubmit}>
              <div style={{ marginBottom: '1rem' }}>
                <label className="form-label">
                  Volunteer Email <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <input
                  type="email"
                  className="form-input"
                  placeholder="volunteer@example.com"
                  value={newVolunteerForm.email}
                  onChange={(e) => setNewVolunteerForm((prev) => ({ ...prev, email: e.target.value }))}
                  required
                />
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label className="form-label">Volunteer Full Name</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Rahul Sharma"
                  value={newVolunteerForm.name}
                  onChange={(e) => setNewVolunteerForm((prev) => ({ ...prev, name: e.target.value }))}
                />
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label className="form-label">Assigned Zone</label>
                <select
                  className="form-input"
                  value={newVolunteerForm.zoneId}
                  onChange={(e) => setNewVolunteerForm((prev) => ({ ...prev, zoneId: e.target.value }))}
                >
                  <option value="">Floating / Unassigned</option>
                  {zones.map((z) => (
                    <option key={z._id} value={z._id}>
                      {z.name} ({z.status})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">Initial Availability</label>
                <select
                  className="form-input"
                  value={newVolunteerForm.availability}
                  onChange={(e) => setNewVolunteerForm((prev) => ({ ...prev, availability: e.target.value }))}
                >
                  <option value="available">🟢 Available</option>
                  <option value="busy">🟡 Busy</option>
                  <option value="offline">⚪ Offline</option>
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setAddVolunteerModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={isAddingVolunteer || !newVolunteerForm.email.trim()}
                >
                  {isAddingVolunteer ? 'Adding...' : 'Enroll Volunteer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Log Incident Modal */}
      {logIncidentModalOpen && (
        <div className="modal-backdrop" style={{ zIndex: 1100 }}>
          <div className="modal-content" style={{ maxWidth: '480px' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: '0 0 12px' }}>
              🚨 Log New Incident
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
              Dispatchers and ops coordinators can log on-ground incidents directly into the Command Center.
            </p>
            <form onSubmit={handleLogIncidentSubmit}>
              <div style={{ marginBottom: '1rem' }}>
                <label className="form-label">
                  Incident Title <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Water leak near Stage 2"
                  value={newIncidentForm.title}
                  onChange={(e) => setNewIncidentForm((prev) => ({ ...prev, title: e.target.value }))}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '1rem' }}>
                <div>
                  <label className="form-label">Type</label>
                  <select
                    className="form-input"
                    value={newIncidentForm.type}
                    onChange={(e) => setNewIncidentForm((prev) => ({ ...prev, type: e.target.value }))}
                  >
                    <option value="medical">🏥 Medical</option>
                    <option value="crowd">👥 Crowd Control</option>
                    <option value="access">🚪 Access Control</option>
                    <option value="infrastructure">🔧 Infrastructure</option>
                    <option value="lost-found">🔍 Lost & Found</option>
                    <option value="fire">🔥 Fire Hazard</option>
                    <option value="security">🛡️ Security</option>
                    <option value="other">📌 Other</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Priority</label>
                  <select
                    className="form-input"
                    value={newIncidentForm.priority}
                    onChange={(e) => setNewIncidentForm((prev) => ({ ...prev, priority: e.target.value }))}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">🚨 Critical</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '1rem' }}>
                <div>
                  <label className="form-label">Location / Gate</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Gate 3"
                    value={newIncidentForm.location}
                    onChange={(e) => setNewIncidentForm((prev) => ({ ...prev, location: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label">Venue Zone</label>
                  <select
                    className="form-input"
                    value={newIncidentForm.zone}
                    onChange={(e) => setNewIncidentForm((prev) => ({ ...prev, zone: e.target.value }))}
                  >
                    <option value="">Unassigned Zone</option>
                    {zones.map((z) => (
                      <option key={z._id} value={z._id}>
                        {z.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">Description (Optional)</label>
                <textarea
                  className="form-input"
                  rows={2}
                  placeholder="Details, caller info, or severity notes..."
                  value={newIncidentForm.description}
                  onChange={(e) => setNewIncidentForm((prev) => ({ ...prev, description: e.target.value }))}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setLogIncidentModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={isLoggingIncident || !newIncidentForm.title.trim()}
                >
                  {isLoggingIncident ? 'Logging...' : '🚨 Log Incident'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <style>{`
        @keyframes alertPulse {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.01); opacity: 0.95; }
        }
        .pulse-anim {
          animation: alertPulse 1.5s infinite;
        }
      `}</style>
    </div>
  );
}
