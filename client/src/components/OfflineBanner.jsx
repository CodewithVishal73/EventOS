import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useSyncQueue } from '../hooks/useSyncQueue';
import { useToast } from '../context/ToastContext';

export default function OfflineBanner() {
  const isOnline = useOnlineStatus();
  const toast = useToast();

  const { pendingCount, failedCount } = useSyncQueue((results) => {
    const applied = results.filter((r) => r.status === 'applied').length;
    if (applied > 0) {
      toast.success('Sync Complete', `${applied} offline action(s) successfully synced.`);
    }
  });

  if (!isOnline) {
    return (
      <div className="offline-banner">
        <span>📴</span>
        <span>
          Offline Mode — Viewing cached pack data.{' '}
          {pendingCount > 0
            ? `(${pendingCount} pending action${pendingCount > 1 ? 's' : ''} queued locally)`
            : 'Changes will sync when reconnected.'}
        </span>
      </div>
    );
  }

  if (failedCount > 0) {
    return (
      <div className="offline-banner" style={{ background: '#fef2f2', borderColor: '#fca5a5', color: '#991b1b' }}>
        <span>⚠️</span>
        <span>
          {failedCount} offline sync operation{failedCount > 1 ? 's have' : ' has'} conflicts or errors. Click the sync
          badge in the header to review.
        </span>
      </div>
    );
  }

  return null;
}
