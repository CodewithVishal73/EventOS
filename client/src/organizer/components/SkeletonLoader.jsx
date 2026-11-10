import Skeleton from '../../ui/Skeleton';

export default function SkeletonLoader({ count = 3, type = 'card' }) {
  const items = Array.from({ length: count });

  if (type === 'row') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', width: '100%' }}>
        {items.map((_, i) => (
          <Skeleton key={i} height="56px" />
        ))}
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
        gap: 'var(--space-4)',
        width: '100%',
      }}
    >
      {items.map((_, i) => (
        <Skeleton key={i} height="180px" />
      ))}
    </div>
  );
}
