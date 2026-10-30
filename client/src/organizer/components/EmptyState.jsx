export default function EmptyState({
  icon = '📭',
  title = 'No items found',
  description = 'There are no items to display right now.',
  action = null,
  style = {},
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '3rem 1.5rem',
        textAlign: 'center',
        background: 'var(--color-surface, #ffffff)',
        borderRadius: 'var(--radius-md, 12px)',
        border: '1px dashed var(--color-border, #e2e8f0)',
        ...style,
      }}
    >
      <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem', lineHeight: 1 }}>{icon}</div>
      <h3
        style={{
          fontSize: '1.05rem',
          fontWeight: 700,
          color: 'var(--color-text-primary, #0f172a)',
          marginBottom: '0.35rem',
        }}
      >
        {title}
      </h3>
      <p
        style={{
          fontSize: '0.875rem',
          color: 'var(--color-text-secondary, #64748b)',
          maxWidth: '400px',
          marginBottom: action ? '1.25rem' : 0,
        }}
      >
        {description}
      </p>
      {action && <div>{action}</div>}
    </div>
  );
}

