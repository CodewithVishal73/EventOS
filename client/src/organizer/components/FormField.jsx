export default function FormField({
  id,
  label,
  type = 'text',
  value,
  onChange,
  error,
  hint,
  required = false,
  disabled = false,
  placeholder = '',
  rows = 3,
  children,
  className = '',
  ...rest
}) {
  const inputId = id || (label ? `field-${label.toLowerCase().replace(/[^a-z0-9]/g, '-')}` : undefined);
  const errorId = error ? `${inputId}-error` : undefined;
  const hintId = hint ? `${inputId}-hint` : undefined;

  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`form-field ${className}`} style={{ marginBottom: '1.25rem' }}>
      {label && (
        <label
          htmlFor={inputId}
          style={{
            display: 'block',
            fontSize: '0.875rem',
            fontWeight: 600,
            color: 'var(--color-text-primary, #0f172a)',
            marginBottom: '0.375rem',
          }}
        >
          {label}
          {required && <span style={{ color: 'var(--color-error, #ef4444)', marginLeft: '4px' }}>*</span>}
        </label>
      )}

      {type === 'textarea' ? (
        <textarea
          id={inputId}
          value={value ?? ''}
          onChange={onChange}
          disabled={disabled}
          placeholder={placeholder}
          rows={rows}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`form-input ${error ? 'input-error' : ''}`}
          style={{
            width: '100%',
            padding: '0.625rem 0.875rem',
            borderRadius: 'var(--radius-sm, 8px)',
            border: `1px solid ${error ? 'var(--color-error, #ef4444)' : 'var(--color-border, #e2e8f0)'}`,
            background: disabled ? 'var(--color-surface-2, #f1f5f9)' : 'var(--color-surface, #ffffff)',
            color: 'var(--color-text-primary, #0f172a)',
            fontSize: '0.9rem',
            resize: 'vertical',
            outline: 'none',
            transition: 'border-color 0.15s ease',
          }}
          {...rest}
        />
      ) : type === 'select' ? (
        <select
          id={inputId}
          value={value ?? ''}
          onChange={onChange}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`form-input ${error ? 'input-error' : ''}`}
          style={{
            width: '100%',
            padding: '0.625rem 0.875rem',
            borderRadius: 'var(--radius-sm, 8px)',
            border: `1px solid ${error ? 'var(--color-error, #ef4444)' : 'var(--color-border, #e2e8f0)'}`,
            background: disabled ? 'var(--color-surface-2, #f1f5f9)' : 'var(--color-surface, #ffffff)',
            color: 'var(--color-text-primary, #0f172a)',
            fontSize: '0.9rem',
            outline: 'none',
          }}
          {...rest}
        >
          {children}
        </select>
      ) : (
        <input
          id={inputId}
          type={type}
          value={value ?? ''}
          onChange={onChange}
          disabled={disabled}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`form-input ${error ? 'input-error' : ''}`}
          style={{
            width: '100%',
            padding: '0.625rem 0.875rem',
            borderRadius: 'var(--radius-sm, 8px)',
            border: `1px solid ${error ? 'var(--color-error, #ef4444)' : 'var(--color-border, #e2e8f0)'}`,
            background: disabled ? 'var(--color-surface-2, #f1f5f9)' : 'var(--color-surface, #ffffff)',
            color: 'var(--color-text-primary, #0f172a)',
            fontSize: '0.9rem',
            outline: 'none',
            transition: 'border-color 0.15s ease',
          }}
          {...rest}
        />
      )}

      {error && (
        <p
          id={errorId}
          role="alert"
          style={{
            color: 'var(--color-error, #ef4444)',
            fontSize: '0.8rem',
            marginTop: '0.375rem',
            fontWeight: 500,
          }}
        >
          {error}
        </p>
      )}

      {!error && hint && (
        <p
          id={hintId}
          style={{
            color: 'var(--color-text-muted, #94a3b8)',
            fontSize: '0.8rem',
            marginTop: '0.375rem',
          }}
        >
          {hint}
        </p>
      )}
    </div>
  );
}

