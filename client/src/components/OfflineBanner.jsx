import { WifiOff, AlertCircle } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useSyncQueue } from '../hooks/useSyncQueue';
import { useToast } from '../context/ToastContext';
import styles from './OfflineBanner.module.css';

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
      <aside className={styles.banner} role="status" aria-live="polite">
        <span className={styles.icon}>
          <WifiOff size={16} strokeWidth={2} />
        </span>
        <span>
          You are offline. Saved events and tickets are still here.{' '}
          {pendingCount > 0
            ? `(${pendingCount} pending action${pendingCount > 1 ? 's' : ''} queued locally)`
            : 'Changes will sync when reconnected.'}
        </span>
      </aside>
    );
  }

  if (failedCount > 0) {
    return (
      <aside className={`${styles.banner} ${styles.warning}`} role="alert">
        <span className={styles.icon}>
          <AlertCircle size={16} strokeWidth={2} />
        </span>
        <span>
          {failedCount} offline sync operation{failedCount > 1 ? 's have' : ' has'} conflicts or errors. Click the sync
          badge in the header to review.
        </span>
      </aside>
    );
  }

  return null;
}
