import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import api from '../../lib/api';
import {
  getEventPack,
  getLocalAgendaItems,
  removeLocalAgendaItem,
} from '../../lib/db';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useToast } from '../../context/ToastContext';
import SkeletonLoader from '../../organizer/components/SkeletonLoader';
import EmptyState from '../../organizer/components/EmptyState';
import {
  buildGraph,
  findRoute,
  routeMultiStop,
} from '@shared/routing/index.js';

export default function MyDayPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isOnline = useOnlineStatus();
  const toast = useToast();

  const [event, setEvent] = useState(null);
  const [subEvents, setSubEvents] = useState([]);
  const [places, setPlaces] = useState([]);
  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);
  const [savedSubEventIds, setSavedSubEventIds] = useState(new Set());
  const [packMeta, setPackMeta] = useState(null);
  const [loading, setLoading] = useState(true);

  // Load event, schedule, map data, and user's saved agenda
  const loadAgendaData = useCallback(async () => {
    setLoading(true);
    let eventData = null;
    let subEventList = [];
    let placeList = [];
    let nodeList = [];
    let edgeList = [];
    let agendaIds = new Set();
    let meta = null;

    // 1. Read offline pack & IDB agenda
    try {
      const [cachedPack, localAgenda] = await Promise.all([
        getEventPack(id),
        getLocalAgendaItems(id),
      ]);

      if (cachedPack?.event) {
        eventData = cachedPack.event;
        subEventList = cachedPack.subEvents || [];
        if (cachedPack.map) {
          placeList = cachedPack.map.places || [];
          nodeList = cachedPack.map.nodes || [];
          edgeList = cachedPack.map.edges || [];
        }
        if (cachedPack.agenda) {
          cachedPack.agenda.forEach((subId) => agendaIds.add(String(subId)));
        }
        meta = {
          version: cachedPack.manifest?.version || cachedPack.packVersion || 1,
          updatedAt: cachedPack.manifest?.generatedAt || cachedPack.updatedAt || new Date().toISOString(),
        };
      }

      if (Array.isArray(localAgenda)) {
        localAgenda.forEach((item) => agendaIds.add(String(item.subEventId || item._id)));
      }
    } catch {
      // IDB error handled
    }

    // 2. Fetch fresh online data if available
    if (isOnline) {
      try {
        const [eventRes, subRes, mapRes, agendaRes] = await Promise.all([
          api.get(`/events/${id}`),
          api.get(`/events/${id}/sub-events`).catch(() => ({ data: { data: [] } })),
          api.get(`/events/${id}/map`).catch(() => ({ data: { data: {} } })),
          api.get(`/me/events/${id}/agenda`).catch(() => ({ data: { data: [] } })),
        ]);

        if (eventRes.data.success) {
          eventData = eventRes.data.data;
          subEventList = subRes.data.data || [];
          const mData = mapRes.data.data || {};
          placeList = mData.places || placeList;
          nodeList = mData.nodes || nodeList;
          edgeList = mData.edges || edgeList;

          if (agendaRes.data.success && Array.isArray(agendaRes.data.data)) {
            agendaRes.data.data.forEach((item) => {
              const subId = item.subEvent?._id || item.subEvent || item;
              if (subId) agendaIds.add(String(subId));
            });
          }
        }
      } catch {
        // Fall back to offline data
      }
    }

    setEvent(eventData);
    setSubEvents(subEventList);
    setPlaces(placeList);
    setNodes(nodeList);
    setEdges(edgeList);
    setSavedSubEventIds(agendaIds);
    setPackMeta(meta);
    setLoading(false);
  }, [id, isOnline]);

  useEffect(() => {
    loadAgendaData();
  }, [loadAgendaData]);

  // Remove session from agenda
  const handleRemoveItem = async (subId) => {
    try {
      await removeLocalAgendaItem(id, subId);
      setSavedSubEventIds((prev) => {
        const updated = new Set(prev);
        updated.delete(String(subId));
        return updated;
      });

      if (isOnline) {
        api.delete(`/me/events/${id}/agenda/${subId}`).catch(() => {});
      }
      toast.info('Session removed from My Day');
    } catch {
      toast.error('Failed to remove session');
    }
  };

  // Build routing graph for walking times
  const graph = useMemo(() => {
    if (!places.length && !nodes.length) return null;
    return buildGraph({ places, nodes, edges });
  }, [places, nodes, edges]);

  // Helper: map a subEvent to its Place object
  const getSubEventPlace = useCallback(
    (sub) => {
      if (sub.place) {
        const placeId = typeof sub.place === 'object' ? sub.place._id : sub.place;
        const found = places.find((p) => p._id === placeId);
        if (found) return found;
      }
      if (sub.venueName) {
        const found = places.find((p) => p.name.toLowerCase() === sub.venueName.toLowerCase());
        if (found) return found;
      }
      return null;
    },
    [places]
  );

  // Saved sub-events sorted chronologically
  const agendaSessions = useMemo(() => {
    return subEvents
      .filter((s) => savedSubEventIds.has(String(s._id)))
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [subEvents, savedSubEventIds]);

  const now = new Date();

  // Detect Next Up session
  const nextUpSession = useMemo(() => {
    return agendaSessions.find((s) => new Date(s.endTime || s.startTime) > now) || null;
  }, [agendaSessions, now]);

  // Next up place and walking time
  const nextUpPlace = useMemo(() => {
    return nextUpSession ? getSubEventPlace(nextUpSession) : null;
  }, [nextUpSession, getSubEventPlace]);

  // Estimated walking time (assumes starting from campus entrance/gate if no live GPS)
  const walkingTimeToNext = useMemo(() => {
    if (!graph || !nextUpPlace) return null;
    // Find gate or first place as default entrance
    const gatePlace = places.find((p) => p.category === 'gate') || places[0];
    if (!gatePlace || gatePlace._id === nextUpPlace._id) return { durationSeconds: 0 };
    return findRoute(graph, gatePlace, nextUpPlace, { profile: 'default' });
  }, [graph, nextUpPlace, places]);

  // Leave by calculation
  const leaveByTime = useMemo(() => {
    if (!nextUpSession || !walkingTimeToNext?.durationSeconds) return null;
    const sessionStartMs = new Date(nextUpSession.startTime).getTime();
    const leaveByMs = sessionStartMs - (walkingTimeToNext.durationSeconds + 120) * 1000; // 2 min buffer
    const leaveDate = new Date(leaveByMs);
    return leaveDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }, [nextUpSession, walkingTimeToNext]);

  // Overlap and Tight-transition calculations
  const sessionTransitions = useMemo(() => {
    const list = [];
    for (let i = 0; i < agendaSessions.length; i++) {
      const current = agendaSessions[i];
      const next = agendaSessions[i + 1] || null;

      let hasOverlap = false;
      let overlappingSessionTitle = null;
      let isTightTransition = false;
      let gapMinutes = 0;
      let walkingMinutes = 0;

      if (next) {
        const curEnd = new Date(current.endTime || current.startTime).getTime();
        const nextStart = new Date(next.startTime).getTime();
        gapMinutes = Math.round((nextStart - curEnd) / 60000);

        if (curEnd > nextStart) {
          hasOverlap = true;
          overlappingSessionTitle = next.title;
        } else if (graph) {
          const placeA = getSubEventPlace(current);
          const placeB = getSubEventPlace(next);
          if (placeA && placeB && placeA._id !== placeB._id) {
            const leg = findRoute(graph, placeA, placeB, { profile: 'default' });
            if (leg.ok) {
              walkingMinutes = Math.ceil((leg.durationSeconds || 0) / 60);
              if (walkingMinutes > gapMinutes) {
                isTightTransition = true;
              }
            }
          }
        }
      }

      list.push({
        session: current,
        hasOverlap,
        overlappingSessionTitle,
        isTightTransition,
        gapMinutes,
        walkingMinutes,
      });
    }
    return list;
  }, [agendaSessions, graph, getSubEventPlace]);

  // Multi-stop Day Overview Route
  const dayRouteSummary = useMemo(() => {
    if (!graph || agendaSessions.length < 2) return null;
    const stops = [];
    for (const s of agendaSessions) {
      const p = getSubEventPlace(s);
      if (p) stops.push(p);
    }
    if (stops.length < 2) return null;
    const multi = routeMultiStop(graph, stops);
    return {
      distanceMeters: multi.totalDistanceMeters,
      durationMinutes: Math.round(multi.totalDurationSeconds / 60),
      stopsCount: stops.length,
    };
  }, [graph, agendaSessions, getSubEventPlace]);

  if (loading) {
    return (
      <div style={{ maxWidth: '900px', margin: '2rem auto', padding: '0 1rem' }}>
        <SkeletonLoader count={4} type="card" />
      </div>
    );
  }

  if (!event) {
    return (
      <div style={{ maxWidth: '600px', margin: '4rem auto', padding: '0 1rem' }}>
        <EmptyState
          icon="🗓️"
          title="Event Not Found"
          description="Could not load itinerary for this event."
          action={<Link to="/events" className="btn btn-primary btn-sm">Discover Events</Link>}
        />
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: '1.25rem 1rem 4rem' }}>
      {/* Top Breadcrumb & Header */}
      <div style={{ marginBottom: '1.5rem' }}>
        <Link to={`/events/${id}/schedule`} style={{ fontSize: '0.85rem', color: '#2563eb', fontWeight: 600 }}>
          ← Back to Full Schedule
        </Link>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginTop: '4px' }}>
          <div>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0f172a' }}>
              ⭐ My Day at {event.name}
            </h1>
            <p style={{ fontSize: '0.88rem', color: '#64748b' }}>
              Personalized agenda, walking time calculations, and transition alerts.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {!isOnline && packMeta && (
              <span style={{ fontSize: '0.75rem', background: '#fef3c7', color: '#92400e', padding: '4px 8px', borderRadius: '6px', fontWeight: 600 }}>
                ⚡ Offline Pack v{packMeta.version}
              </span>
            )}
            <Link to={`/events/${id}/map`} className="btn btn-secondary btn-sm">
              🗺️ Open Map
            </Link>
          </div>
        </div>
      </div>

      {/* Empty State when no sessions saved */}
      {agendaSessions.length === 0 ? (
        <div
          style={{
            background: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #e2e8f0',
            padding: '3rem 1.5rem',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: '3rem', marginBottom: '8px' }}>🗓️</div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', marginBottom: '6px' }}>
            Your Agenda is Empty
          </h2>
          <p style={{ fontSize: '0.9rem', color: '#64748b', maxWidth: '440px', margin: '0 auto 1.5rem' }}>
            Browse sessions in the event schedule and tap <strong>"Save to My Day"</strong> to build your itinerary with walking times and navigation alerts.
          </p>
          <Link to={`/events/${id}/schedule`} className="btn btn-primary">
            Browse Event Schedule
          </Link>
        </div>
      ) : (
        <>
          {/* Next Up Card */}
          {nextUpSession && (
            <div
              style={{
                background: 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%)',
                color: '#ffffff',
                borderRadius: '16px',
                padding: '1.5rem',
                marginBottom: '1.5rem',
                boxShadow: '0 10px 25px -5px rgba(37, 99, 235, 0.3)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', background: 'rgba(255,255,255,0.2)', padding: '3px 10px', borderRadius: '20px' }}>
                  ⏳ Next Up on Your Itinerary
                </span>
                {leaveByTime && (
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, background: '#fef08a', color: '#854d0e', padding: '3px 10px', borderRadius: '20px' }}>
                    🚶 Leave by {leaveByTime}
                  </span>
                )}
              </div>

              <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: '4px 0 8px' }}>
                {nextUpSession.title}
              </h2>

              <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '0.88rem', opacity: 0.95, marginBottom: '1.25rem' }}>
                <span>⏰ {new Date(nextUpSession.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                <span>📍 {nextUpPlace?.name || nextUpSession.venueName || 'Campus Room'}</span>
                {walkingTimeToNext?.durationSeconds !== undefined && (
                  <span>🚶 ~{Math.ceil(walkingTimeToNext.durationSeconds / 60)} min walk</span>
                )}
              </div>

              {nextUpPlace && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ background: '#ffffff', color: '#1e3a8a', border: 'none', fontWeight: 700 }}
                  onClick={() => navigate(`/events/${id}/map?dest=${nextUpPlace._id}`)}
                >
                  🧭 Navigate to Venue
                </button>
              )}
            </div>
          )}

          {/* Day Route Summary Banner */}
          {dayRouteSummary && (
            <div
              style={{
                background: '#f8fafc',
                borderRadius: '12px',
                border: '1px solid #e2e8f0',
                padding: '1rem',
                marginBottom: '1.5rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
              }}
            >
              <div>
                <strong style={{ color: '#0f172a', fontSize: '0.9rem' }}>Day Walk Overview:</strong>
                <span style={{ color: '#64748b', fontSize: '0.85rem', marginLeft: '6px' }}>
                  {dayRouteSummary.distanceMeters} m total across {dayRouteSummary.stopsCount} stops (~{dayRouteSummary.durationMinutes} mins total walking)
                </span>
              </div>
              <Link to={`/events/${id}/map`} className="btn btn-secondary btn-sm" style={{ fontSize: '0.78rem' }}>
                View on Map ↗
              </Link>
            </div>
          )}

          {/* Chronological Timeline */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {sessionTransitions.map(({ session, hasOverlap, overlappingSessionTitle, isTightTransition, gapMinutes, walkingMinutes }) => {
              const place = getSubEventPlace(session);
              const isHappeningNow =
                new Date(session.startTime) <= now &&
                new Date(session.endTime || session.startTime) >= now;
              const isCancelled = session.status === 'cancelled';

              return (
                <div
                  key={session._id}
                  style={{
                    background: '#ffffff',
                    borderRadius: '14px',
                    border: '1px solid',
                    borderColor: isHappeningNow ? '#3b82f6' : '#e2e8f0',
                    boxShadow: isHappeningNow ? '0 4px 12px rgba(59, 130, 246, 0.12)' : 'none',
                    padding: '1.25rem',
                  }}
                >
                  {/* Status & Timing badges */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                      {isHappeningNow && (
                        <span style={{ fontSize: '0.75rem', fontWeight: 800, background: '#dbeafe', color: '#1e40af', padding: '3px 8px', borderRadius: '6px' }}>
                          🔴 HAPPENING NOW
                        </span>
                      )}
                      {isCancelled && (
                        <span style={{ fontSize: '0.75rem', fontWeight: 800, background: '#fee2e2', color: '#b91c1c', padding: '3px 8px', borderRadius: '6px' }}>
                          ❌ CANCELLED
                        </span>
                      )}
                      <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#475569' }}>
                        ⏰ {new Date(session.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        {session.endTime && ` – ${new Date(session.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveItem(session._id)}
                      title="Remove from My Day"
                      style={{ fontSize: '0.8rem', color: '#94a3b8', cursor: 'pointer', background: 'none', border: 'none' }}
                    >
                      ✕ Remove
                    </button>
                  </div>

                  {/* Title & Description */}
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: isCancelled ? '#94a3b8' : '#0f172a', textDecoration: isCancelled ? 'line-through' : 'none', marginBottom: '4px' }}>
                    {session.title}
                  </h3>
                  {session.description && (
                    <p style={{ fontSize: '0.85rem', color: '#64748b', lineHeight: 1.4, marginBottom: '10px' }}>
                      {session.description}
                    </p>
                  )}

                  {/* Place / Venue & Navigation Action */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                    <div style={{ fontSize: '0.85rem', color: '#475569' }}>
                      📍 Venue: <strong>{place?.name || session.venueName || 'Campus Room'}</strong>
                      {place?.level !== undefined && ` (Level ${place.level})`}
                    </div>

                    {place && (
                      <Link
                        to={`/events/${id}/map?dest=${place._id}`}
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: '0.78rem' }}
                      >
                        🧭 Navigate
                      </Link>
                    )}
                  </div>

                  {/* Warning: Schedule Overlap */}
                  {hasOverlap && (
                    <div
                      style={{
                        marginTop: '10px',
                        padding: '8px 12px',
                        background: '#fef2f2',
                        borderRadius: '8px',
                        border: '1px solid #fecaca',
                        color: '#991b1b',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                      }}
                    >
                      ⚠️ Overlaps with <strong>{overlappingSessionTitle}</strong>
                    </div>
                  )}

                  {/* Warning: Tight Transition */}
                  {isTightTransition && (
                    <div
                      style={{
                        marginTop: '8px',
                        padding: '8px 12px',
                        background: '#fffbeb',
                        borderRadius: '8px',
                        border: '1px solid #fde68a',
                        color: '#92400e',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                      }}
                    >
                      ⚠️ Tight transition: Only {gapMinutes} mins between sessions, but walking takes ~{walkingMinutes} mins.
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

