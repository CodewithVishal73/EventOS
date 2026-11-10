import clsx from 'clsx';
import styles from './MonthDivider.module.css';

/**
 * MonthDivider — front-desk design system §8.3
 * 44px 700 month heading with small muted count on same baseline.
 */
export default function MonthDivider({ month, count, className }) {
  return (
    <div className={clsx(styles.divider, className)}>
      <h2 className={styles.title}>{month}</h2>
      {count !== undefined && (
        <span className={styles.count}>
          {count} {count === 1 ? 'event' : 'events'}
        </span>
      )}
    </div>
  );
}

