import React from 'react';
import styles from './Ticket.module.css';

export default function Ticket({
  eventName = 'Event name',
  attendeeName = 'Your name',
  date = 'Date, time and place',
  status = 'Valid',
  ticketCode = 'EV-0000-0000',
  qrCode = null,
  inverted = false,
  className = '',
}) {
  return (
    <article className={`${styles.tk} ${inverted ? styles.inv : ''} ${className}`}>
      <div className={styles.main}>
        <span className={styles.m}>{eventName}</span>
        <h2 className={styles.who}>{attendeeName}</h2>
        <div className={styles.m}>{date}</div>
        <div style={{ marginTop: '16px' }}>
          <span className={`pill ${status.toLowerCase() === 'valid' ? 'in' : ''}`}>
            {status}
          </span>
        </div>
      </div>
      <div className={styles.stub}>
        <div className={styles.qr}>
          {qrCode || (
            <svg viewBox="0 0 21 21" shapeRendering="crispEdges" aria-hidden="true">
              <rect width="21" height="21" fill="#fff" />
              <g fill="#000">
                <path d="M0 0h7v7H0zM14 0h7v7h-7zM0 14h7v7H0z" />
              </g>
              <g fill="#fff">
                <path d="M1 1h5v5H1zM15 1h5v5h-5zM1 15h5v5H1z" />
              </g>
              <g fill="#000">
                <path d="M2 2h3v3H2zM16 2h3v3h-3zM2 16h3v3H2zM9 1h2v2H9zM8 4h1v2H8zM10 5h3v1h-3zM9 8h3v2H9zM13 8h2v1h-2zM16 9h4v2h-4zM8 11h2v3H8zM11 12h3v2h-3zM15 13h2v3h-2zM18 13h2v1h-2zM9 16h2v2H9zM12 17h3v1h-3zM16 18h4v2h-4zM11 19h3v1h-3z" />
              </g>
            </svg>
          )}
        </div>
        <div className={styles.code}>{ticketCode}</div>
        <div className={styles.m} style={{ fontSize: '13px' }}>Show this at the door.</div>
      </div>
    </article>
  );
}
