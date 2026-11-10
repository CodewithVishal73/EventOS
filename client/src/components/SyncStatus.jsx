import { useState } from 'react';
import { X, RefreshCw, CheckCircle2 } from 'lucide-react';
import { useSyncQueue } from '../hooks/useSyncQueue';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import Button from '../ui/Button';
import Pill from '../ui/Pill';
import styles from './SyncStatus.module.css';

export default function SyncStatus() {
  const isOnline = useOnlineStatus();
  const {
    syncOps,
    isSyncing,
    pendingCount,
    failedCount,
    appliedCount,
    retryOp,
    dismissOp,
    sync,
  } = useSyncQueue();

  const [isOpen, setIsOpen] = useState(false);

  const totalOps = syncOps.length;

  const getPillLabel = () => {
    if (!isOnline) {
      return pendingCount > 0 ? `📴 Offline (${pendingCount})` : '📴 Offline';
    }
    if (isSyncing) {
      return 'Syncing...';
    }
    if (failedCount > 0) {
      return `${failedCount} Conflict${failedCount > 1 ? 's' : ''}`;
    }
    if (pendingCount > 0) {
      return `${pendingCount} Pending`;
    }
    if (appliedCount > 0) {
      return `✓ ${appliedCount} Synced`;
    }
    return '✓ Synced';
  };

  const getDotClass = () => {
    if (!isOnline) return styles.dotOffline;
    if (isSyncing) return styles.dotSyncing;
    if (failedCount > 0) return styles.dotError;
    if (pendingCount > 0) return styles.dotPending;
    return styles.dotSynced;
  };

  return (
    <>
      <button
        type="button"
        className={styles.pill}
        onClick={() => setIsOpen(true)}
        title="Open Offline Sync Status"
        aria-label={`Offline Sync Queue Status: ${getPillLabel()}`}
      >
        <span className={`${styles.dot} ${getDotClass()}`} />
        <span>{getPillLabel()}</span>
      </button>

      {isOpen && (
        <div className={styles.backdrop} onClick={() => setIsOpen(false)}>
          <div
            className={styles.drawer}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="sync-drawer-title"
          >
            <div className={styles.drawerHeader}>
              <div>
                <h3 id="sync-drawer-title" className={styles.drawerTitle}>
                  Offline Sync Queue
                </h3>
                <p className={styles.drawerSubtitle}>
                  {isOnline ? 'Connected to server' : 'No connection (local queue active)'}
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {isOnline && pendingCount > 0 && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => sync()}
                    loading={isSyncing}
                  >
                    Sync Now
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close sync drawer"
                >
                  <X size={16} strokeWidth={2} />
                </Button>
              </div>
            </div>

            <div className={styles.drawerContent}>
              {totalOps === 0 ? (
                <div className={styles.emptyState}>
                  <CheckCircle2 size={32} strokeWidth={1.5} style={{ margin: '0 auto', color: 'var(--color-accent)' }} />
                  <h4 className={styles.emptyTitle}>All changes synced</h4>
                  <p className={styles.emptyDesc}>
                    There are no pending offline operations. All actions have been processed by the server.
                  </p>
                </div>
              ) : (
                <div className={styles.opsList}>
                  {syncOps.map((op) => (
                    <div key={op.operationId} className={styles.opCard}>
                      <div className={styles.opHeader}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Pill
                            variant={op.status === 'conflict' || op.status === 'rejected' ? 'danger' : 'neutral'}
                          >
                            {op.status}
                          </Pill>
                          <span className={styles.opType}>
                            {op.entity || op.entityType}:{op.action}
                          </span>
                        </div>
                        <span className={styles.opTime}>
                          {new Date(op.clientTimestamp || op.createdAt || Date.now()).toLocaleTimeString()}
                        </span>
                      </div>

                      <div className={styles.opLabel}>
                        {op.label || `${op.action} on ${op.entity || op.entityType} (${op.entityId || op.operationId})`}
                      </div>

                      {op.reason && (
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)', marginBottom: '8px' }}>
                          <strong>Note:</strong> {op.reason}
                        </div>
                      )}

                      {op.serverState && (
                        <div className={styles.opServerState}>
                          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', marginBottom: '4px' }}>
                            Current Server State (Conflict):
                          </div>
                          <pre>{JSON.stringify(op.serverState, null, 2)}</pre>
                        </div>
                      )}

                      <div className={styles.opActions}>
                        {(op.status === 'conflict' || op.status === 'rejected') && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => retryOp(op.operationId)}
                          >
                            Retry
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => dismissOp(op.operationId)}
                        >
                          {op.status === 'conflict' ? 'Keep Server State (Dismiss)' : 'Dismiss'}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={styles.drawerFooter}>
              First-write-wins for check-ins • Server wins on content • Additive incidents
            </div>
          </div>
        </div>
      )}
    </>
  );
}
