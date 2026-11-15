import React from 'react';
import { Link } from 'react-router-dom';
import { Clock, MapPin } from 'lucide-react';
import Poster from './Poster';
import styles from './EventCard.module.css';

export default function EventCard({
  to = '#',
  category = 'other',
  day = '01',
  weekday = 'Monday',
  title = '',
  time = '',
  venue = '',
  pill = null,
  coverUrl = null,
  index = 0,
}) {
  const normCat = (category || 'other').toLowerCase();
  const catClass = `cat-${normCat === 'fest' ? 'festival' : normCat}`;

  const CardWrapper = to.startsWith('http') || to.startsWith('#') ? 'a' : Link;

  return (
    <CardWrapper
      to={to}
      href={to.startsWith('#') ? to : undefined}
      className={`${styles.card} ${catClass} ${styles.rise}`}
      style={{ '--i': index }}
    >
      <Poster
        category={category}
        day={day}
        weekday={weekday}
        coverUrl={coverUrl}
      />
      <div className={styles.cbody}>
        <h3>{title}</h3>
        {time && (
          <div className={styles.meta}>
            <Clock size={16} aria-hidden="true" strokeWidth={1.5} />
            <span>{time}</span>
          </div>
        )}
        {venue && (
          <div className={styles.meta}>
            <MapPin size={16} aria-hidden="true" strokeWidth={1.5} />
            <span>{venue}</span>
          </div>
        )}
        {pill && <div className={styles.pillWrap}>{pill}</div>}
      </div>
    </CardWrapper>
  );
}

