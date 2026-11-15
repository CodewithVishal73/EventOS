import React from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import LogoMark from './LogoMark';
import styles from './Footer.module.css';

export default function Footer({
  className,
  variant = 'rich', // 'rich' by default for the new visual identity
}) {
  if (variant === 'auth') {
    return (
      <footer className={clsx(styles.footer, styles.auth, className)} role="contentinfo">
        <div className={styles.inner}>
          <div className={styles.links}>
            <Link to="/terms" className={styles.link}>Terms</Link>
            <Link to="/privacy" className={styles.link}>Privacy</Link>
            <Link to="/help" className={styles.link}>Help</Link>
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className={clsx(styles.foot2, className)} role="contentinfo">
      <div className={styles.wrap}>
        <div className={styles.fcols}>
          <div>
            <Link to="/" className={styles.wm}>
              <LogoMark size={28} />
              <span>EventOS</span>
            </Link>
            <p className={styles.tagline}>
              Events, registration and check-in in one place.
            </p>
          </div>
          <div>
            <h4>Product</h4>
            <Link to="/events">Discover events</Link>
            <Link to="/login">Sign in</Link>
            <Link to="/register">Create an account</Link>
          </div>
          <div>
            <h4>Organizers</h4>
            <Link to="/organizer/login">Organizer sign in</Link>
            <Link to="/organizer/signup">Create an organizer account</Link>
          </div>
          <div>
            <h4>Help</h4>
            <Link to="/help">Help</Link>
            <Link to="/terms">Terms</Link>
            <Link to="/privacy">Privacy</Link>
          </div>
        </div>
        <div className={styles.bottomBar}>
          <span>© {new Date().getFullYear()} EventOS. All rights reserved.</span>
        </div>
      </div>
    </footer>
  );
}
