import React from 'react';
import clsx from 'clsx';
import styles from './Checkbox.module.css';

export default function Checkbox({
  checked = false,
  onChange,
  children,
  id,
  disabled = false,
  className,
  ...props
}) {
  return (
    <label htmlFor={id} className={clsx(styles.chk, disabled && styles.disabled, className)}>
      <input
        type="checkbox"
        id={id}
        checked={checked}
        onChange={(e) => onChange?.(e.target.checked)}
        disabled={disabled}
        className={styles.input}
        {...props}
      />
      <span className={clsx(styles.box, checked && styles.checked)} aria-hidden="true">
        {checked && (
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="2 6 4.5 9 10 3" />
          </svg>
        )}
      </span>
      {children && <span className={styles.label}>{children}</span>}
    </label>
  );
}

