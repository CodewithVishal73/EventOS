import React from 'react';
import clsx from 'clsx';
import styles from './EmptyTicket.module.css';

export default function EmptyTicket({
  title = 'No items yet.',
  description,
  action,
  className,
}) {
  return (
    <div className={clsx(styles.empty, className)}>
      <svg
        width="104"
        height="60"
        viewBox="0 0 104 60"
        fill="none"
        stroke="var(--color-border-strong, #868686)"
        strokeWidth="1.5"
        strokeLinejoin="round"
        aria-hidden="true"
        className={styles.svg}
      >
        <path d="M9 1.5h86a7.5 7.5 0 0 1 7.5 7.5v12.5a8.5 8.5 0 0 0 0 17V51a7.5 7.5 0 0 1-7.5 7.5H9A7.5 7.5 0 0 1 1.5 51V38.5a8.5 8.5 0 0 0 0-17V9A7.5 7.5 0 0 1 9 1.5z" />
        <path d="M70 6v48" strokeDasharray="3 4" />
      </svg>
      <h3 className={styles.title}>{title}</h3>
      {description && <p className={styles.desc}>{description}</p>}
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}

