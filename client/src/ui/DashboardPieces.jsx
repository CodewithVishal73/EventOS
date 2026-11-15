import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import styles from './DashboardPieces.module.css';

export function StatFigures({ stats = [], className }) {
  return (
    <div className={clsx(styles.figs2, className)}>
      {stats.map((s, idx) => (
        <StatItem key={s.label || idx} value={s.value} label={s.label} />
      ))}
    </div>
  );
}

function StatItem({ value = 0, label }) {
  const [displayVal, setDisplayVal] = useState(0);

  useEffect(() => {
    const num = typeof value === 'number' ? value : parseInt(value, 10) || 0;
    if (num <= 0) {
      setDisplayVal(value);
      return;
    }

    let start = 0;
    const duration = 600;
    const startTime = performance.now();

    function step(currentTime) {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const current = Math.floor(progress * num);
      setDisplayVal(current);
      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        setDisplayVal(num);
      }
    }

    requestAnimationFrame(step);
  }, [value]);

  return (
    <div className={styles.figItem}>
      <b className={styles.figNumber}>{displayVal}</b>
      {label}
    </div>
  );
}

export function Checklist({ children, className }) {
  return <ul className={clsx(styles.cl, className)}>{children}</ul>;
}

export function ChecklistItem({ done = false, title, detail, action, pill, className }) {
  return (
    <li className={clsx(styles.clItem, className)}>
      <span className={clsx(styles.ck, done && styles.on)} aria-hidden="true">
        {done && (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        )}
      </span>
      <div>
        <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--color-ink)' }}>{title}</div>
        {detail && <div style={{ fontSize: '14px', color: 'var(--color-muted)', marginTop: '2px' }}>{detail}</div>}
      </div>
      {pill ? pill : action}
    </li>
  );
}

export function EventRow({
  day,
  title,
  meta,
  registeredCount = 0,
  capacity = 0,
  pill,
  actionHref,
  actionLabel = 'Manage',
  categoryClass = 'cat-other',
  className,
}) {
  const pct = capacity > 0 ? Math.min(Math.round((registeredCount / capacity) * 100), 100) : 0;

  return (
    <div className={clsx(styles.erow, className)}>
      <div className={clsx(styles.thumb, categoryClass)}>{day}</div>
      <div>
        <div style={{ fontWeight: 600, color: 'var(--color-ink)', fontSize: '16px' }}>{title}</div>
        <div style={{ color: 'var(--color-muted)', fontSize: '14px', marginTop: '2px' }}>{meta}</div>
      </div>
      <div className={styles.bcol}>
        <div className={styles.cap}>
          {capacity > 0 ? `${registeredCount} of ${capacity} registered` : 'Registration not open'}
        </div>
        <div className={styles.bar}>
          <i className={styles.barFill} style={{ width: `${pct}%` }} />
        </div>
      </div>
      {pill}
      {actionHref && (
        <Link to={actionHref} style={{ fontWeight: 600, color: 'var(--color-ink)', textDecoration: 'none' }}>
          {actionLabel}
        </Link>
      )}
    </div>
  );
}

