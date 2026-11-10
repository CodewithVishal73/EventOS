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

  const commonStyle = {
    width: '100%',
    padding: '8px 12px',
    borderRadius: 'var(--radius-sm)',
    border: `1px solid ${error ? 'var(--color-danger)' : 'var(--color-border)'}`,
    background: disabled ? 'var(--color-paper-2)' : 'var(--color-paper)',
    color: 'var(--color-ink)',
    fontSize: 'var(--text-sm)',
    outline: 'none',
  };

  return (
    <div className={`form-field ${className}`} style={{ marginBottom: 'var(--space-4)' }}>
      {label && (
        <label
          htmlFor={inputId}
          style={{
            display: 'block',
            fontSize: 'var(--text-xs)',
            fontWeight: 600,
            color: 'var(--color-ink)',
            marginBottom: '4px',
          }}
        >
          {label}
          {required && <span style={{ color: 'var(--color-danger)', marginLeft: '4px' }}>*</span>}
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
            ...commonStyle,
            resize: 'vertical',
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
          style={commonStyle}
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
          style={commonStyle}
          {...rest}
        />
      )}

      {error && (
        <p
          id={errorId}
          role="alert"
          style={{
            color: 'var(--color-danger)',
            fontSize: 'var(--text-xs)',
            marginTop: '4px',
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
            color: 'var(--color-muted)',
            fontSize: 'var(--text-xs)',
            marginTop: '4px',
          }}
        >
          {hint}
        </p>
      )}
    </div>
  );
}
