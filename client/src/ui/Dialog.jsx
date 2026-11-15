import React from 'react';
import styles from './Dialog.module.css';

export default function Dialog({
  title = '',
  description = '',
  onClose = () => {},
  actions = null,
  children = null,
  className = '',
}) {
  return (
    <div className={styles.scrim} onClick={onClose} role="dialog" aria-modal="true">
      <div className={`${styles.dlg} ${className}`} onClick={(e) => e.stopPropagation()}>
        {title && <h3>{title}</h3>}
        {description && <p>{description}</p>}
        {children}
        {actions && <div className={styles.acts}>{actions}</div>}
      </div>
    </div>
  );
}
