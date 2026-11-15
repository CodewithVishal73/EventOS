import React from 'react';
import clsx from 'clsx';
import styles from './Container.module.css';

export default function Container({
  children,
  size = 'public', // 'public' (1160px) | 'app' (1320px) | 'form' (400-640px) | 'reading' (68ch) | 'settings' (900px)
  className,
  as: Component = 'div',
  ...props
}) {
  return (
    <Component
      className={clsx(styles.container, styles[size], className)}
      {...props}
    >
      {children}
    </Component>
  );
}

