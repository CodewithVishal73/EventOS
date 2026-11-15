import React from 'react';
import styles from './ColorHero.module.css';

export default function ColorHero({
  category = 'conference',
  crumb = '← Discover',
  crumbHref = '/events',
  day = '12',
  weekday = 'Thursday',
  month = 'November',
  title = '',
  host = null,
  tags = [],
  children = null,
}) {
  const normCat = (category || 'other').toLowerCase();
  const catClass = `cat-${normCat === 'fest' ? 'festival' : normCat}`;

  return (
    <div className={`${styles.hero} ${catClass}`}>
      <div className={styles.wrap}>
        {crumb && (
          <p className={styles.crumb}>
            <a href={crumbHref}>{crumb}</a>
          </p>
        )}

        <div className={styles.dn}>
          <b>{day}</b>
          <span>{weekday}, {month}</span>
        </div>

        <div>
          <h1>{title}</h1>
          {host && (
            <p className={styles.host}>
              Hosted by <a href="#host">{host}</a>
            </p>
          )}
          {tags.length > 0 && (
            <div className={styles.tags}>
              {tags.map((t, i) => (
                <span key={i}>
                  {t.icon && <span className={styles.tagIcon}>{t.icon}</span>}
                  {t.label}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      {children}
    </div>
  );
}

