import { RefreshCw, CheckCircle2 } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import styles from './ReloadPrompt.module.css';

export default function ReloadPrompt() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegistered(r) {
      if (r) {
        console.log('[EventOS PWA] Service Worker registered:', r.scope);
      }
    },
    onRegisterError(error) {
      console.warn('[EventOS PWA] Service Worker registration failed:', error);
    },
  });

  const close = () => {
    setOfflineReady(false);
    setNeedRefresh(false);
  };

  if (!offlineReady && !needRefresh) {
    return null;
  }

  return (
    <div
      role="alert"
      aria-live="polite"
      className={styles.toast}
    >
      <div className={styles.body}>
        <span className={styles.icon}>
          {needRefresh ? <RefreshCw size={20} strokeWidth={2} /> : <CheckCircle2 size={20} strokeWidth={2} />}
        </span>
        <div>
          <strong className={styles.title}>
            {needRefresh ? 'Update Available' : 'Ready for Offline Use'}
          </strong>
          <span className={styles.text}>
            {needRefresh
              ? 'A new version of EventOS is ready. Refresh now to apply the update.'
              : 'App shell is cached and ready to work without an internet connection.'}
          </span>
        </div>
      </div>

      <div className={styles.actions}>
        {needRefresh && (
          <button
            type="button"
            className={styles.reloadBtn}
            onClick={() => updateServiceWorker(true)}
          >
            Reload & Update
          </button>
        )}
        <button
          type="button"
          className={styles.dismissBtn}
          onClick={close}
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
