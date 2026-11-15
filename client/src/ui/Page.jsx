import React from 'react';
import clsx from 'clsx';
import TopBar from './TopBar';
import Footer from './Footer';
import styles from './Page.module.css';

export default function Page({
  children,
  topBarProps,
  footerProps,
  showTopBar = true,
  showFooter = true,
  variant = 'public', // 'public' | 'app'
  className,
  contentClassName,
}) {
  return (
    <div className={clsx(styles.page, styles[variant], className)}>
      {showTopBar && <TopBar variant={variant} {...topBarProps} />}
      <main className={clsx(styles.main, contentClassName)}>
        {children}
      </main>
      {showFooter && <Footer variant={variant} {...footerProps} />}
    </div>
  );
}

