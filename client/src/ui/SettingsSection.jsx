import React from 'react';
import styles from './SettingsSection.module.css';

export default function SettingsSection({
  title = '',
  description = '',
  children,
  className = '',
}) {
  return (
    <section className={`${styles.sect} ${className}`}>
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      <div>
        {children}
      </div>
    </section>
  );
}
