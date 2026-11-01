import { createContext, useContext, useState, useCallback, useMemo, useRef } from 'react';

const ToastContext = createContext(null);

const FALLBACK_TOAST = Object.freeze({
  success: () => {},
  error: () => {},
  warning: () => {},
  info: () => {},
});

const MAX_TOASTS = 3;
const DEDUPE_WINDOW_MS = 4000;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const counterRef = useRef(0);
  const recentToastsRef = useRef(new Map()); // key -> { id, timerId }

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(({ title, message, type = 'info', duration = 4000 }) => {
    const key = `${type}:${title}:${message || ''}`;
    const now = Date.now();
    const existing = recentToastsRef.current.get(key);

    if (existing && now - existing.time < DEDUPE_WINDOW_MS) {
      // Duplicate toast inside deduplication window -> update count and reset timer
      clearTimeout(existing.timerId);
      const newTimerId = setTimeout(() => {
        removeToast(existing.id);
        recentToastsRef.current.delete(key);
      }, duration);

      existing.time = now;
      existing.timerId = newTimerId;

      setToasts((prev) =>
        prev.map((t) => (t.id === existing.id ? { ...t, count: (t.count || 1) + 1 } : t))
      );
      return;
    }

    // New unique toast
    const id = ++counterRef.current;
    const timerId = setTimeout(() => {
      removeToast(id);
      recentToastsRef.current.delete(key);
    }, duration);

    recentToastsRef.current.set(key, { id, time: now, timerId });

    setToasts((prev) => {
      const next = [...prev, { id, title, message, type, count: 1 }];
      if (next.length > MAX_TOASTS) {
        return next.slice(next.length - MAX_TOASTS);
      }
      return next;
    });
  }, [removeToast]);

  const toast = useMemo(
    () => ({
      success: (title, message) => addToast({ title, message, type: 'success' }),
      error: (title, message) => addToast({ title, message, type: 'error' }),
      warning: (title, message) => addToast({ title, message, type: 'warning' }),
      info: (title, message) => addToast({ title, message, type: 'info' }),
    }),
    [addToast]
  );

  const ICONS = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toast-container" role="region" aria-label="Notifications" style={{
        position: 'fixed',
        bottom: '1.25rem',
        right: '1.25rem',
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
        pointerEvents: 'none',
      }}>
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast ${t.type}`}
            onClick={() => removeToast(t.id)}
            style={{
              pointerEvents: 'auto',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              padding: '0.75rem 1rem',
              borderRadius: '8px',
              boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
              background: '#ffffff',
              border: `1px solid ${t.type === 'error' ? '#fecaca' : t.type === 'success' ? '#bbf7d0' : '#e2e8f0'}`,
              maxWidth: '380px',
            }}
          >
            <span className="toast-icon">{ICONS[t.type]}</span>
            <div style={{ flex: 1 }}>
              <div className="toast-title" style={{ fontWeight: 600, fontSize: '0.88rem', color: '#0f172a' }}>
                {t.title}
                {t.count > 1 && (
                  <span
                    style={{
                      marginLeft: '6px',
                      background: '#fee2e2',
                      color: '#b91c1c',
                      padding: '1px 6px',
                      borderRadius: '10px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                    }}
                  >
                    ×{t.count}
                  </span>
                )}
              </div>
              {t.message && (
                <div className="toast-msg" style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
                  {t.message}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => {
  const ctx = useContext(ToastContext);
  return ctx || FALLBACK_TOAST;
};
