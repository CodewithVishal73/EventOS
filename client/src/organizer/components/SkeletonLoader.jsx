export default function SkeletonLoader({ count = 3, type = 'card' }) {
  const items = Array.from({ length: count });

  if (type === 'row') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', width: '100%' }}>
        {items.map((_, i) => (
          <div
            key={i}
            style={{
              height: '56px',
              borderRadius: 'var(--radius-sm, 8px)',
              background: 'linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%)',
              backgroundSize: '200% 100%',
              animation: 'skeletonPulse 1.5s infinite ease-in-out',
            }}
          />
        ))}
        <style>{`
          @keyframes skeletonPulse {
            0% { background-position: 200% 0; }
            100% { background-position: -200% 0; }
          }
        `}</style>
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
        gap: '1.25rem',
        width: '100%',
      }}
    >
      {items.map((_, i) => (
        <div
          key={i}
          style={{
            height: '180px',
            borderRadius: 'var(--radius-md, 12px)',
            background: 'linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%)',
            backgroundSize: '200% 100%',
            animation: 'skeletonPulse 1.5s infinite ease-in-out',
            border: '1px solid var(--color-border, #e2e8f0)',
          }}
        />
      ))}
      <style>{`
        @keyframes skeletonPulse {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
      `}</style>
    </div>
  );
}

