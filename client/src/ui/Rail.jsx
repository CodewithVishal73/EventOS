import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import clsx from 'clsx';
import styles from './Rail.module.css';

export default function Rail({ title, lead, children, className }) {
  const railRef = useRef(null);

  const scrollPrev = () => {
    if (railRef.current) {
      railRef.current.scrollBy({ left: -280, behavior: 'smooth' });
    }
  };

  const scrollNext = () => {
    if (railRef.current) {
      railRef.current.scrollBy({ left: 280, behavior: 'smooth' });
    }
  };

  return (
    <div className={clsx(styles.railContainer, className)}>
      {(title || lead) && (
        <div className={styles.rhead}>
          <div>
            {title && <h2>{title}</h2>}
            {lead && <p className="lead2" style={{ margin: '12px 0 0', color: 'var(--color-muted)' }}>{lead}</p>}
          </div>
          <div className={styles.arrows}>
            <button
              type="button"
              className={styles.arrowBtn}
              onClick={scrollPrev}
              aria-label="Previous items"
            >
              <ChevronLeft size={20} strokeWidth={1.5} />
            </button>
            <button
              type="button"
              className={styles.arrowBtn}
              onClick={scrollNext}
              aria-label="Next items"
            >
              <ChevronRight size={20} strokeWidth={1.5} />
            </button>
          </div>
        </div>
      )}
      <div className={styles.rail} ref={railRef} tabIndex={0} role="region" aria-label={title || 'Item rail'}>
        {React.Children.map(children, (child) => (
          <div className={styles.railItem}>{child}</div>
        ))}
      </div>
    </div>
  );
}

