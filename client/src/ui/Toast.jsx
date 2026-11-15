import React from 'react';
import styles from './Toast.module.css';

export default function Toast({ message, onDismiss, className = '' }) {
  return (
    <div className={`${styles.toast} ${className}`} role="status" aria-live="polite">
      <span>{message}</span>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className={styles.closeBtn} aria-label="Dismiss">
          ×
        </button>
      )}
    </div>
  );
}
