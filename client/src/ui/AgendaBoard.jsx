import React, { useState, useEffect } from 'react';
import clsx from 'clsx';
import { computeAgendaStates } from './agendaState.js';
import styles from './AgendaBoard.module.css';

/**
 * Live AgendaBoard — Front Desk design system section 8.4
 * Renders live items with Done, Now, Next states and updates every 60s.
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

  const computedItems = computeAgendaStates(items, now, eventDate);

  if (!computedItems || computedItems.length === 0) {
    return null;
  }

  return (
    <ul className={clsx(styles.board, className)}>
      {computedItems.map((item, idx) => {
        const isNow = item.status === 'now';
        const isPast = item.status === 'past';
        const isNext = item.status === 'next';

        return (
          <li
            key={item.id || item._id || idx}
            className={clsx(styles.row, {
              [styles.now]: isNow,
              [styles.past]: isPast,
            })}
          >
            <span className={styles.mono}>{item.startTime || item.time}</span>
            <div>
              <div className={styles.title}>{item.title}</div>
              {item.description && (
                <div className={styles.subtitle}>{item.description}</div>
              )}
            </div>

            {isPast && <span className="pill">Done</span>}
            {isNow && (
              <span className={clsx('pill', styles.pillNow)}>Now</span>
            )}
            {isNext && <span className="pill on">Next</span>}
            {!item.status && item.customPill && (
              <span className="pill">{item.customPill}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
