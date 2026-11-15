import React from 'react';
import styles from './Banner.module.css';

export default function Banner({
  variant = 'info', // 'info' | 'ok' | 'bad'
  action = null,
  children,
  className = '',
}) {
  return (
    <aside className={`${styles.ban} ${styles[variant] || styles.info} ${className}`} role="status">
      <div>{children}</div>
      {action && <div className={styles.act}>{action}</div>}
    </aside>
  );
}
