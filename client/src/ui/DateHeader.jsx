import clsx from 'clsx';
import styles from './DateHeader.module.css';

/**
 * DateHeader — front-desk design system §8.3
 * The date as the event's visual.
 * 128px desktop / 84px mobile numeral block + title aligned to baseline.
 */
export default function DateHeader({
  day,
  weekday,
  month,
  multiDayText,
  title,
  hostedBy,
  className,
}) {
  return (
    <div className={clsx(styles.header, className)}>
      <div className={styles.numBlock}>
        <span className={styles.numeral}>{day}</span>
        {weekday && <span className={styles.weekday}>{weekday}</span>}
        {month && <span className={styles.month}>{month}</span>}
        {multiDayText && <span className={styles.multiday}>{multiDayText}</span>}
      </div>
      <div className={styles.titleArea}>
        <h1 className={styles.title}>{title}</h1>
        {hostedBy && <div className={styles.hostedBy}>{hostedBy}</div>}
      </div>
    </div>
  );
}

