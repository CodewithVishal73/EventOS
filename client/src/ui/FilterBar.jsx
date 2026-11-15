import React from 'react';
import clsx from 'clsx';
import styles from './FilterBar.module.css';

/**
 * FilterBar — Front Desk design system section 8.8
 * Search bar, selects, and action button.
 */
export default function FilterBar({
  searchPlaceholder = 'Search events, topics or venues',
  searchValue = '',
  onSearchChange,
  onSearchSubmit,
  selectedType = '',
  onTypeChange,
  typeOptions = [],
  selectedPricing = '',
  onPricingChange,
  pricingOptions = [],
  className,
}) {
  return (
    <div className={clsx(styles.filters, className)}>
      <input
        type="search"
        className={styles.search}
        placeholder={searchPlaceholder}
        value={searchValue}
        onChange={e => onSearchChange && onSearchChange(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && onSearchSubmit) {
            e.preventDefault();
            onSearchSubmit();
          }
        }}
      />

      {typeOptions.length > 0 ? (
        <select
          className={styles.sel}
          value={selectedType}
          onChange={e => onTypeChange && onTypeChange(e.target.value)}
        >
          {typeOptions.map(opt => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      ) : (
        <span className={styles.sel}>
          All event types
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      )}

      {pricingOptions.length > 0 ? (
        <select
          className={styles.sel}
          value={selectedPricing}
          onChange={e => onPricingChange && onPricingChange(e.target.value)}
        >
          {pricingOptions.map(opt => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      ) : (
        <span className={styles.sel}>
          All pricing
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      )}

      <button
        type="button"
        className="btn p"
        onClick={onSearchSubmit}
      >
        Search
      </button>
    </div>
  );
}

