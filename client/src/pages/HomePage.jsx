import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import { formatMoney } from '../lib/currency';
import { useAuth } from '../context/AuthContext';
import EventCard from '../ui/EventCard';
import Pill from '../ui/Pill';
import CategoryArtwork from '../ui/CategoryArtwork';
import styles from './HomePage.module.css';

export default function HomePage() {
  const { user } = useAuth();
  const [upcomingEvents, setUpcomingEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const railRef = useRef(null);

  useEffect(() => {
    document.title = 'EventOS — Every detail of your event, in one place';
  }, []);

  useEffect(() => {
    let mounted = true;
    api.get('/events', { params: { limit: 12 } })
      .then((res) => {
        if (mounted && res.data?.success && Array.isArray(res.data.data)) {
          setUpcomingEvents(res.data.data);
        }
      })
      .catch(() => {
        if (mounted) setUpcomingEvents([]);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const scrollRail = (direction) => {
    if (railRef.current) {
      const offset = direction === 'left' ? -320 : 320;
      railRef.current.scrollBy({ left: offset, behavior: 'smooth' });
    }
  };

  const displayName = user?.name || 'Pass Holder';

  return (
    <main>
      <div className={styles.wrap}>
        {/* ── 1. Hero Section ── */}
        <section className={styles.hs}>
          <div>
            <h1>
              Every detail<br />
              of your<br />
              event,<br />
              <span className={styles.hl}>in one place.</span>
            </h1>
            <p>
              Organizers publish the agenda, venue and registration. Attendees turn in and get a ticket.
            </p>
            <div className={styles.ctas}>
              <Link to="/events" className="btn p">
                Create an event
              </Link>
              <Link to="/organizer/signup" className="btn">
                Organize an event
              </Link>
            </div>
          </div>

          {/* Drifting poster columns */}
          <div className={styles.cols} aria-hidden="true">
            {/* Column 1 */}
            <div className={`${styles.c} ${styles.c1}`}>
              <div className={`${styles.miniPoster} cat-conference`}>
                <div className={styles.pc}>Conference</div>
                <CategoryArtwork category="conference" className={styles.art} />
              </div>
              <div className={`${styles.miniPoster} cat-festival`}>
                <div className={styles.pc}>Festival</div>
                <CategoryArtwork category="festival" className={styles.art} />
              </div>
              <div className={`${styles.miniPoster} cat-sports`}>
                <div className={styles.pc}>Sports</div>
                <CategoryArtwork category="sports" className={styles.art} />
              </div>
              {/* Duplicate for infinite loop */}
              <div className={`${styles.miniPoster} cat-conference`}>
                <div className={styles.pc}>Conference</div>
                <CategoryArtwork category="conference" className={styles.art} />
              </div>
              <div className={`${styles.miniPoster} cat-festival`}>
                <div className={styles.pc}>Festival</div>
                <CategoryArtwork category="festival" className={styles.art} />
              </div>
              <div className={`${styles.miniPoster} cat-sports`}>
                <div className={styles.pc}>Sports</div>
                <CategoryArtwork category="sports" className={styles.art} />
              </div>
            </div>

            {/* Column 2 */}
            <div className={`${styles.c} ${styles.c2}`}>
              <div className={`${styles.miniPoster} cat-hackathon`}>
                <div className={styles.pc}>Hackathons</div>
                <CategoryArtwork category="hackathon" className={styles.art} />
              </div>
              <div className={`${styles.miniPoster} cat-concert`}>
                <div className={styles.pc}>Concerts</div>
                <CategoryArtwork category="concert" className={styles.art} />
              </div>
              <div className={`${styles.miniPoster} cat-other`}>
                <div className={styles.pc}>Meetups</div>
                <CategoryArtwork category="other" className={styles.art} />
              </div>
              {/* Duplicate for infinite loop */}
              <div className={`${styles.miniPoster} cat-hackathon`}>
                <div className={styles.pc}>Hackathons</div>
                <CategoryArtwork category="hackathon" className={styles.art} />
              </div>
              <div className={`${styles.miniPoster} cat-concert`}>
                <div className={styles.pc}>Concerts</div>
                <CategoryArtwork category="concert" className={styles.art} />
              </div>
              <div className={`${styles.miniPoster} cat-other`}>
                <div className={styles.pc}>Meetups</div>
                <CategoryArtwork category="other" className={styles.art} />
              </div>
            </div>

            {/* Column 3 */}
            <div className={`${styles.c} ${styles.c3}`}>
              <div className={`${styles.miniPoster} cat-sports`}>
                <div className={styles.pc}>Sports</div>
                <CategoryArtwork category="sports" className={styles.art} />
              </div>
              <div className={`${styles.miniPoster} cat-workshop`}>
                <div className={styles.pc}>Workshops</div>
                <CategoryArtwork category="workshop" className={styles.art} />
              </div>
              <div className={`${styles.miniPoster} cat-festival`}>
                <div className={styles.pc}>Festivals</div>
                <CategoryArtwork category="festival" className={styles.art} />
              </div>
              {/* Duplicate for infinite loop */}
              <div className={`${styles.miniPoster} cat-sports`}>
                <div className={styles.pc}>Sports</div>
                <CategoryArtwork category="sports" className={styles.art} />
              </div>
              <div className={`${styles.miniPoster} cat-workshop`}>
                <div className={styles.pc}>Workshops</div>
                <CategoryArtwork category="workshop" className={styles.art} />
              </div>
              <div className={`${styles.miniPoster} cat-festival`}>
                <div className={styles.pc}>Festivals</div>
                <CategoryArtwork category="festival" className={styles.art} />
              </div>
            </div>
          </div>
        </section>

        {/* ── 2. Whatever you are putting on. ── */}
        <section className={styles.sx}>
          <h2>Whatever you are putting on.</h2>
          <p className={styles.sub2}>
            Conferences, workshops, hackathons, concerts, festivals and sports days.
          </p>

          <div className={styles.tiles}>
            <Link to="/events?category=conference" className={`${styles.tile2} cat-conference`}>
              <CategoryArtwork category="conference" className={styles.art} />
              <b>Conferences</b>
            </Link>

            <Link to="/events?category=workshop" className={`${styles.tile2} cat-workshop`}>
              <CategoryArtwork category="workshop" className={styles.art} />
              <b>Workshops</b>
            </Link>

            <Link to="/events?category=hackathon" className={`${styles.tile2} cat-hackathon`}>
              <CategoryArtwork category="hackathon" className={styles.art} />
              <b>Hackathons</b>
            </Link>

            <Link to="/events?category=concert" className={`${styles.tile2} cat-concert`}>
              <CategoryArtwork category="concert" className={styles.art} />
              <b>Concerts</b>
            </Link>

            <Link to="/events?category=festival" className={`${styles.tile2} cat-festival`}>
              <CategoryArtwork category="festival" className={styles.art} />
              <b>Festivals</b>
            </Link>

            <Link to="/events?category=sports" className={`${styles.tile2} cat-sports`}>
              <CategoryArtwork category="sports" className={styles.art} />
              <b>Sports</b>
            </Link>

            <Link to="/events?category=other" className={`${styles.tile2} cat-other`}>
              <CategoryArtwork category="other" className={styles.art} />
              <b>Meetups</b>
            </Link>

            <Link to="/events?category=webinar" className={`${styles.tile2} cat-webinar`}>
              <CategoryArtwork category="webinar" className={styles.art} />
              <b>Webinars</b>
            </Link>
          </div>
        </section>

        {/* ── 3. Coming up Rail ── */}
        <section className={styles.sx}>
          <div className={styles.rhead}>
            <div>
              <h2>Coming up</h2>
              <p className={styles.sub2}>Upcoming events on the platform</p>
            </div>
            <div className={styles.arrows}>
              <button
                type="button"
                className={styles.arrowBtn}
                onClick={() => scrollRail('left')}
                aria-label="Previous events"
              >
                &lsaquo;
              </button>
              <button
                type="button"
                className={styles.arrowBtn}
                onClick={() => scrollRail('right')}
                aria-label="Next events"
              >
                &rsaquo;
              </button>
            </div>
          </div>

          <div className={styles.rail} ref={railRef}>
            {upcomingEvents.length > 0 ? (
              upcomingEvents.map((ev, idx) => {
                const d = ev.startDate ? new Date(ev.startDate) : null;
                const day = d ? String(d.getDate()).padStart(2, '0') : '12';
                const weekday = d ? d.toLocaleDateString(undefined, { weekday: 'long' }) : 'Thursday';
                const timeFormatted = d ? d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '09:30 AM';
                const venueName = typeof ev.venue === 'object' ? ev.venue?.name : ev.venue || 'Main Auditorium, Block A';

                return (
                  <div key={ev._id} className={styles.railCard}>
                    <EventCard
                      to={`/events/${ev._id}`}
                      category={ev.eventType}
                      day={day}
                      weekday={weekday}
                      title={ev.name}
                      time={timeFormatted ? `${timeFormatted} IST` : ''}
                      venue={venueName}
                      coverUrl={ev.coverImage || null}
                      index={idx}
                      pill={
                        ev.status === 'live' ? (
                          <Pill variant="live">Live now</Pill>
                        ) : ev.isPaid && ev.price > 0 ? (
                          <Pill variant="neutral">{formatMoney(ev.price, ev.currency)}</Pill>
                        ) : (
                          <Pill variant="in">Free</Pill>
                        )
                      }
                    />
                  </div>
                );
              })
            ) : !loading ? (
              <p style={{ color: 'var(--muted)', padding: '24px 0' }}>
                No upcoming events scheduled right now. Check back soon or organize your own!
              </p>
            ) : (
              <p style={{ color: 'var(--muted)', padding: '24px 0' }}>Loading events...</p>
            )}
          </div>
        </section>

        {/* ── 4. See it the way your attendees do. ── */}
        <section className={styles.sx}>
          <h2>See it the way your attendees do.</h2>

          {/* Row 1: Find the right event */}
          <div className={styles.tour}>
            <div>
              <h3>Find the right event</h3>
              <p>Browse by type, date and place. Pick any card for the sheet.</p>
            </div>

            <div className={styles.frame}>
              <div className={styles.bar2}>
                <i />
                <i />
                <i />
              </div>
              <div className={styles.in2}>
                <div className={styles.mg}>
                  <div className={`${styles.miniFramePoster} cat-conference`}>
                    <div className={styles.pc}>Conference</div>
                    <CategoryArtwork category="conference" className={styles.art} />
                    <div>
                      <div className={styles.num}>12</div>
                      <div className={styles.mo}>Thursday</div>
                    </div>
                  </div>

                  <div className={`${styles.miniFramePoster} cat-hackathon`}>
                    <div className={styles.pc}>Hackathons</div>
                    <CategoryArtwork category="hackathon" className={styles.art} />
                    <div>
                      <div className={styles.num}>21</div>
                      <div className={styles.mo}>Saturday</div>
                    </div>
                  </div>

                  <div className={`${styles.miniFramePoster} cat-concert`}>
                    <div className={styles.pc}>Concerts</div>
                    <CategoryArtwork category="concert" className={styles.art} />
                    <div>
                      <div className={styles.num}>05</div>
                      <div className={styles.mo}>Sunday</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Row 2: Run the day from one screen */}
          <div className={`${styles.tour} ${styles.rev}`}>
            <div className={styles.frame}>
              <div className={styles.bar2}>
                <i />
                <i />
                <i />
              </div>
              <div className={`${styles.in2} ${styles.mini2}`}>
                <div className={styles.bigOk}>
                  <b>Checked in</b>
                  <span>142 / 200</span>
                </div>
                <div className={styles.r2}>
                  <span>{user?.name || 'Main Hall Pass #142'}</span>
                  <span className="pill in">Checked in</span>
                </div>
                <div className={styles.r2}>
                  <span>Auditorium Pass #141</span>
                  <span className="pill in">Checked in</span>
                </div>
                <div className={styles.r2}>
                  <span>Reserved Entry #143</span>
                  <span className="pill">Registered</span>
                </div>
              </div>
            </div>

            <div>
              <h3>Run the day from one screen</h3>
              <p>Scan tickets at every gate. Keep an eye on capacity. Handle exceptions at the door.</p>
            </div>
          </div>
        </section>

        {/* ── 5. Audience Blocks ── */}
        <section className={styles.sx}>
          <div className={styles.blocks}>
            <div className={`${styles.blk} ${styles.b1}`}>
              <div>
                <h3>For organizers</h3>
                <ul>
                  <li>Create events and publish the agenda</li>
                  <li>Open registration with a capacity and waitlist</li>
                  <li>Check people in at the door</li>
                </ul>
              </div>
              <Link to="/organizer/signup" className="btn yellow">
                Create an organizer account
              </Link>
            </div>

            <div className={`${styles.blk} ${styles.b2}`}>
              <div>
                <h3>For attendees</h3>
                <ul>
                  <li>Find events by type, date and place</li>
                  <li>Register and get your ticket</li>
                  <li>Use event summaries and maps</li>
                </ul>
              </div>
              <Link to="/events" className="btn black">
                Browse events
              </Link>
            </div>
          </div>
        </section>

        {/* ── 6. Questions FAQ ── */}
        <section className={styles.sx}>
          <h2>Questions</h2>
          <div className={styles.faq}>
            <details open>
              <summary>Do I need an account to browse events?</summary>
              <p>No. You can browse public events without one. You need an account to register.</p>
            </details>
            <details>
              <summary>What happens if an event is full?</summary>
              <p>If the organizer turned on a waitlist, you can join it and you will be notified when a spot opens up.</p>
            </details>
            <details>
              <summary>How do organizers check people in?</summary>
              <p>By scanning the ticket's QR code with any mobile camera, or by searching attendee names directly in the live check-in roster.</p>
            </details>
          </div>
        </section>

        {/* ── 7. CTA Banner ── */}
        <div className={styles.cta2}>
          <h2>Run your own event.</h2>
          <Link to="/organizer/signup" className="btn yellow">
            Create an organizer account
          </Link>
        </div>
      </div>
    </main>
  );
}
