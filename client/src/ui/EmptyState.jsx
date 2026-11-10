import clsx from 'clsx';
import EmptyTicketSvg from './EmptyTicketSvg';
import styles from './EmptyState.module.css';

/**
 * EmptyState — front-desk design system §8.6
 * The empty ticket outline, 23px 700 heading, muted sentence, one primary action.
 */
export default function EmptyState({
  title = 'No items yet.',
  description,
  action,
  center = false,
  className,
}) {
  return (
    <div className={clsx(styles.empty, center && styles.center, className)}>
      <EmptyTicketSvg />
      <h3 className={styles.title}>{title}</h3>
      {description && <p className={styles.desc}>{description}</p>}
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}

