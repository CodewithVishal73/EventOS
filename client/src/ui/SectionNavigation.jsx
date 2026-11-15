import React, { useState, useEffect } from 'react';
import clsx from 'clsx';
import styles from './SectionNavigation.module.css';

export default function SectionNavigation({ sections = [], activeId, onSelect, className }) {
  const [currentId, setCurrentId] = useState(activeId || (sections[0]?.id || ''));

  useEffect(() => {
    if (activeId) {
      setCurrentId(activeId);
      return;
    }

    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      return;
    }

    // IntersectionObserver to auto-update activeId on scroll
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setCurrentId(entry.target.id);
          }
        });
      },
      { rootMargin: '-20% 0px -70% 0px' }
    );

    sections.forEach((sec) => {
      const el = document.getElementById(sec.id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [sections, activeId]);

  const handleClick = (id, e) => {
    e.preventDefault();
    setCurrentId(id);
    if (onSelect) {
      onSelect(id);
    } else {
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
      }
    }
  };

  return (
    <nav className={clsx(styles.snav, className)} aria-label="Page sections">
      {sections.map((sec) => (
        <a
          key={sec.id}
          href={`#${sec.id}`}
          className={clsx(styles.link, currentId === sec.id && styles.cur)}
          onClick={(e) => handleClick(sec.id, e)}
          aria-current={currentId === sec.id ? 'true' : undefined}
        >
          {sec.label}
        </a>
      ))}
    </nav>
  );
}

