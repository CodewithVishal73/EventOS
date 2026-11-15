import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import styles from './FormField.module.css';

export function FormField({
  label,
  name,
  id,
  type = 'text',
  value,
  onChange,
  placeholder,
  required = false,
  error = null,
  help = null,
  helpText = null,
  disabled = false,
  className = '',
  rightLabel = null,
  labelRight = null,
  children,
}) {
  const inputId = id || name;
  const helper = help || helpText;
  const right = rightLabel || labelRight;

  return (
    <div className={`${styles.field} ${error ? styles.err : ''} ${className}`}>
      <div className={styles.rowsp}>
        {label && (
          <label htmlFor={inputId} className={styles.lbl}>
            {label}
            {required && <span aria-hidden="true" style={{ color: 'var(--color-danger)' }}> *</span>}
          </label>
        )}
        {right}
      </div>
      {children ? (
        children
      ) : (
        <input
          id={inputId}
          name={name || id}
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          className={`${styles.ctl} ${disabled ? styles.dis : ''}`}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${inputId}-error` : helper ? `${inputId}-help` : undefined}
        />
      )}
      {error && (
        <div id={`${inputId}-error`} className={styles.errtxt} role="alert">
          {error}
        </div>
      )}
      {!error && helper && (
        <div id={`${inputId}-help`} className={styles.help}>
          {helper}
        </div>
      )}
    </div>
  );
}

export function PasswordField({
  label = 'Password',
  name = 'password',
  id,
  value,
  onChange,
  placeholder,
  required = false,
  error = null,
  help = null,
  helpText = null,
  disabled = false,
  rightLabel = null,
  labelRight = null,
}) {
  const [show, setShow] = useState(false);
  const inputId = id || name;
  const helper = help || helpText;
  const right = rightLabel || labelRight;

  return (
    <div className={`${styles.field} ${error ? styles.err : ''}`}>
      <div className={styles.rowsp}>
        <label htmlFor={inputId} className={styles.lbl}>
          {label}
        </label>
        {right}
      </div>
      <div className={styles.pw}>
        <input
          id={inputId}
          name={name}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          className={`${styles.ctl} ${disabled ? styles.dis : ''}`}
          aria-invalid={error ? 'true' : undefined}
        />
        <button
          type="button"
          className={styles.eye}
          onClick={() => setShow(!show)}
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
        >
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {error && <div className={styles.errtxt} role="alert">{error}</div>}
      {!error && helper && <div className={styles.help}>{helper}</div>}
    </div>
  );
}

export default FormField;
