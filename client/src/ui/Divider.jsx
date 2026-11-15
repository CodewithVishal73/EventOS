import React from 'react';
import styles from './Divider.module.css';

export default function Divider({ label = 'or', className = '' }) {
  return (
    <div className={`${styles.divider} ${className}`}>
      {label && <span>{label}</span>}
    </div>
  );
}
