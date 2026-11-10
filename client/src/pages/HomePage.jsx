import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import Button from '../ui/Button';
import Pill from '../ui/Pill';
import Ticket from '../ui/Ticket';
import RuledListRow from '../ui/RuledListRow';
import styles from './HomePage.module.css';

export default function HomePage() {
  const { user, isOrganizer } = useAuth();
  const isOnline = useOnlineStatus();

  return (
    <div>
      {/* Hero Section */}
      <div className="container-public">
        <section className={styles.hero}>
          <div>
            <h1 className={styles.heroTitle}>
              Every detail of your event, in one place.
            </h1>
            <p className={styles.heroLead}>
              Organizers publish the agenda, venue and registration.
              Attendees register, receive a signed ticket, and keep it on their phone.
            </p>
            <div className={styles.heroActions}>
              <Button as={Link} to="/events" variant="primary" size="lg">
                Browse events
              </Button>
              {!user ? (
                <Button as={Link} to="/organizer/signup" variant="secondary" size="lg">
                  Organize an event
                </Button>
              ) : isOrganizer ? (
                <Button as={Link} to="/organizer/dashboard" variant="secondary" size="lg">
                  Organizer workspace
                </Button>
              ) : (
                <Button as={Link} to="/my-tickets" variant="secondary" size="lg">
                  View my tickets
                </Button>
              )}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--color-muted)', marginBottom: 'var(--space-xs)' }}>
              Upcoming events
            </div>
            <ul className="ruled-list">
              <RuledListRow
                day="14"
                weekday="Sat"
                title="Systems Engineering Conference"
                detail="10:00 to 17:00 IST · Main Auditorium"
                pill={<Pill variant="in">Open</Pill>}
                to="/events"
              />
              <RuledListRow
                day="18"
                weekday="Wed"
                title="Campus Hackathon 2026"
                detail="09:00 IST · Technology Block · 48 hours"
                pill={<Pill variant="in">Open</Pill>}
                to="/events"
              />
              <RuledListRow
                day="24"
                weekday="Tue"
                title="Design Systems Workshop"
                detail="14:00 to 17:30 IST · Room 302"
                pill={<Pill variant="neutral">Waitlist</Pill>}
                to="/events"
              />
            </ul>
          </div>
        </section>
      </div>

      {/* Signature Ink Band with Inverted Ticket */}
      <section className={styles.band}>
        <div className="container-public">
          <div className={styles.bandRow}>
            <div>
              <h2 className={styles.bandTitle}>
                At the door, show your ticket.
              </h2>
              <p className={styles.bandText}>
                Staff scan the code on your phone or on paper. You are in.
                Tickets are cryptographically signed and verify instantly, even without network connection.
              </p>
            </div>
            <div>
              <Ticket
                eventName="Systems Engineering Conference"
                attendeeName="Aarav Sharma"
                date="Sat 14 March 2026"
                time="10:00 IST"
                venue="Main Auditorium, Block B"
                status="valid"
                ticketCode="EV-7K4Q-92MD"
                inverted={true}
                qrCode={
                  <svg viewBox="0 0 21 21" style={{ width: '100%', display: 'block' }} aria-hidden="true">
                    <rect width="21" height="21" fill="var(--color-paper)" />
                    <g fill="var(--color-ink)">
                      <path d="M0 0h7v7H0zM14 0h7v7h-7zM0 14h7v7H0z" />
                      <path d="M2 2h3v3H2zM16 2h3v3h-3zM2 16h3v3H2z" />
                      <path d="M9 1h2v2H9zM8 4h1v2H8zM10 5h3v1h-3zM9 8h3v2H9zM13 8h2v1h-2zM16 9h4v2h-4zM8 11h2v3H8zM11 12h3v2h-3zM15 13h2v3h-2zM18 13h2v1h-2zM9 16h2v2H9zM12 17h3v1h-3zM16 18h4v2h-4zM11 19h3v1h-3z" />
                    </g>
                  </svg>
                }
              />
            </div>
          </div>
        </div>
      </section>

      {/* Three Audience Columns */}
      <div className="container-public">
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Built for campus event operations</h2>
          <p className={styles.sectionDesc}>
            From registrations and custom entry requirements to door scanning and incident reports.
          </p>

          <div className={styles.columns}>
            <div>
              <h3 className={styles.colTitle}>Registration and tickets</h3>
              <p className={styles.colText}>
                Create forms with custom fields, ticket tiers, and capacity limits.
                Every attendee receives an offline-verifiable pass immediately upon registration.
              </p>
            </div>
            <div>
              <h3 className={styles.colTitle}>Door check-in</h3>
              <p className={styles.colText}>
                Scan passes in fractions of a second using any phone camera.
                Check-ins process locally on the device when campus Wi-Fi drops and sync when reconnected.
              </p>
            </div>
            <div>
              <h3 className={styles.colTitle}>Live agenda and dispatch</h3>
              <p className={styles.colText}>
                Keep attendees informed with live Now and Next schedule indicators.
                Organizers track incidents across zones and deploy volunteers in real time.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
