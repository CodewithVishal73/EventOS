import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import clsx from 'clsx';
import styles from './WorkspaceSubNav.module.css';

export default function WorkspaceSubNav({ groups = [], currentTab, onSelect, basePath = '', className }) {
  const location = useLocation();

  return (
    <nav className={clsx(styles.sub, className)} aria-label="Workspace sections">
      {groups.map((grp, gIdx) => (
        <div key={grp.title || gIdx} className={styles.group}>
          {grp.title && <h4 className={styles.groupTitle}>{grp.title}</h4>}
          {grp.items.map((item) => {
            const isCurrent = currentTab ? currentTab === item.id : location.pathname.endsWith(`/${item.id}`);

            if (onSelect) {
              return (
                <button
                  key={item.id}
                  type="button"
                  className={clsx(styles.link, isCurrent && styles.cur)}
                  onClick={() => onSelect(item.id)}
                  aria-current={isCurrent ? 'page' : undefined}
                >
                  {item.label}
                </button>
              );
            }

            const to = item.to || (basePath ? `${basePath}/${item.id}` : item.id);
            return (
              <NavLink
                key={item.id}
                to={to}
                className={({ isActive }) => clsx(styles.link, (isActive || isCurrent) && styles.cur)}
                aria-current={isCurrent ? 'page' : undefined}
              >
                {item.label}
              </NavLink>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

