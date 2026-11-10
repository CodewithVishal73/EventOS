import clsx from 'clsx';
import Pill, { statusVariant, statusLabel } from './Pill';
import styles from './Ticket.module.css';

/**
 * Ticket — front-desk signature component §8.2
 * Notched ink card, paper text, 2px dashed tear line, 24px cutouts,
 * white QR tile, mono ticket code, door copy.
 */
export default function Ticket({
  eventName,
  attendeeName,
  date,
  time,
  venue,
  status = 'valid',
  ticketCode,
  qrCode, // React element (e.g. SVG or Canvas or img data URL)
  inverted = false,
  reveal = false,
  doorText = 'Show this at the door.',
  className,
}) {
  return (
    <article
      className={clsx(
        styles.ticket,
        inverted && styles.inverted,
        reveal && styles.reveal,
        className
      )}
    >
      <div className={styles.main}>
        {eventName && <div className={styles.eventName}>{eventName}</div>}
        {attendeeName && <h2 className={styles.who}>{attendeeName}</h2>}
        
        <div className={styles.meta}>
          {(date || time) && (
            <div>
              {date}
              {date && time && ' · '}
              {time}
            </div>
          )}
          {venue && <div>{venue}</div>}
        </div>

        {status && (
          <div className={styles.pillRow}>
            <Pill variant={statusVariant(status)}>
              {statusLabel(status)}
            </Pill>
          </div>
        )}
      </div>

      <div className={styles.stub}>
        <div className={styles.qrWrapper}>
          {typeof qrCode === 'string' ? (
            <img src={qrCode} alt="Ticket QR code" />
          ) : (
            qrCode
          )}
        </div>
        {ticketCode && <span className={styles.code}>{ticketCode}</span>}
        {doorText && <p className={styles.doorPrompt}>{doorText}</p>}
      </div>
    </article>
  );
}

