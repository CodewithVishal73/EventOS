import React from 'react';
import clsx from 'clsx';
import styles from './Pagination.module.css';

export default function Pagination({
  currentPage = 1,
  totalPages = 1,
  onPageChange,
  className,
}) {
  if (totalPages <= 1) return null;

  const pages = [];
  for (let i = 1; i <= totalPages; i++) {
    pages.push(i);
  }

  return (
    <nav className={clsx(styles.pg, className)} aria-label="Pagination">
      {pages.map((p) => {
        const isCur = p === currentPage;
        return (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange?.(p)}
            className={clsx(styles.pageBtn, isCur && styles.cur)}
            aria-current={isCur ? 'page' : undefined}
          >
            {p}
          </button>
        );
      })}
    </nav>
  );
}

