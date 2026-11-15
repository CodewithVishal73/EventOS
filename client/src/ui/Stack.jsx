import React from 'react';
import clsx from 'clsx';
import styles from './Stack.module.css';

export default function Stack({
  children,
  gap = '16', // '8' | '16' | '24' | '40' | '64'
  className,
  as: Component = 'div',
  ...props
}) {
  return (
    <Component
      className={clsx(styles.stack, styles[`gap${gap}`], className)}
      {...props}
    >
      {children}
    </Component>
  );
}

