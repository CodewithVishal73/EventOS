import clsx from 'clsx';
import { Link } from 'react-router-dom';
import styles from './RuledListRow.module.css';

/**
 * RuledListRow — front-desk design system §2.1 & §7
 * Ruled list row with date/time figure, name, detail, and state pill/actions.
 */
export default function RuledListRow({
  day,
  weekday,
  title,
  detail,
  pill,
  actions,
  to,
  href,
  onClick,
  className,
}) {
  const isLink = Boolean(to || href || onClick);
  const Tag = to ? Link : href ? 'a' : onClick ? 'div' : 'li';

  const rowProps = to
    ? { to }
    : href
    ? { href }
    : onClick
    ? { onClick, role: 'button', tabIndex: 0 }
    : {};

  const hasDate = day !== undefined && day !== null;

  return (
    <Tag
      className={clsx(
        styles.row,
        !hasDate && styles.noDate,
        isLink && styles.clickable,
        className
      )}
      {...rowProps}
    >
      {hasDate && (
        <div className={styles.figure}>
          {day}
          {weekday && <small>{weekday}</small>}
        </div>
      )}
      <div className={styles.content}>
        <div className={styles.name}>{title}</div>
        {detail && <div className={styles.detail}>{detail}</div>}
      </div>
      {(pill || actions) && (
        <div className={styles.actions}>
          {pill}
          {actions}
        </div>
      )}
    </Tag>
  );
}

