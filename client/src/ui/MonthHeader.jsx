import React from 'react';
import styles from './MonthHeader.module.css';

export default function MonthHeader({ month, count = 0 }) {
  const countText = typeof count === 'number' 
    ? `${count} ${count === 1 ? 'event' : 'events'}` 
    : count;

  return (
    <div className={styles.monthrow}>
      <h2>{month}</h2>
      {countText && <small>{countText}</small>}
    </div>
  );
}

