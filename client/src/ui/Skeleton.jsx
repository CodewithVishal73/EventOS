import clsx from 'clsx';
import styles from './Skeleton.module.css';

/**
 * Skeleton — front-desk design system §7
 * Static paper-3 blocks in the shape of final content. No shimmer.
 */
export default function Skeleton({
  type = 'block',
  count = 1,
  width,
  height,
  style = {},
  className,
}) {
  const customStyle = {
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
    ...style,
  };

  if (type === 'row') {
    return (
      <div className={className}>
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className={styles.row}>
            <div className={styles.block} style={{ height: '36px', width: '56px' }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div className={styles.title} />
              <div className={styles.text} style={{ width: '40%' }} />
            </div>
            <div className={styles.block} style={{ height: '24px', width: '80px', borderRadius: '999px' }} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className={clsx(styles[type] || styles.block, className)}
          style={customStyle}
          aria-hidden="true"
        />
      ))}
    </>
  );
}

