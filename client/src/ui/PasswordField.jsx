import React, { useState } from 'react';
import clsx from 'clsx';
import FormField from './FormField';
import styles from './PasswordField.module.css';

export default function PasswordField({
  id = 'auth-password',
  name = 'password',
  value,
  onChange,
  label = 'Password',
  labelRight,
  placeholder = '••••••••',
  required = false,
  error,
  helpText,
  disabled = false,
  className,
  inputClassName,
  ...props
}) {
  const [visible, setVisible] = useState(false);

  return (
    <FormField
      id={id}
      label={label}
      labelRight={labelRight}
      error={error}
      helpText={helpText}
      required={required}
      className={className}
    >
      <div className={styles.pw}>
        <input
          id={id}
          name={name}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          className={clsx(styles.ctl, inputClassName)}
          aria-describedby={error ? `${id}-error` : helpText ? `${id}-help` : undefined}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          className={styles.eye}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          tabIndex={0}
        >
          {visible ? (
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
              <line x1="1" y1="1" x2="23" y2="23" />
            </svg>
          ) : (
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          )}
        </button>
      </div>
    </FormField>
  );
}

