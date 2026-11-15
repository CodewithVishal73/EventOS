import React, { useState } from 'react';
import clsx from 'clsx';
import styles from './Accordion.module.css';

export function AccordionItem({ title, children, defaultOpen = false, className }) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className={clsx(styles.item, className)}>
      <div
        role="button"
        tabIndex={0}
        aria-expanded={isOpen}
        className={styles.summary}
        onClick={() => setIsOpen(!isOpen)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsOpen(!isOpen);
          }
        }}
      >
        <span>{title}</span>
        <span className={clsx(styles.icon)} aria-hidden="true">
          {isOpen ? '−' : '+'}
        </span>
      </div>
      <div className={clsx(styles.bodyWrapper, isOpen && styles.open)}>
        <div className={styles.bodyInner}>
          <div className={styles.content}>{children}</div>
        </div>
      </div>
    </div>
  );
}

export default function Accordion({ items = [], children, className }) {
  return (
    <div className={clsx(styles.faq, className)}>
      {items.length > 0
        ? items.map((item, idx) => (
            <AccordionItem key={item.id || idx} title={item.title} defaultOpen={item.defaultOpen}>
              {item.content}
            </AccordionItem>
          ))
        : children}
    </div>
  );
}

