import React from 'react';
import clsx from 'clsx';
import styles from './Switch.module.css';

export default function Switch({
  checked = false,
  onChange,
  label,
  id,
  disabled = false,
  className,
  ...props
}) {
  return (
    <label htmlFor={id} className={clsx(styles.wrapper, disabled && styles.disabled, className)}>
      <input
        type="checkbox"
        id={id}
        checked={checked}
        onChange={(e) => onChange?.(e.target.checked)}
        disabled={disabled}
        className={styles.input}
        role="switch"
        aria-checked={checked}
        {...props}
      />
      <span className={clsx(styles.sw, checked && styles.on)} aria-hidden="true" />
      {label && <span className={styles.label}>{label}</span>}
    </label>
  );
}

