import React from 'react';
import clsx from 'clsx';
import styles from './RegistrationWell.module.css';

/**
 * RegistrationWell — Front Desk design system section 8
 * Covers registration states: registered, open, waitlist, closed, cancelled.
 */
export default function RegistrationWell({
  state = 'open', // 'registered' | 'open' | 'waitlist' | 'closed' | 'cancelled'
  spotsLeft,
  doorTime = '08:45',
  onRegister,
  onViewTicket,
  onAddToCalendar,
  onJoinWaitlist,
  ticketHref = '#',
  className,
}) {
  if (state === 'registered') {
    return (
      <div className={clsx(styles.well, className)}>
        <span className="pill in">Registered</span>
        <h3 className={styles.title}>You are in.</h3>
        <p className={styles.copy}>
          Doors open at {doorTime}. Show your ticket at the entrance.
        </p>
        <div className={styles.actions}>
          <a
            className="btn p"
            href={ticketHref}
            onClick={onViewTicket ? (e) => { e.preventDefault(); onViewTicket(); } : undefined}
          >
            View ticket
          </a>
          <button
            type="button"
            className="btn"
            onClick={onAddToCalendar}
          >
            Add to calendar
          </button>
        </div>
      </div>
    );
  }

  if (state === 'waitlist') {
    return (
      <div className={clsx(styles.well, className)}>
        <span className="pill out">Full</span>
        <h3 className={styles.title}>Event is full.</h3>
        <p className={styles.copy}>
          Join the waitlist and we will notify you if a spot opens up.
        </p>
        <div className={styles.actions}>
          <button
            type="button"
            className="btn p"
            onClick={onJoinWaitlist}
          >
            Join waitlist
          </button>
        </div>
      </div>
    );
  }

  if (state === 'closed') {
    return (
      <div className={clsx(styles.well, className)}>
        <span className="pill out">Closed</span>
        <h3 className={styles.title}>Registration closed.</h3>
        <p className={styles.copy}>
          Registration for this event has ended.
        </p>
      </div>
    );
  }

  if (state === 'cancelled') {
    return (
      <div className={clsx(styles.well, className)}>
        <span className="pill bad">Cancelled</span>
        <h3 className={styles.title}>Event cancelled.</h3>
        <p className={styles.copy}>
          This event has been cancelled by the organizer.
        </p>
      </div>
    );
  }

  // Default: open
  return (
    <div className={clsx(styles.well, className)}>
      {spotsLeft !== undefined && spotsLeft !== null && (
        <span className="pill">{spotsLeft} spots left</span>
      )}
      <h3 className={styles.title}>Open for registration.</h3>
      <p className={styles.copy}>
        Reserve your spot to receive an entrance ticket on your phone.
      </p>
      <div className={styles.actions}>
        <button
          type="button"
          className="btn p"
          onClick={onRegister}
        >
          Register for event
        </button>
      </div>
    </div>
  );
}

