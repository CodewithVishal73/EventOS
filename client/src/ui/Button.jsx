import clsx from 'clsx';
import styles from './Button.module.css';

/**
 * Button — front-desk design system
 * variant: 'primary' | 'secondary' | 'ghost' | 'danger'
 * size: 'sm' | 'md' | 'lg'
 * as: 'button' | 'a' (or any element via polymorphic prop)
 */
export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  full = false,
  fullWidth = false,
  loading = false,
  as: Tag = 'button',
  className,
  disabled,
  ...props
}) {
  const isFull = full || fullWidth;
  return (
    <Tag
      className={clsx(
        styles.btn,
        styles[variant],
        size !== 'md' && styles[size],
        isFull && styles.full,
        className
      )}
      disabled={Tag === 'button' ? disabled || loading : undefined}
      aria-disabled={Tag !== 'button' && (disabled || loading) ? true : undefined}
      {...props}
    >
      {loading && <span className={styles.spinner} aria-hidden="true" />}
      {children}
    </Tag>
  );
}

