import React from 'react';
import { Link } from 'react-router-dom';
import LogoMark from './LogoMark';
import styles from './AuthLayout.module.css';

export default function AuthLayout({
  portal = 'attendee', // 'attendee' | 'organizer'
  title = 'Sign in',
  lead = 'Enter your details to continue to your tickets.',
  topLinkText = 'Create account',
  topLinkHref = '/register',
  errorSummary = null,
  altLinks = null,
  footerLinks = [
    { label: 'Terms', href: '/terms' },
    { label: 'Privacy', href: '/privacy' },
    { label: 'Help', href: '/help' },
  ],
  children,
}) {
  const isOrg = portal === 'organizer';

  return (
    <div className={styles.split}>
      {/* Left pane: centered form card */}
      <div className={styles.pane}>
        <header className={styles.ptop}>
          <Link to="/" className={styles.wm}>
            <LogoMark size={28} />
            <span>EventOS</span>
          </Link>
          {topLinkText && (
            <Link to={topLinkHref} className={styles.topBtn}>
              {topLinkText}
            </Link>
          )}
        </header>

        <div className={styles.formwrap}>
          <div className={styles.authCard}>
            <div className={styles.badgeRow}>
              {isOrg ? (
                <span className={styles.orgBadge}>Organizer Command</span>
              ) : (
                <span className={styles.attBadge}>Attendee Account</span>
              )}
            </div>

            <h1>{title}</h1>
            {lead && <p className={styles.lead}>{lead}</p>}

            {errorSummary?.title && (
              <div className={styles.errorBox} role="alert">
                {errorSummary.title}
              </div>
            )}

            {children}

            {altLinks && <div className={styles.altWrap}>{altLinks}</div>}
          </div>
        </div>

        <footer className={styles.pfoot}>
          {footerLinks.map((f, i) => (
            <Link key={i} to={f.href}>
              {f.label}
            </Link>
          ))}
        </footer>
      </div>

      {/* Right pane: clean, authentic editorial showcase */}
      <aside className={styles.panel} aria-hidden="true">
        <div className={styles.panelContent}>
          {isOrg ? (
            <>
              <h2>Run the day from one screen.</h2>
              <p className={styles.panelLead}>
                Publish agendas, set capacity limits, and check attendees in at the door with sub-second camera scanning.
              </p>

              <div className={styles.previewBox}>
                <div className={styles.previewTop}>
                  <span className={styles.previewTitle}>Annual Systems Conference</span>
                  <span className={styles.gatePill}>
                    Live Gate 1
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: 600 }}>
                  <span>Checked In</span>
                  <span>142 / 200 (71%)</span>
                </div>
                <div className={styles.progressBar}>
                  <div className={styles.progressFill} style={{ width: '71%' }} />
                </div>
                <div style={{ fontSize: '12px', color: 'var(--muted, #5E6068)', marginTop: '2px' }}>
                  Auditorium Hall A • Instant Verification Ready
                </div>
              </div>

              <ul className={styles.featureList}>
                <li>
                  <span className={`${styles.iconDot} ${styles.iconDotBlue}`}>✓</span> Sub-second camera QR scanning at every door
                </li>
                <li>
                  <span className={styles.iconDot}>✓</span> High reliability with cached gate rosters
                </li>
                <li>
                  <span className={`${styles.iconDot} ${styles.iconDotBlue}`}>✓</span> Automated waitlists, capacity caps and attendee sync
                </li>
              </ul>
            </>
          ) : (
            <>
              <h2>Your pass stays with you.</h2>
              <p className={styles.panelLead}>
                Show it on your phone or on paper. Gates verify instantly for smooth entry.
              </p>

              <div className={styles.previewBox}>
                <div className={styles.previewTop}>
                  <span className={styles.previewTitle}>Annual Systems & Design Conference</span>
                  <span className={styles.gatePill} style={{ color: '#04582C', background: '#D8F5E4', borderColor: '#04582C' }}>
                    Active Pass
                  </span>
                </div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink, #0F0F10)' }}>
                  Main Auditorium, Block 4
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--muted, #5E6068)', marginTop: '4px' }}>
                  <span>Code: EV-8492-9104</span>
                  <span>Instant Verification</span>
                </div>
              </div>

              <ul className={styles.featureList}>
                <li>
                  <span className={styles.iconDot}>✓</span> Instant pass issuance with signed verification code
                </li>
                <li>
                  <span className={`${styles.iconDot} ${styles.iconDotBlue}`}>✓</span> Interactive venue maps and personalized MyDay agenda
                </li>
                <li>
                  <span className={styles.iconDot}>✓</span> Zero battery drain with clean, lightweight interface
                </li>
              </ul>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
