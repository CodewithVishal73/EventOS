import React from 'react';
import clsx from 'clsx';
import styles from './Cluster.module.css';

export default function Cluster({
  children,
  gap = '8', // '8' | '12' | '16' | '24'
  align = 'center',
  justify = 'flex-start',
  className,
  as: Component = 'div',
  ...props
}) {
  return (
    <Component
      className={clsx(
        styles.cluster,
        styles[`gap${gap}`],
        styles[`align_${align}`],
        styles[`justify_${justify}`],
        className
      )}
      {...props}
    >
      {children}
    </Component>
  );
}

