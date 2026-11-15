import React from 'react';
import styles from './TopBar.module.css';

export default function TopBar({
  wordmark = 'EventOS',
  links = [],
  action = null,
  accountMenu = null,
  className = '',
}) {
  return (
    <header className={`${styles.top} ${className}`}>
      <div className={styles.wrap}>
        <a className={styles.wm} href="/">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="28"
            height="28"
            viewBox="0 0 28 28"
            className={styles.mark}
            aria-hidden="true"
          >
            <path
              d="M6 0h16a6 6 0 0 1 6 6v5.5a2.5 2.5 0 0 0 0 5V22a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V6a6 6 0 0 1 6-6z"
              fill="#0D0D0D"
            />
            <g fill="#FEFDFB">
              <rect x="8" y="7.5" width="3" height="13" />
              <rect x="8" y="7.5" width="9.5" height="3" />
              <rect x="8" y="12.5" width="7" height="3" />
              <rect x="8" y="17.5" width="9.5" height="3" />
            </g>
          </svg>
          <span>{wordmark}</span>
        </a>

        {links && links.length > 0 && (
          <nav className={styles.nav}>
            {links.slice(0, 4).map((link, idx) => (
              <a
                key={idx}
                href={link.href || '#'}
                className={link.active ? styles.activeLink : ''}
              >
                {link.label}
              </a>
            ))}
          </nav>
        )}

        <div className={styles.rightGroup}>
          {accountMenu}
          {action}
        </div>
      </div>
    </header>
  );
}
