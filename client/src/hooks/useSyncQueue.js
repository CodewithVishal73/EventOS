import { useState, useEffect, useRef, useCallback } from 'react';
import {
  getAllSyncOps,
  getPendingSyncOps,
  updateSyncOpStatus,
  retrySyncOp,
  removeSyncOp,
  clearAppliedSyncOps,
} from '../lib/db';
import api from '../lib/api';
import { useOnlineStatus } from './useOnlineStatus';

export function useSyncQueue(onSynced) {
  const isOnline = useOnlineStatus();
  const [syncOps, setSyncOps] = useState([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const syncingRef = useRef(false);
  const retryCountRef = useRef(0);
  const backoffTimerRef = useRef(null);

  const loadOps = useCallback(async () => {
    try {
      const ops = await getAllSyncOps();
      setSyncOps(ops || []);
    } catch {
      // IndexedDB might not be available in SSR or test mocks
    }
  }, []);

  const sync = useCallback(async () => {
    if (syncingRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    let pending = [];
    try {
      pending = await getPendingSyncOps();
    } catch {
      return;
    }

    if (!pending || pending.length === 0) return;

    syncingRef.current = true;
    setIsSyncing(true);

    try {
      const payloadOps = pending.map((op) => ({
        operationId: op.operationId,
        entity: op.entity || op.entityType,
        action: op.action,
        entityId: op.entityId,
        eventId: op.eventId,
        payload: op.payload,
        clientTimestamp: op.clientTimestamp,
      }));

      const res = await api.post('/sync', { operations: payloadOps });
      const results = res.data?.results || [];

      for (const r of results) {
        if (r.status === 'applied') {
          await updateSyncOpStatus(r.operationId, 'applied');
        } else if (r.status === 'conflict') {
          await updateSyncOpStatus(r.operationId, 'conflict', r.reason, r.serverState);
        } else if (r.status === 'rejected') {
          await updateSyncOpStatus(r.operationId, 'rejected', r.reason);
        }
      }

      // Automatically clean up successfully applied ops after 4 seconds
      setTimeout(async () => {
        try {
          await clearAppliedSyncOps();
          await loadOps();
        } catch {
          // Ignore cleanup errors
        }
      }, 4000);

      retryCountRef.current = 0;
      await loadOps();
      onSynced?.(results);
    } catch (err) {
      console.warn('Sync attempt failed:', err?.response?.data?.message || err.message);
      // Exponential backoff retry: 1s, 2s, 4s, 8s, 16s, max 30s
      retryCountRef.current += 1;
      const delay = Math.min(1000 * Math.pow(2, retryCountRef.current - 1), 30000);

      if (backoffTimerRef.current) clearTimeout(backoffTimerRef.current);
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        backoffTimerRef.current = setTimeout(() => {
          sync();
        }, delay);
      }
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
    }
  }, [loadOps, onSynced]);

  const handleRetry = useCallback(
    async (operationId) => {
      await retrySyncOp(operationId);
      await loadOps();
      if (isOnline) {
        sync();
      }
    },
    [isOnline, loadOps, sync]
  );

  const handleDismiss = useCallback(
    async (operationId) => {
      await removeSyncOp(operationId);
      await loadOps();
    },
    [loadOps]
  );

  // Initial load and queue change listener
  useEffect(() => {
    loadOps();

    const handleQueueChange = () => {
      loadOps();
      if (isOnline) {
        sync();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('syncqueue:changed', handleQueueChange);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('syncqueue:changed', handleQueueChange);
      }
      if (backoffTimerRef.current) {
        clearTimeout(backoffTimerRef.current);
      }
    };
  }, [isOnline, loadOps, sync]);

  // Sync on online transition
  useEffect(() => {
    if (isOnline) {
      sync();
    }
  }, [isOnline, sync]);

  const pendingCount = syncOps.filter((o) => o.status === 'pending').length;
  const failedCount = syncOps.filter((o) => o.status === 'rejected' || o.status === 'conflict').length;
  const appliedCount = syncOps.filter((o) => o.status === 'applied').length;

  return {
    sync,
    isSyncing,
    syncOps,
    pendingCount,
    failedCount,
    appliedCount,
    retryOp: handleRetry,
    dismissOp: handleDismiss,
    refreshOps: loadOps,
  };
}
