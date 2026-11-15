import React from 'react';
import { CATEGORY_ICONS, CATEGORY_LABELS } from './Poster';
import styles from './CategoryChip.module.css';

export default function CategoryChip({
  category = 'other',
  label = null,
  active = false,
  onClick = () => {},
  className = '',
}) {
  const normCat = (category || 'other').toLowerCase();
  const catClass = `cat-${normCat === 'fest' ? 'festival' : normCat}`;
  const Icon = CATEGORY_ICONS[normCat] || CATEGORY_ICONS.other;
  const displayLabel = label || CATEGORY_LABELS[normCat] || category;

  if (category === 'all') {
    return (
      <button
        type="button"
        className={`${styles.chip} ${active ? styles.on : ''} ${className}`}
        onClick={onClick}
      >
        <span>{displayLabel || 'All events'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`${styles.chip} ${catClass} ${active ? styles.on : ''} ${className}`}
      onClick={onClick}
    >
      <Icon className={styles.icon} aria-hidden="true" strokeWidth={1.5} />
      <span>{displayLabel}</span>
    </button>
  );
}

