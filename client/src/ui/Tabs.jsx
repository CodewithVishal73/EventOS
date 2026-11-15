import React from 'react';
import styles from './Tabs.module.css';

export default function Tabs({
  tabs = [],
  activeTab = '',
  onChange = () => {},
  variant = 'line', // 'line' | 'sliding'
  className = '',
}) {
  const activeIndex = tabs.findIndex(t => (t.id || t.key || t) === activeTab);
  const safeIndex = activeIndex >= 0 ? activeIndex : 0;

  if (variant === 'sliding') {
    return (
      <div className={`${styles.tabs2} ${className}`}>
        {tabs.map((t, idx) => {
          const id = t.id || t.key || t;
          const label = t.label || t;
          const isCur = idx === safeIndex;
          return (
            <a
              key={id}
              href={`#${id}`}
              className={isCur ? styles.cur : ''}
              onClick={(e) => {
                e.preventDefault();
                onChange(id);
              }}
            >
              {label}
            </a>
          );
        })}
        <i
          className={styles.indicator}
          style={{
            transform: `translateX(calc(${safeIndex} * (64px + 28px)))`,
          }}
          aria-hidden="true"
        />
      </div>
    );
  }

  return (
    <div className={`${styles.tabs} ${className}`}>
      {tabs.map((t) => {
        const id = t.id || t.key || t;
        const label = t.label || t;
        const isCur = id === activeTab;
        return (
          <a
            key={id}
            href={`#${id}`}
            className={isCur ? styles.cur : ''}
            onClick={(e) => {
              e.preventDefault();
              onChange(id);
            }}
          >
            {label}
          </a>
        );
      })}
    </div>
  );
}
