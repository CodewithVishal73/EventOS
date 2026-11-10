import clsx from 'clsx';
import styles from './Field.module.css';

/**
 * Field — label + input + helper/error.
 * Layout space for error is always reserved so the form does not jump.
 */
export default function Field({
  id,
  label,
  required,
  helper,
  error,
  as: Tag = 'input',
  className,
  ...props
}) {
  const descId = error ? `${id}-err` : helper ? `${id}-hint` : undefined;
  return (
    <div className={clsx(styles.field, className)}>
      {label && (
        <label htmlFor={id} className={styles.label}>
          {label}
          {required && <span className={styles.required} aria-hidden="true"> *</span>}
        </label>
      )}
      <Tag
        id={id}
        className={clsx(
          Tag === 'textarea' ? styles.textarea : Tag === 'select' ? styles.select : styles.input,
          error && styles.inputError
        )}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={descId}
        required={required}
        {...props}
      />
      {error
        ? <span id={`${id}-err`} className={styles.error} role="alert">{error}</span>
        : <span id={`${id}-hint`} className={styles.helper}>{helper ?? '\u00A0'}</span>
      }
    </div>
  );
}

