import React from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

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
      style={{
        position: 'fixed',
        bottom: '20px',
        right: '20px',
        zIndex: 9999,
        background: '#1e293b',
        color: '#ffffff',
        padding: '1rem 1.25rem',
        borderRadius: '12px',
        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.4), 0 8px 10px -6px rgba(0, 0, 0, 0.3)',
        border: '1px solid #334155',
        maxWidth: '380px',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
        animation: 'slideUp 0.3s ease-out',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
        <span style={{ fontSize: '1.25rem' }}>{needRefresh ? '⚡' : '📱'}</span>
        <div>
          <strong style={{ display: 'block', fontSize: '0.9rem', marginBottom: '2px' }}>
            {needRefresh ? 'Update Available' : 'Ready for Offline Use'}
          </strong>
          <span style={{ fontSize: '0.8rem', color: '#94a3b8', lineHeight: 1.4 }}>
            {needRefresh
              ? 'A new version of EventOS is ready. Refresh now to apply the update.'
              : 'App shell is cached and ready to work without an internet connection.'}
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '2px' }}>
        {needRefresh && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => updateServiceWorker(true)}
            style={{ fontSize: '0.8rem', padding: '4px 12px' }}
          >
            Reload & Update
          </button>
        )}
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={close}
          style={{ fontSize: '0.8rem', padding: '4px 10px', background: '#334155', color: '#f8fafc', border: 'none' }}
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}

