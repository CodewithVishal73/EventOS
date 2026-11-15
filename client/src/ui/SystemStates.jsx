import React from 'react';
import clsx from 'clsx';
import styles from './SystemStates.module.css';

export function StateCard({ code, title, description, action, className }) {
  return (
    <div className={clsx(styles.box, className)}>
      {code && <small className={styles.code}>{code}</small>}
      <h2 className={styles.title}>{title}</h2>
      <p className={styles.desc}>{description}</p>
      {action && <div className={styles.actions}>{action}</div>}
    </div>
  );
}

export function SystemStatePage({ code, title, description, action, className }) {
  return (
    <div className={clsx(styles.singleBox, className)}>
      {code && <small className={styles.code}>{code}</small>}
      <h1 className={styles.title} style={{ fontSize: '28px', marginBottom: '12px' }}>{title}</h1>
      <p className={styles.desc}>{description}</p>
      {action && <div className={styles.actions}>{action}</div>}
    </div>
  );
}

export function SystemStateGrid({ children, className }) {
  return <div className={clsx(styles.st, className)}>{children}</div>;
}

export default function SystemStates({ children, className }) {
  return <div className={clsx(styles.st, className)}>{children}</div>;
}

