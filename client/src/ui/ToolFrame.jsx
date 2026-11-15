import React from 'react';
import clsx from 'clsx';
import styles from './ToolFrame.module.css';

export function ToolToolbar({ children, className }) {
  return <div className={clsx(styles.tb, className)}>{children}</div>;
}

export function ToolDivider() {
  return <div className={styles.divider} aria-hidden="true" />;
}

export function ToolCanvas({ children, className }) {
  return <div className={clsx(styles.canvas, className)}>{children}</div>;
}

export function ToolSidebar({ children, className }) {
  return <aside className={clsx(styles.sidebar, className)}>{children}</aside>;
}

export default function ToolFrame({ toolbar, canvas, sidebar, className }) {
  return (
    <div className={className}>
      {toolbar && <ToolToolbar>{toolbar}</ToolToolbar>}
      <div className={styles.tool}>
        <ToolCanvas>{canvas}</ToolCanvas>
        {sidebar && <ToolSidebar>{sidebar}</ToolSidebar>}
      </div>
    </div>
  );
}

