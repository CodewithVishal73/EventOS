import React from 'react';
import clsx from 'clsx';
import styles from './Table.module.css';

export function BulkBar({ count = 0, total = 0, actions, onClear, className }) {
  if (count <= 0) return null;

  return (
    <div className={clsx(styles.bulk, className)} role="status" aria-live="polite">
      <span>
        {count} of {total} selected
      </span>
      {actions}
      {onClear && (
        <button type="button" onClick={onClear} style={{ marginLeft: 'auto' }}>
          Deselect all
        </button>
      )}
    </div>
  );
}

export function TableFooter({ children, className }) {
  return <div className={clsx(styles.tfoot, className)}>{children}</div>;
}

export default function Table({
  headers = [],
  children,
  className,
  caption,
  ...props
}) {
  return (
    <div className={clsx(styles.wrapper, className)}>
      <table className={styles.table} {...props}>
        {caption && <caption className={styles.caption}>{caption}</caption>}
        <thead>
          <tr className={styles.headRow}>
            {headers.map((h, idx) => (
              <th
                key={idx}
                scope="col"
                className={clsx(
                  styles.th,
                  typeof h === 'object' && h.align === 'right' && styles.right
                )}
              >
                {typeof h === 'object' ? h.label : h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={styles.tbody}>{children}</tbody>
      </table>
    </div>
  );
}
