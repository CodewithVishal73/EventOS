import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, MapPin, Compass, Clock, Navigation } from 'lucide-react';
import api from '../../lib/api';
import {
  getEventPack,
  getLocalAgendaItems,
  removeLocalAgendaItem,
} from '../../lib/db';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useToast } from '../../context/ToastContext';
import Skeleton from '../../ui/Skeleton';
import EmptyState from '../../ui/EmptyState';
import EmptyTicket from '../../ui/EmptyTicket';
import Button from '../../ui/Button';
import Pill from '../../ui/Pill';
import {
  buildGraph,
  findRoute,
  routeMultiStop,
} from '@shared/routing/index.js';
import styles from './MyDayPage.module.css';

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

  const loadAgendaData = useCallback(async () => {
    setLoading(true);
    let eventData = null;
    let subEventList = [];
    let placeList = [];
    let nodeList = [];
    let edgeList = [];
    let agendaIds = new Set();
    let meta = null;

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
        // Fall back to offline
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

  const graph = useMemo(() => {
    if (!places.length && !nodes.length) return null;
    return buildGraph({ places, nodes, edges });
  }, [places, nodes, edges]);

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

  const agendaSessions = useMemo(() => {
    return subEvents
      .filter((s) => savedSubEventIds.has(String(s._id)))
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [subEvents, savedSubEventIds]);

  const now = new Date();

  const nextUpSession = useMemo(() => {
    return agendaSessions.find((s) => new Date(s.endTime || s.startTime) > now) || null;
  }, [agendaSessions, now]);

  const nextUpPlace = useMemo(() => {
    return nextUpSession ? getSubEventPlace(nextUpSession) : null;
  }, [nextUpSession, getSubEventPlace]);

  const walkingTimeToNext = useMemo(() => {
    if (!graph || !nextUpPlace) return null;
    const gatePlace = places.find((p) => p.category === 'gate') || places[0];
    if (!gatePlace || gatePlace._id === nextUpPlace._id) return { durationSeconds: 0 };
    return findRoute(graph, gatePlace, nextUpPlace, { profile: 'default' });
  }, [graph, nextUpPlace, places]);

  const leaveByTime = useMemo(() => {
    if (!nextUpSession || !walkingTimeToNext?.durationSeconds) return null;
    const sessionStartMs = new Date(nextUpSession.startTime).getTime();
    const leaveByMs = sessionStartMs - (walkingTimeToNext.durationSeconds + 120) * 1000;
    const leaveDate = new Date(leaveByMs);
    return leaveDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }, [nextUpSession, walkingTimeToNext]);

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
      <div className={styles.container}>
        <Skeleton height="32px" width="240px" style={{ marginBottom: '16px' }} />
        <Skeleton height="80px" style={{ marginBottom: '12px' }} />
        <Skeleton height="80px" />
      </div>
    );
  }

  if (!event) {
    return (
      <div className={styles.container} style={{ maxWidth: '600px', margin: '4rem auto', textAlign: 'center' }}>
        <EmptyState
          title="Event Not Found"
          description="Could not load itinerary for this event."
          action={
            <Link to="/events">
              <Button variant="primary" size="sm">Discover Events</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <Link to={`/events/${id}/schedule`} className={styles.backLink}>
        <ArrowLeft size={14} /> Back to Full Schedule
      </Link>

      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>My Day at {event.name}</h1>
          <p className={styles.subtitle}>
            Personalized agenda, walking time calculations, and transition alerts.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {!isOnline && packMeta && (
            <Pill variant="quiet">Offline Pack v{packMeta.version}</Pill>
          )}
          <Link to={`/events/${id}/map`} style={{ textDecoration: 'none' }}>
            <Button variant="secondary" size="sm">
              <Compass size={14} style={{ marginRight: '6px' }} />
              Open Map
            </Button>
          </Link>
        </div>
      </header>

      {agendaSessions.length === 0 ? (
        <EmptyTicket
          title="No sessions in your itinerary yet."
          description="Browse sessions in the event schedule and bookmark items to build your day schedule with walking routes."
          action={
            <Button as={Link} to={`/events/${id}/schedule`} variant="primary">
              Browse schedule
            </Button>
          }
        />
      ) : (
        <>
          {nextUpSession && (
            <section className={styles.inkCard}>
              <div className={styles.inkCardTop}>
                <Pill variant="quiet">
                  Next Up on Your Itinerary
                </Pill>
                {leaveByTime && (
                  <span style={{ fontSize: 'var(--text-xs)', fontFamily: 'var(--font-mono)', color: 'var(--color-accent)' }}>
                    Leave by {leaveByTime}
                  </span>
                )}
              </div>

              <h2 className={styles.inkCardTitle}>{nextUpSession.title}</h2>

              <div className={styles.inkMetaRow}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Clock size={14} />
                  {new Date(nextUpSession.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <MapPin size={14} />
                  {nextUpPlace?.name || nextUpSession.venueName || 'Venue Room'}
                </span>
                {walkingTimeToNext?.durationSeconds !== undefined && (
                  <span>~{Math.ceil(walkingTimeToNext.durationSeconds / 60)} min walk</span>
                )}
              </div>

              {nextUpPlace && (
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => navigate(`/events/${id}/map?dest=${nextUpPlace._id}`)}
                >
                  <Navigation size={14} style={{ marginRight: '6px' }} />
                  Navigate to Venue
                </Button>
              )}
            </section>
          )}

          {dayRouteSummary && (
            <div className={styles.summaryBanner}>
              <div>
                <strong style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink)' }}>Day Walk Overview: </strong>
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)' }}>
                  {dayRouteSummary.distanceMeters} m across {dayRouteSummary.stopsCount} stops (~{dayRouteSummary.durationMinutes} mins total walking)
                </span>
              </div>
              <Link to={`/events/${id}/map`} style={{ textDecoration: 'none' }}>
                <Button variant="ghost" size="sm">
                  View on Map
                </Button>
              </Link>
            </div>
          )}

          <ul className="board" aria-label="Personal agenda">
            {sessionTransitions.map(({ session, hasOverlap, overlappingSessionTitle, isTightTransition, gapMinutes, walkingMinutes }) => {
              const place = getSubEventPlace(session);
              const isHappeningNow =
                new Date(session.startTime) <= now &&
                new Date(session.endTime || session.startTime) >= now;
              const isPast = new Date(session.endTime || session.startTime) < now;
              const isNext = !isPast && !isHappeningNow && session._id === nextUpSession?._id;
              const isCancelled = session.status === 'cancelled';

              let itemClass = '';
              if (isHappeningNow) itemClass = 'now';
              else if (isPast) itemClass = 'past';

              const startTimeStr = new Date(session.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
              const endTimeStr = session.endTime ? new Date(session.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null;

              return (
                <li key={session._id} className={itemClass}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <span className="mono" style={{ fontWeight: 600, color: isPast ? 'var(--color-muted)' : 'var(--color-ink)' }}>
                      {startTimeStr}
                    </span>
                    {endTimeStr && (
                      <span className="mono" style={{ fontSize: '11px', color: 'var(--color-muted)' }}>
                        {endTimeStr}
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="nm" style={{ fontSize: '16px', fontWeight: 600, textDecoration: isCancelled ? 'line-through' : 'none' }}>
                      {session.title}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '4px', flexWrap: 'wrap', fontSize: '14px', color: 'var(--color-muted)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <MapPin size={13} aria-hidden="true" />
                        {place?.name || session.venueName || 'Venue room'}
                        {place?.level !== undefined && ` · Level ${place.level}`}
                      </span>

                      {session.description && (
                        <span>{session.description}</span>
                      )}
                    </div>

                    {hasOverlap && (
                      <div className={styles.warningBox}>
                        Overlaps with <strong>{overlappingSessionTitle}</strong>
                      </div>
                    )}

                    {isTightTransition && (
                      <div className={styles.tightBox}>
                        Tight transition: {gapMinutes} mins between sessions, walking takes ~{walkingMinutes} mins.
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', justifySelf: 'end' }}>
                    {isHappeningNow && <Pill variant="in">Now</Pill>}
                    {isNext && <Pill variant="quiet">Next</Pill>}
                    {isPast && <Pill variant="quiet">Done</Pill>}
                    {isCancelled && <Pill variant="danger">Cancelled</Pill>}

                    {place && (
                      <Link to={`/events/${id}/map?dest=${place._id}`} style={{ textDecoration: 'none' }}>
                        <Button variant="secondary" size="sm">
                          Navigate
                        </Button>
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={() => handleRemoveItem(session._id)}
                      className={styles.removeBtn}
                      aria-label={`Remove ${session.title} from My Day`}
                    >
                      ✕ Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
