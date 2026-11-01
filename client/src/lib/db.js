import { openDB } from 'idb';

const DB_NAME = 'EventosDB';
const DB_VERSION = 3;

const dbPromise = openDB(DB_NAME, DB_VERSION, {
  upgrade(db, oldVersion) {
    // Event packs
    if (!db.objectStoreNames.contains('eventPacks')) {
      db.createObjectStore('eventPacks', { keyPath: 'event._id' });
    }
    // Offline action queue
    if (!db.objectStoreNames.contains('syncQueue')) {
      const store = db.createObjectStore('syncQueue', { keyPath: 'operationId' });
      store.createIndex('status', 'status');
    }
    // Local event updates from QR
    if (!db.objectStoreNames.contains('localUpdates')) {
      const store = db.createObjectStore('localUpdates', { keyPath: 'operationId' });
      store.createIndex('eventId', 'eventId');
    }
    // Offline gate rosters
    if (!db.objectStoreNames.contains('gateRosters')) {
      db.createObjectStore('gateRosters', { keyPath: 'eventId' });
    }
    // Offline local checkins
    if (!db.objectStoreNames.contains('checkins')) {
      const store = db.createObjectStore('checkins', { keyPath: 'ticketId' });
      store.createIndex('eventId', 'eventId');
    }
    // Offline personal agenda items (Prompt 15)
    if (!db.objectStoreNames.contains('agendaItems')) {
      const store = db.createObjectStore('agendaItems', { keyPath: 'id' });
      store.createIndex('eventId', 'eventId');
    }
  },
});

// ── Event Packs ──────────────────────────────────────────────────────────────

export const saveEventPack = async (packOrId, maybePack) => {
  const pack = maybePack || packOrId;
  const explicitId = typeof packOrId === 'string' ? packOrId : null;
  const db = await dbPromise;
  const eventId = explicitId || pack?.manifest?.eventId || pack?.eventId || pack?.event?._id || pack?.data?.event?._id || pack?._id;

  const normalized = {
    ...pack,
    eventId,
    event: {
      ...(pack?.data?.event || pack?.event || {}),
      _id: eventId,
    },
    packVersion: pack?.manifest?.packVersion || pack?.packVersion || pack?.data?.event?.packVersion || 1,
    lastUpdated: new Date().toISOString(),
  };

  await db.put('eventPacks', normalized);
  return normalized;
};

export const getEventPack = async (eventId) => {
  const db = await dbPromise;
  return db.get('eventPacks', eventId);
};

export const getAllEventPacks = async () => {
  const db = await dbPromise;
  return db.getAll('eventPacks');
};

export const deleteEventPack = async (eventId) => {
  const db = await dbPromise;
  const tx = db.transaction(['eventPacks', 'localUpdates', 'gateRosters'], 'readwrite');
  await tx.objectStore('eventPacks').delete(eventId);
  await tx.objectStore('gateRosters').delete(eventId);

  // Clean localUpdates for this event
  const updateStore = tx.objectStore('localUpdates');
  const index = updateStore.index('eventId');
  const keys = await index.getAllKeys(eventId);
  for (const k of keys) {
    await updateStore.delete(k);
  }

  await tx.done;
};

// ── Atomic Pack Overlay Update ───────────────────────────────────────────────

export const applyPackUpdate = async (eventId, updatePayload) => {
  const db = await dbPromise;
  const pack = await db.get('eventPacks', eventId);

  if (!pack) {
    throw new Error('No downloaded Event Pack found for this event. Please download the Event Pack first.');
  }

  const currentVersion = pack.packVersion || pack.manifest?.packVersion || 1;
  const newVersion = Number(updatePayload.newVersion);
  const baseVersion = Number(updatePayload.baseVersion);

  if (newVersion <= currentVersion) {
    throw new Error(`Update is stale or already applied. Current pack is v${currentVersion}, update is v${newVersion}.`);
  }

  if (baseVersion !== undefined && baseVersion !== currentVersion) {
    throw new Error(
      `Non-contiguous update! Current pack is v${currentVersion}, but update applies to base v${baseVersion}. Please refresh the full Event Pack via network.`
    );
  }

  // Apply change to subEvents or schedule or announcements
  const change = updatePayload.change || {};

  if (change.subEvent) {
    if (pack.subEvents) {
      const idx = pack.subEvents.findIndex((s) => s._id === change.subEvent._id);
      if (idx >= 0) {
        pack.subEvents[idx] = { ...pack.subEvents[idx], ...change.subEvent };
      } else {
        pack.subEvents.push(change.subEvent);
      }
    }
    if (pack.data?.subEvents) {
      const idx = pack.data.subEvents.findIndex((s) => s._id === change.subEvent._id);
      if (idx >= 0) {
        pack.data.subEvents[idx] = { ...pack.data.subEvents[idx], ...change.subEvent };
      } else {
        pack.data.subEvents.push(change.subEvent);
      }
    }
  }

  if (change.announcement) {
    if (!pack.announcements) pack.announcements = [];
    pack.announcements.unshift(change.announcement);
    if (pack.data?.announcements) {
      pack.data.announcements.unshift(change.announcement);
    }
  }

  // Bump version
  pack.packVersion = newVersion;
  if (pack.manifest) pack.manifest.packVersion = newVersion;
  if (pack.event) pack.event.packVersion = newVersion;
  if (pack.data?.event) pack.data.event.packVersion = newVersion;
  pack.lastUpdated = new Date().toISOString();

  // Save in a transaction
  const tx = db.transaction(['eventPacks', 'localUpdates'], 'readwrite');
  await tx.objectStore('eventPacks').put(pack);
  await tx.objectStore('localUpdates').put({
    operationId: updatePayload.updateId || `upd-${Date.now()}`,
    eventId,
    baseVersion,
    newVersion,
    change,
    appliedAt: new Date().toISOString(),
  });
  await tx.done;

  return pack;
};

