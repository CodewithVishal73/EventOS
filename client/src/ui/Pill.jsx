import clsx from 'clsx';
import styles from './Pill.module.css';

/**
 * Pill / state tag — front-desk design system
 * variant: 'in' | 'neutral' | 'on' | 'danger' | 'quiet' | 'live' | 'hackathon' | 'workshop' | 'fest' | 'conference'
 */
export default function Pill({ children, variant = 'neutral', className, ...props }) {
  const isLive = variant === 'live';
  return (
    <span className={clsx(styles.pill, styles[variant], className)} {...props}>
      {isLive && <span className={styles.liveDot} aria-hidden="true" />}
      {children}
    </span>
  );
}

/**
 * Maps raw status strings to pill variants.
 * Keeps the mapping in one place.
 */
export function statusVariant(status) {
  if (!status) return 'neutral';
  const s = String(status).toLowerCase();
  if (s === 'live') return 'live';
  if (['registered', 'checked_in', 'checkedin', 'published', 'open', 'valid', 'confirmed', 'active'].includes(s)) return 'in';
  if (['cancelled', 'rejected', 'failed', 'refunded', 'expired'].includes(s)) return 'danger';
  if (['draft', 'full', 'closed', 'waitlisted', 'pending', 'pending_approval', 'unpublished', 'completed'].includes(s)) return 'neutral';
  if (['starting_soon', 'changed', 'updated'].includes(s)) return 'on';
  return 'neutral';
}

/**
 * Maps event type strings to category pill variants.
 */
export function typeVariant(type) {
  if (!type) return 'neutral';
  const t = String(type).toLowerCase();
  if (['hackathon'].includes(t)) return 'hackathon';
  if (['workshop'].includes(t)) return 'workshop';
  if (['fest', 'cultural'].includes(t)) return 'fest';
  if (['conference', 'keynote'].includes(t)) return 'conference';
  return 'neutral';
}

/**
 * Maps raw status to human-readable label.
 */
export function statusLabel(status) {
  const map = {
    registered: 'Registered',
    checked_in: 'Checked in',
    checkedin: 'Checked in',
    published: 'Published',
    open: 'Open',
    live: 'Live now',
    valid: 'Valid',
    confirmed: 'Confirmed',
    active: 'Active',
    cancelled: 'Cancelled',
    rejected: 'Rejected',
    failed: 'Failed',
    refunded: 'Refunded',
    expired: 'Expired',
    draft: 'Draft',
    full: 'Full',
    closed: 'Closed',
    waitlisted: 'Waitlisted',
    pending: 'Pending',
    pending_approval: 'Pending approval',
    unpublished: 'Unpublished',
    completed: 'Past',
    starting_soon: 'Starting soon',
  };
  if (!status) return '';
  return map[String(status).toLowerCase()] || String(status);
}
