import { useState, useEffect } from 'react';
import clsx from 'clsx';
import { computeAgendaStates } from './agendaState';
import Pill from './Pill';
import styles from './AgendaBoard.module.css';

/**
 * AgendaBoard — front-desk live agenda board §8.4
 * Shows Done, Now, Next states when the event is today.
 * Refreshes every 60s with timer cleaned up on unmount.
 */
export default function AgendaBoard({
  items = [],
  eventDate,
  className,
}) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 60000);

    return () => clearInterval(timer);
  }, []);

  const processed = computeAgendaStates(items, now, eventDate);

  if (processed.length === 0) return null;

  return (
    <ul className={clsx(styles.board, className)}>
      {processed.map(({ item, state, isNow, isNext, isDone }, idx) => (
        <li
          key={item._id || item.id || idx}
          className={clsx(
            styles.item,
            isDone && styles.past,
            isNow && styles.now
          )}
        >
          <span className={styles.time}>{item.startTime || 'TBD'}</span>
          <div className={styles.info}>
            <span className={styles.title}>{item.title}</span>
            {item.speaker && <span className={styles.speaker}>{item.speaker}</span>}
            {item.description && <span className={styles.speaker}>{item.description}</span>}
          </div>
          <div className={styles.pillCol}>
            {isNow && <Pill variant="in">Now</Pill>}
            {isNext && <Pill variant="on">Next</Pill>}
            {isDone && <Pill variant="neutral">Done</Pill>}
          </div>
        </li>
      ))}
    </ul>
  );
}

