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
  const hasDate = day !== undefined && day !== null;

  const content = (
    <>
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
    </>
  );

  return (
    <li
      className={clsx(
        styles.row,
        !hasDate && styles.noDate,
        isLink && styles.clickable,
        className
      )}
    >
      {to ? (
        <Link to={to} className={styles.linkWrap}>
          {content}
        </Link>
      ) : href ? (
        <a href={href} className={styles.linkWrap}>
          {content}
        </a>
      ) : onClick ? (
        <div role="button" tabIndex={0} onClick={onClick} className={styles.linkWrap}>
          {content}
        </div>
      ) : (
        content
      )}
    </li>
  );
}
