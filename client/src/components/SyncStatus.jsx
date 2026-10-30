import { useState } from 'react';
import { useSyncQueue } from '../hooks/useSyncQueue';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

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

  // If there are no ops and we are online, we can show a minimal "Synced" pill or leave it clickable
  const totalOps = syncOps.length;

  const getPillLabel = () => {
    if (!isOnline) {
      return pendingCount > 0 ? `📴 Offline (${pendingCount})` : '📴 Offline';
    }
    if (isSyncing) {
      return '🔄 Syncing...';
    }
    if (failedCount > 0) {
      return `⚠️ ${failedCount} Conflict${failedCount > 1 ? 's' : ''}`;
    }
    if (pendingCount > 0) {
      return `⏳ ${pendingCount} Pending`;
    }
    if (appliedCount > 0) {
      return `✓ ${appliedCount} Synced`;
    }
    return '✓ Synced';
  };

  const getPillClass = () => {
    if (!isOnline) return 'sync-pill-offline';
    if (isSyncing) return 'sync-pill-syncing';
    if (failedCount > 0) return 'sync-pill-error';
    if (pendingCount > 0) return 'sync-pill-pending';
    return 'sync-pill-idle';
  };

  return (
    <>
      <button
        type="button"
        className={`sync-pill ${getPillClass()}`}
        onClick={() => setIsOpen(true)}
        title="Open Offline Sync Status"
        aria-label="Offline Sync Queue Status"
      >
        <span className="sync-pill-dot" />
        <span className="sync-pill-text">{getPillLabel()}</span>
      </button>

      {isOpen && (
        <div className="sync-drawer-backdrop" onClick={() => setIsOpen(false)}>
          <div
            className="sync-drawer"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="sync-drawer-title"
          >
            <div className="sync-drawer-header">
              <div>
                <h3 id="sync-drawer-title" className="sync-drawer-title">
                  Offline Sync Queue
                </h3>
                <p className="sync-drawer-subtitle">
                  {isOnline ? '🟢 Connected to server' : '🔴 No internet connection (local only)'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {isOnline && pendingCount > 0 && (
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => sync()}
                    disabled={isSyncing}
                  >
                    {isSyncing ? 'Syncing...' : 'Sync Now'}
                  </button>
                )}
                <button
                  className="btn btn-ghost btn-sm close-btn"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close sync drawer"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="sync-drawer-content">
              {totalOps === 0 ? (
                <div className="sync-empty-state">
                  <div className="sync-empty-icon">✓</div>
                  <h4>All changes synced</h4>
                  <p>There are no pending offline operations. All actions have been processed by the server.</p>
                </div>
              ) : (
                <div className="sync-ops-list">
                  {syncOps.map((op) => (
                    <div key={op.operationId} className={`sync-op-card sync-op-${op.status}`}>
                      <div className="sync-op-header">
                        <div className="sync-op-info">
                          <span className={`sync-badge sync-badge-${op.status}`}>
                            {op.status.toUpperCase()}
                          </span>
                          <span className="sync-op-type">
                            {op.entity || op.entityType}:{op.action}
                          </span>
                        </div>
                        <span className="sync-op-time">
                          {new Date(op.clientTimestamp || op.createdAt || Date.now()).toLocaleTimeString()}
                        </span>
                      </div>

                      <div className="sync-op-label">
                        {op.label || `${op.action} on ${op.entity || op.entityType} (${op.entityId || op.operationId})`}
                      </div>

                      {op.reason && (
                        <div className="sync-op-reason">
                          <strong>Note:</strong> {op.reason}
                        </div>
                      )}

                      {op.serverState && (
                        <div className="sync-op-server-state">
                          <div className="text-xs text-muted" style={{ marginBottom: '4px', fontWeight: 600 }}>
                            Current Server State (Conflict):
                          </div>
                          <pre>{JSON.stringify(op.serverState, null, 2)}</pre>
                        </div>
                      )}

                      <div className="sync-op-actions">
                        {(op.status === 'conflict' || op.status === 'rejected') && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => retryOp(op.operationId)}
                          >
                            Retry
                          </button>
                        )}
                        <button
                          className="btn btn-ghost btn-sm text-danger"
                          onClick={() => dismissOp(op.operationId)}
                        >
                          {op.status === 'conflict' ? 'Keep Server State (Dismiss)' : 'Dismiss'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="sync-drawer-footer">
              <span className="text-xs text-muted">
                First-write-wins for check-ins • Server wins on content • Additive incidents
              </span>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .sync-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          border-radius: var(--radius-full);
          padding: 4px 10px;
          font-size: 0.775rem;
          font-weight: 600;
          cursor: pointer;
          border: 1px solid transparent;
          background: var(--color-surface-2);
          transition: all var(--transition-fast);
          user-select: none;
        }
        .sync-pill:hover {
          opacity: 0.9;
          transform: translateY(-1px);
        }
        .sync-pill-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
        }
        .sync-pill-idle {
          color: var(--color-text-secondary);
          border-color: var(--color-border);
        }
        .sync-pill-idle .sync-pill-dot {
          background: #10b981;
        }
        .sync-pill-offline {
          background: #fef3c7;
          border-color: #fde68a;
          color: #92400e;
        }
        .sync-pill-offline .sync-pill-dot {
          background: #f59e0b;
        }
        .sync-pill-syncing {
          background: #eff6ff;
          border-color: #bfdbfe;
          color: #1d4ed8;
        }
        .sync-pill-syncing .sync-pill-dot {
          background: #3b82f6;
          animation: pulse 1s infinite;
        }
        .sync-pill-error {
          background: #fef2f2;
          border-color: #fecaca;
          color: #b91c1c;
        }
        .sync-pill-error .sync-pill-dot {
          background: #ef4444;
        }
        .sync-pill-pending {
          background: #fffbeb;
          border-color: #fef3c7;
          color: #b45309;
        }
        .sync-pill-pending .sync-pill-dot {
          background: #f59e0b;
        }

        .sync-drawer-backdrop {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(15, 23, 42, 0.45);
          backdrop-filter: blur(4px);
          z-index: var(--z-modal);
          display: flex;
          justify-content: flex-end;
          animation: fadeIn 0.15s ease-out;
        }
        .sync-drawer {
          width: 100%;
          max-width: 440px;
          height: 100%;
          background: var(--color-surface);
          box-shadow: var(--shadow-xl);
          display: flex;
          flex-direction: column;
          animation: slideLeft 0.2s ease-out;
        }
        .sync-drawer-header {
          padding: var(--sp-4) var(--sp-5);
          border-bottom: 1px solid var(--color-border);
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .sync-drawer-title {
          font-family: var(--font-display);
          font-size: 1.1rem;
          font-weight: 700;
          margin: 0;
          color: var(--color-text-primary);
        }
        .sync-drawer-subtitle {
          font-size: 0.775rem;
          color: var(--color-text-muted);
          margin: 2px 0 0;
        }
        .sync-drawer-content {
          flex: 1;
          overflow-y: auto;
          padding: var(--sp-4) var(--sp-5);
        }
        .sync-empty-state {
          text-align: center;
          padding: var(--sp-8) var(--sp-4);
          color: var(--color-text-muted);
        }
        .sync-empty-icon {
          width: 48px;
          height: 48px;
          border-radius: 50%;
          background: #ecfdf5;
          color: #059669;
          font-size: 1.5rem;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto var(--sp-3);
        }
        .sync-ops-list {
          display: flex;
          flex-direction: column;
          gap: var(--sp-3);
        }
        .sync-op-card {
          background: var(--color-surface-2);
          border: 1px solid var(--color-border);
          border-radius: var(--radius-md);
          padding: var(--sp-3) var(--sp-4);
        }
        .sync-op-card.sync-op-conflict {
          border-color: #f87171;
          background: #fff1f2;
        }
        .sync-op-card.sync-op-rejected {
          border-color: #fca5a5;
          background: #fef2f2;
        }
        .sync-op-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: var(--sp-1);
        }
        .sync-op-info {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .sync-badge {
          font-size: 0.675rem;
          font-weight: 700;
          padding: 2px 6px;
          border-radius: 4px;
        }
        .sync-badge-pending {
          background: #fef3c7;
          color: #92400e;
        }
        .sync-badge-applied {
          background: #d1fae5;
          color: #065f46;
        }
        .sync-badge-conflict {
          background: #fee2e2;
          color: #991b1b;
        }
        .sync-badge-rejected {
          background: #f3f4f6;
          color: #4b5563;
        }
        .sync-op-type {
          font-size: 0.75rem;
          font-family: monospace;
          color: var(--color-text-muted);
        }
        .sync-op-time {
          font-size: 0.725rem;
          color: var(--color-text-muted);
        }
        .sync-op-label {
          font-size: 0.875rem;
          font-weight: 600;
          color: var(--color-text-primary);
          margin-bottom: var(--sp-2);
        }
        .sync-op-reason {
          font-size: 0.8rem;
          color: #b91c1c;
          background: #fee2e2;
          padding: 4px 8px;
          border-radius: 4px;
          margin-bottom: var(--sp-2);
        }
        .sync-op-server-state {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 4px;
          padding: 6px;
          margin-bottom: var(--sp-2);
        }
        .sync-op-server-state pre {
          margin: 0;
          font-size: 0.7rem;
          font-family: monospace;
          color: #334155;
          max-height: 100px;
          overflow-y: auto;
        }
        .sync-op-actions {
          display: flex;
          gap: var(--sp-2);
          justify-content: flex-end;
          margin-top: var(--sp-2);
          padding-top: var(--sp-2);
          border-top: 1px solid var(--color-border);
        }
        .sync-drawer-footer {
          padding: var(--sp-3) var(--sp-5);
          border-top: 1px solid var(--color-border);
          background: var(--color-surface-2);
        }
        @keyframes slideLeft {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
      `}</style>
    </>
  );
}