// ── Gate Mode Offline Rosters & Check-ins ────────────────────────────────────

export const saveGateRoster = async (rosterObj) => {
  const db = await dbPromise;
  await db.put('gateRosters', rosterObj);
};

export const getGateRoster = async (eventId) => {
  const db = await dbPromise;
  return db.get('gateRosters', eventId);
};

export const recordLocalCheckin = async (eventId, ticketId, attendeeName) => {
  const db = await dbPromise;
  const existing = await db.get('checkins', ticketId);

  if (existing) {
    return {
      success: false,
      duplicate: true,
      checkedInAt: existing.checkedInAt,
      message: `Duplicate scan! Ticket ${ticketId} was already checked in locally at ${new Date(existing.checkedInAt).toLocaleTimeString()}.`,
    };
  }

  const now = new Date().toISOString();
  await db.put('checkins', {
    ticketId,
    eventId,
    attendeeName,
    checkedInAt: now,
  });

  // Also queue check-in operation for sync
  const opId = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `chk-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

  await addToSyncQueue({
    operationId: opId,
    type: 'checkin:create',
    eventId,
    payload: { ticketId },
    clientTimestamp: now,
    label: `Check-in: ${attendeeName} (${ticketId.slice(0, 8)})`,
  });

  return { success: true, duplicate: false, checkedInAt: now };
};

export const getLocalCheckin = async (ticketId) => {
  const db = await dbPromise;
  return db.get('checkins', ticketId);
};

// ── Sync Queue ───────────────────────────────────────────────────────────────

const notifySyncQueueChange = () => {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('syncqueue:changed'));
  }
};

export const addToSyncQueue = async (operation) => {
  const db = await dbPromise;
  const op = {
    ...operation,
    attempts: operation.attempts || 0,
    status: 'pending',
    clientTimestamp: operation.clientTimestamp || new Date().toISOString(),
  };
  await db.put('syncQueue', op);
  notifySyncQueueChange();
  return op;
};

export const getPendingSyncOps = async () => {
  const db = await dbPromise;
  const all = await db.getAll('syncQueue');
  return all.filter((op) => op.status === 'pending');
};

export const getAllSyncOps = async () => {
  const db = await dbPromise;
  return db.getAll('syncQueue');
};

export const updateSyncOpStatus = async (operationId, status, reason = null, serverState = null) => {
  const db = await dbPromise;
  const op = await db.get('syncQueue', operationId);
  if (op) {
    op.status = status;
    if (reason) op.reason = reason;
    if (serverState) op.serverState = serverState;
    op.lastAttemptAt = new Date().toISOString();
    await db.put('syncQueue', op);
    notifySyncQueueChange();
  }
};

export const retrySyncOp = async (operationId) => {
  const db = await dbPromise;
  const op = await db.get('syncQueue', operationId);
  if (op) {
    op.status = 'pending';
    op.reason = null;
    op.attempts = (op.attempts || 0) + 1;
    await db.put('syncQueue', op);
    notifySyncQueueChange();
  }
};

export const removeSyncOp = async (operationId) => {
  const db = await dbPromise;
  await db.delete('syncQueue', operationId);
  notifySyncQueueChange();
};

export const clearAppliedSyncOps = async () => {
  const db = await dbPromise;
  const all = await db.getAll('syncQueue');
  const applied = all.filter((op) => op.status === 'applied');
  for (const op of applied) {
    await db.delete('syncQueue', op.operationId);
  }
  if (applied.length > 0) {
    notifySyncQueueChange();
  }
};

// ── Local QR Updates History ─────────────────────────────────────────────────

export const saveLocalUpdate = async (update) => {
  const db = await dbPromise;
  await db.put('localUpdates', update);
};

export const getLocalUpdates = async (eventId) => {
  const db = await dbPromise;
  const index = db.transaction('localUpdates').store.index('eventId');
  return index.getAll(eventId);
};

// ── Personal Agenda Offline Storage & Actions (Prompt 15) ───────────────────

export const saveLocalAgendaItem = async (eventId, subEventId, subEvent = null) => {
  const db = await dbPromise;
  const id = `${eventId}_${subEventId}`;
  const now = new Date().toISOString();
  await db.put('agendaItems', {
    id,
    eventId,
    subEventId,
    subEvent,
    addedAt: now,
  });

  // Enqueue offline sync operation
  const opId = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `agenda-add-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

  await addToSyncQueue({
    operationId: opId,
    type: 'agenda:add',
    eventId,
    payload: { eventId, subEventId },
    clientTimestamp: now,
    label: `Save to Agenda: ${subEvent?.title || subEventId}`,
  });
};

export const removeLocalAgendaItem = async (eventId, subEventId) => {
  const db = await dbPromise;
  const id = `${eventId}_${subEventId}`;
  await db.delete('agendaItems', id);

  const now = new Date().toISOString();
  const opId = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `agenda-rem-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

  await addToSyncQueue({
    operationId: opId,
    type: 'agenda:remove',
    eventId,
    payload: { eventId, subEventId },
    clientTimestamp: now,
    label: `Remove from Agenda: ${subEventId}`,
  });
};

export const getLocalAgendaItems = async (eventId) => {
  const db = await dbPromise;
  const store = db.transaction('agendaItems').objectStore('agendaItems');
  const index = store.index('eventId');
  return index.getAll(eventId);
};
