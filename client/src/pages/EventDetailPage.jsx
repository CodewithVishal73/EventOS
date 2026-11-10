import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../lib/api';
import { getEventPack, saveEventPack, deleteEventPack } from '../lib/db';
import { verifyEventPack } from '../lib/verify';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import DateHeader from '../ui/DateHeader';
import AgendaBoard from '../ui/AgendaBoard';
import Button from '../ui/Button';
import Pill, { statusVariant, statusLabel } from '../ui/Pill';
import EmptyState from '../ui/EmptyState';
import Skeleton from '../ui/Skeleton';
import MapPicker from '../organizer/components/MapPicker';
import EventAssistant from '../components/EventAssistant';
import styles from './EventDetailPage.module.css';

export default function EventDetailPage() {
  const { id } = useParams();
  const isOnline = useOnlineStatus();
  const { user } = useAuth();
  const toast = useToast();

  const [event, setEvent] = useState(null);
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Registration state
  const [isRegistered, setIsRegistered] = useState(false);
  const [registrationStatus, setRegistrationStatus] = useState(null); // 'registered' | 'waitlisted' | 'pending_approval'
  const [registering, setRegistering] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [answers, setAnswers] = useState({});
  const [pendingAnswers, setPendingAnswers] = useState([]);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentData, setPaymentData] = useState(null);
  const [cardDetails, setCardDetails] = useState({ number: '', exp: '', cvc: '', name: '' });

  // Offline Pack state
  const [hasPack, setHasPack] = useState(false);
  const [packMeta, setPackMeta] = useState(null);
  const [downloadingPack, setDownloadingPack] = useState(false);
  const [documents, setDocuments] = useState([]);
  const [downloadingDocId, setDownloadingDocId] = useState(null);

  useEffect(() => {
    let mounted = true;

    const loadData = async () => {
      setLoading(true);
      setNotFound(false);

      // Check cached pack in IndexedDB first
      let cachedPack = null;
      try {
        cachedPack = await getEventPack(id);
        if (mounted && cachedPack?.event) {
          setEvent(cachedPack.event);
          if (cachedPack.announcements) setAnnouncements(cachedPack.announcements);
          if (cachedPack.documents) setDocuments(cachedPack.documents);
          setHasPack(true);
          setPackMeta({
            packVersion: cachedPack.packVersion || cachedPack.event.packVersion || 1,
            generatedAt: cachedPack.generatedAt,
          });
        }
      } catch {
        // IDB lookup failed
      }

      if (isOnline) {
        try {
          const [eventRes, annRes, myRegRes, docRes] = await Promise.all([
            api.get(`/events/${id}`),
            api.get(`/events/${id}/announcements`).catch(() => ({ data: { data: [] } })),
            user ? api.get(`/me/events/${id}/registration`).catch(() => ({ data: { registration: null } })) : Promise.resolve({ data: { registration: null } }),
            api.get(`/events/${id}/documents`).catch(() => ({ data: { data: [] } })),
          ]);

          if (mounted && eventRes.data.success) {
            setEvent(eventRes.data.data);
            const myReg = myRegRes.data?.registration;
            if (myReg) {
              setRegistrationStatus(myReg.status);
              setIsRegistered(myReg.status === 'registered');
            } else {
              setIsRegistered(Boolean(eventRes.data.data.isRegistered));
              if (eventRes.data.data.isRegistered) setRegistrationStatus('registered');
            }
            if (annRes.data?.data) {
              setAnnouncements(annRes.data.data);
            }
            if (docRes.data?.data) {
              setDocuments(docRes.data.data);
            }
          }
        } catch (err) {
          if (mounted) {
            if (err.response?.status === 404 && !cachedPack?.event) {
              setNotFound(true);
            }
          }
        }
      } else if (!cachedPack?.event && mounted) {
        setNotFound(true);
      }

      if (mounted) setLoading(false);
    };

    loadData();
    return () => {
      mounted = false;
    };
  }, [id, isOnline, user?._id]);

  const handleDownloadDoc = async (doc) => {
    setDownloadingDocId(doc._id);
    try {
      const res = await api.get(`/events/${id}/documents/${doc._id}/download`, {
        responseType: 'blob',
      });
      const blob = new Blob([res.data], { type: doc.mimeType || 'application/octet-stream' });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.setAttribute('download', doc.fileName || `${doc.title}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
      toast.success('Document downloaded');
    } catch {
      toast.error('Failed to download document');
    } finally {
      setDownloadingDocId(null);
    }
  };

  const handleRegisterClick = () => {
    if (!user) {
      toast.info('Sign In Required', 'Please sign in to register or RSVP for this event.');
      return;
    }
    const questions = event?.registration?.questions || [];
    if (questions.length > 0) {
      setShowQuestionModal(true);
    } else {
      initiateRegistration([]);
    }
  };

  const handleQuestionFormSubmit = (e) => {
    e.preventDefault();
    const questions = event?.registration?.questions || [];
    const formatted = [];
    for (const q of questions) {
      if (q.required && !answers[q.id]) {
        toast.warning('Required Field', `Please answer: ${q.label}`);
        return;
      }
      if (answers[q.id] !== undefined) {
        formatted.push({
          questionId: q.id,
          questionLabel: q.label,
          answer: answers[q.id],
        });
      }
    }
    setShowQuestionModal(false);
    initiateRegistration(formatted);
  };

  const initiateRegistration = async (formattedAnswers = []) => {
    setPendingAnswers(formattedAnswers);

    const isPaid = Boolean(event?.isPaid || event?.registration?.isPaid) && (Number(event?.price || event?.registration?.price) > 0);

    if (isPaid) {
      setRegistering(true);
      try {
        const intentRes = await api.post(`/events/${id}/create-payment-intent`);
        if (intentRes.data.success) {
          setPaymentData(intentRes.data);
          setShowPaymentModal(true);
        }
      } catch (err) {
        toast.error('Payment Initialization Error', err.response?.data?.message || 'Failed to initiate ticket checkout');
      } finally {
        setRegistering(false);
      }
      return;
    }

    // Free event registration flow
    await executeRegister(formattedAnswers, null);
  };

  const executeRegister = async (formattedAnswers = [], paymentId = null, card = null) => {
    setRegistering(true);
    try {
      const res = await api.post(`/events/${id}/register`, {
        answers: formattedAnswers,
        paymentId: paymentId || undefined,
        paymentMethod: paymentId ? 'stripe' : 'free',
        cardDetails: card || undefined,
      });

      if (res.data.success) {
        const regStatus = res.data.registration?.status || 'registered';
        setRegistrationStatus(regStatus);
        setIsRegistered(regStatus === 'registered');
        setShowQuestionModal(false);
        setShowPaymentModal(false);

        if (regStatus === 'registered') {
          toast.success(
            paymentId ? 'Payment Confirmed & Pass Issued! 🎟️' : 'RSVP Confirmed! 🎟️',
            'Your digital pass is ready in My Passes.'
          );
        } else if (regStatus === 'waitlisted') {
          toast.info('Added to Waitlist ⏳', 'You will be automatically promoted if a spot opens up.');
        } else {
          toast.info('Registration Submitted ⏱️', 'Awaiting approval from the event organizer.');
        }
      }
    } catch (err) {
      toast.error('Registration Failed', err.response?.data?.message || 'Could not complete registration.');
    } finally {
      setRegistering(false);
      setPaymentLoading(false);
    }
  };

  const handleProcessPayment = async (e) => {
    e.preventDefault();
    const cleanNumber = (cardDetails.number || '').replace(/\D/g, '');
    if (!cleanNumber || cleanNumber.length < 13 || cleanNumber.length > 19) {
      toast.warning('Invalid Card Number', 'Please enter a valid debit or credit card number.');
      return;
    }

    // Luhn checksum algorithm (validates standard Visa, Mastercard, Amex, RuPay digits)
    let sum = 0;
    let shouldDouble = false;
    for (let i = cleanNumber.length - 1; i >= 0; i--) {
      let digit = parseInt(cleanNumber.charAt(i), 10);
      if (shouldDouble) {
        digit *= 2;
        if (digit > 9) digit -= 9;
      }
      sum += digit;
      shouldDouble = !shouldDouble;
    }
    if (sum % 10 !== 0) {
      toast.error('Card Number Invalid', 'The card number you entered failed checksum validation. Please check your card number.');
      return;
    }

    // Validate Expiry (MM/YY)
    const expParts = (cardDetails.exp || '').split('/');
    if (expParts.length !== 2) {
      toast.warning('Invalid Expiry', 'Please enter expiration date as MM/YY.');
      return;
    }
    const expMonth = parseInt(expParts[0], 10);
    const expYear = parseInt(expParts[1], 10);
    if (isNaN(expMonth) || isNaN(expYear) || expMonth < 1 || expMonth > 12) {
      toast.warning('Invalid Expiry Month', 'Expiration month must be between 01 and 12.');
      return;
    }
    const fullExpYear = expYear < 100 ? 2000 + expYear : expYear;
    if (new Date(fullExpYear, expMonth, 0) < new Date()) {
      toast.error('Card Expired', 'This card has already expired. Please use a valid card.');
      return;
    }

    // Validate CVC
    const cleanCvc = (cardDetails.cvc || '').replace(/\D/g, '');
    if (cleanCvc.length < 3 || cleanCvc.length > 4) {
      toast.warning('Invalid CVC', 'Please enter a 3 or 4-digit security code (CVC/CVV).');
      return;
    }

    setPaymentLoading(true);
    try {
      await executeRegister(pendingAnswers, paymentData?.paymentId || `PAY-${Date.now()}`, cardDetails);
    } catch (err) {
      toast.error('Payment Failed', err.message || 'Payment processing error.');
      setPaymentLoading(false);
    }
  };

  const handleCancelRegistration = async () => {
    if (!window.confirm('Are you sure you want to cancel your registration?')) return;
    setCancelling(true);
    try {
      const res = await api.delete(`/events/${id}/register`);
      if (res.data.success) {
        setIsRegistered(false);
        setRegistrationStatus(null);
        toast.info('Registration Cancelled', 'Your registration has been removed.');
      }
    } catch (err) {
      toast.error('Cancellation Failed', err.response?.data?.message || 'Failed to cancel registration.');
    } finally {
      setCancelling(false);
    }
  };

  const handleDownloadPack = async () => {
    setDownloadingPack(true);
    try {
      const res = await api.get(`/events/${id}/pack`);
      if (res.data.success || res.data.manifest) {
        const packObj = res.data.manifest ? res.data : res.data.data;

        // Cryptographic verification of manifest signature and contentHash
        if (packObj?.manifest && packObj?.signature && packObj?.publicKey) {
          const verification = await verifyEventPack(packObj);
          if (!verification.valid) {
            toast.error(
              'Cryptographic Verification Failed',
              verification.reason || 'Pack signature is invalid. Keeping previous offline data.'
            );
            return;
          }
        }

        await saveEventPack(packObj);
        setHasPack(true);
        setPackMeta({
          packVersion: packObj.manifest?.packVersion || packObj.packVersion || 1,
          generatedAt: packObj.manifest?.generatedAt || packObj.generatedAt || new Date().toISOString(),
        });
        toast.success('Event Pack Saved! 📦', 'Schedule, venue details, and FAQs are now available offline.');
      }
    } catch (err) {
      toast.error('Download Failed', err.response?.data?.message || 'Failed to download event pack.');
    } finally {
      setDownloadingPack(false);
    }
  };

  const handleDeletePack = async () => {
    try {
      await deleteEventPack(id);
      setHasPack(false);
      setPackMeta(null);
      toast.info('Offline Data Removed', 'Cached schedule, map, and roster for this event were cleared from your device.');
    } catch {
      toast.error('Failed to remove offline pack');
    }
  };

  if (loading) {
    return (
      <div className="container-public" style={{ padding: 'var(--space-2xl) var(--space-md)' }}>
        <Skeleton type="row" count={4} />
      </div>
    );
  }

  if (notFound || !event) {
    return (
      <div className="container-public" style={{ padding: 'var(--space-2xl) var(--space-md)' }}>
        <EmptyState
          title="Event not found."
          description="This event does not exist, has been archived, or is restricted."
          action={
            <Button as={Link} to="/events" variant="primary">
              Discover events
            </Button>
          }
        />
      </div>
    );
  }

  const venueName = typeof event.venue === 'object' ? event.venue?.name : event.venue;
  const venueAddress = typeof event.venue === 'object' ? event.venue?.address : '';
  const venueCoords = event.venue?.lat && event.venue?.lng ? { lat: event.venue.lat, lng: event.venue.lng } : null;

  const regConfig = event.registration || {};
  const isInternal = !regConfig.mode || regConfig.mode === 'internal';
  const isExternal = regConfig.mode === 'external';
  const isNone = regConfig.mode === 'none';

  const isCapacityReached = Boolean(
    regConfig.maxAttendees && regConfig.maxAttendees > 0 && (event.registrationCount ?? 0) >= regConfig.maxAttendees
  );
  const isNotOpenYet = Boolean(regConfig.opensAt && new Date(regConfig.opensAt) > new Date());
  const isClosed = Boolean(
    (regConfig.closesAt && new Date(regConfig.closesAt) < new Date()) ||
    ['completed', 'cancelled'].includes(event.status)
  );

  const userCanRegister = user && user.emailVerifiedAt;

  // Filter pinned / changed announcements
  const urgentOrChanged = announcements.filter((a) =>
    ['urgent', 'schedule-change', 'venue-change', 'cancellation'].includes(a.kind)
  );

  return (
    <div className="container-public" style={{ padding: '0 var(--space-md) var(--space-2xl)' }}>
      {/* Offline Pack Status Banner */}
      {hasPack && (
        <div
          className="well"
          style={{
            padding: 'var(--space-xs) var(--space-md)',
            margin: 'var(--space-md) 0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 'var(--text-xs)',
          }}
        >
          <span>Offline pack saved (v{packMeta?.packVersion || event.packVersion || 1})</span>
          <span style={{ color: 'var(--color-muted)' }}>
            {packMeta?.generatedAt ? `Cached on ${new Date(packMeta.generatedAt).toLocaleDateString()}` : 'Available with no internet'}
          </span>
        </div>
      )}

      {/* Date Header: date as the visual §8.3 */}
      <DateHeader
        day={event.startDate ? new Date(event.startDate).getDate() : '—'}
        weekday={event.startDate ? new Date(event.startDate).toLocaleDateString(undefined, { weekday: 'long' }) : undefined}
        month={event.startDate ? new Date(event.startDate).toLocaleDateString(undefined, { month: 'long' }) : undefined}
        title={event.name}
        hostedBy={event.college?.name ? `Hosted by ${event.college.name}` : undefined}
      />

      {/* Banner image if uploaded (§8.3: sits below header at 16:9) */}
      {event.bannerUrl && (
        <div className={styles.bannerWrapper}>
          <img src={event.bannerUrl} alt={event.name} className={styles.bannerImg} />
        </div>
      )}

      {/* Urgent Notices Banner */}
      {urgentOrChanged.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)', marginBottom: 'var(--space-lg)' }}>
          {urgentOrChanged.map((notice) => (
            <div
              key={notice._id}
              className="well"
              style={{
                borderLeft: `4px solid ${notice.kind === 'urgent' ? 'var(--color-danger)' : 'var(--color-ink)'}`,
                padding: 'var(--space-sm) var(--space-md)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', marginBottom: '2px' }}>
                <Pill variant={notice.kind === 'urgent' ? 'danger' : 'on'}>
                  {notice.kind === 'schedule-change' ? 'Schedule changed' : notice.kind === 'venue-change' ? 'Venue changed' : 'Notice'}
                </Pill>
                <strong style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink)' }}>{notice.title}</strong>
              </div>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', marginTop: '2px' }}>
                {notice.body}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Main Content & Registration Grid */}
      <div className={styles.grid}>
        {/* Left Column: Details & Schedule */}
        <div className={styles.mainCol}>
          {/* Quick Navigation Buttons */}
          <div className={styles.navRow}>
            <Button as={Link} to={`/events/${id}/schedule`} variant="secondary" size="sm">
              Schedule
            </Button>
            <Button as={Link} to={`/events/${id}/map`} variant="secondary" size="sm">
              Campus map
            </Button>
            <Button as={Link} to={`/events/${id}/info`} variant="secondary" size="sm">
              Rules & FAQs
            </Button>
            {isRegistered && event.enabledSections?.incidents !== false && (
              <Button as={Link} to={`/events/${id}/report`} variant="danger" size="sm">
                Report issue
              </Button>
            )}
          </div>

          {/* Key Facts: Time and Place §8.3 */}
          <div className={styles.facts}>
            <div>
              <div className={styles.factLabel}>Time</div>
              <div className={styles.factValue}>
                {event.startDate ? new Date(event.startDate).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : 'TBD'}
                {event.endDate && ` to ${new Date(event.endDate).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`}
              </div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', marginTop: '2px' }}>
                Local Timezone: {Intl.DateTimeFormat().resolvedOptions().timeZone}
              </div>
            </div>

            <div>
              <div className={styles.factLabel}>Place</div>
              <div className={styles.factValue}>{venueName || 'Venue announced soon'}</div>
              {venueAddress && <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', marginTop: '2px' }}>{venueAddress}</div>}
              {venueCoords && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${venueCoords.lat},${venueCoords.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ fontSize: 'var(--text-xs)', display: 'inline-block', marginTop: '4px' }}
                >
                  Open in maps
                </a>
              )}
            </div>
          </div>

          {/* Event Assistant */}
          <EventAssistant eventId={id} eventName={event.name} />

          {/* Description */}
          {event.description && (
            <div className={styles.section}>
              <h2 className={styles.sectionTitle}>About the event</h2>
              <p style={{ fontSize: 'var(--text-md)', lineHeight: 1.6, whiteSpace: 'pre-wrap', color: 'var(--color-ink-2)' }}>
                {event.description}
              </p>

              {event.tags && event.tags.length > 0 && (
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: 'var(--space-md)' }}>
                  {event.tags.map((tag) => (
                    <Pill key={tag} variant="neutral">
                      #{tag}
                    </Pill>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Live Agenda Board (§8.4) */}
          {event.schedule && event.schedule.length > 0 && (
            <div className={styles.section}>
              <h2 className={styles.sectionTitle}>Agenda</h2>
              <AgendaBoard items={event.schedule} eventDate={event.startDate} />
            </div>
          )}

          {/* Map Preview if coordinates exist */}
          {venueCoords && (
            <div className={styles.section}>
              <h2 className={styles.sectionTitle}>Venue location</h2>
              <MapPicker
                lat={venueCoords.lat}
                lng={venueCoords.lng}
                disabled={true}
                label="Venue map location"
              />
            </div>
          )}

          {/* Event Documents */}
          {documents.length > 0 && (
            <div className={styles.section}>
              <h2 className={styles.sectionTitle}>
                Event documents ({documents.length})
              </h2>
              <div style={{ borderTop: '1px solid var(--color-ink)' }}>
                {documents.map((doc) => (
                  <div key={doc._id} className={styles.docRow}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: 'var(--color-ink)' }}>
                        {doc.title}
                      </div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)' }}>
                        {doc.fileName} · {doc.kind}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleDownloadDoc(doc)}
                      disabled={downloadingDocId === doc._id}
                    >
                      {downloadingDocId === doc._id ? 'Downloading...' : 'Download'}
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Registration Panel & Offline Download */}
        <aside className={styles.sideCol}>
          <div className="well" style={{ display: 'grid', gap: 'var(--space-sm)' }}>
            <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 700, margin: 0, color: 'var(--color-ink)' }}>
              Registration
            </h2>

            {isNone ? (
              <div>
                <Pill variant="in">Open entry</Pill>
                <h3 style={{ fontSize: 'var(--text-xl)', margin: 'var(--space-xs) 0 4px' }}>Walk in</h3>
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-muted)' }}>
                  No pre-registration required for this event. Simply attend at the venue.
                </p>
              </div>
            ) : isExternal ? (
              <div>
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-muted)', marginBottom: 'var(--space-md)' }}>
                  Registration for this event is handled via an external portal.
                </p>
                {regConfig.externalUrl && (
                  <Button as="a" href={regConfig.externalUrl} target="_blank" rel="noreferrer" variant="primary" full>
                    Register on External Site ↗
                  </Button>
                )}
              </div>
            ) : registrationStatus === 'registered' || isRegistered ? (
              <div>
                <Pill variant="in">Registered</Pill>
                <h3 style={{ fontSize: 'var(--text-xl)', margin: 'var(--space-xs) 0 4px' }}>You Are Registered!</h3>
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-muted)', marginBottom: 'var(--space-md)' }}>
                  Your ticket is ready. Show your ticket at the entrance.
                </p>
                <div style={{ display: 'grid', gap: 'var(--space-xs)' }}>
                  <Button as={Link} to="/my-tickets" variant="primary" full>
                    View My Pass 🎟️
                  </Button>
                  <Button variant="secondary" size="sm" onClick={handleCancelRegistration} disabled={cancelling} full>
                    {cancelling ? 'Cancelling...' : 'Cancel registration'}
                  </Button>
                </div>
              </div>
            ) : registrationStatus === 'waitlisted' ? (
              <div>
                <Pill variant="neutral">Waitlisted</Pill>
                <h3 style={{ fontSize: 'var(--text-xl)', margin: 'var(--space-xs) 0 4px' }}>You are on the waitlist.</h3>
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-muted)', marginBottom: 'var(--space-md)' }}>
                  We will email you if a place opens.
                </p>
                <Button variant="secondary" size="sm" onClick={handleCancelRegistration} disabled={cancelling} full>
                  {cancelling ? 'Updating...' : 'Leave waitlist'}
                </Button>
              </div>
            ) : registrationStatus === 'pending_approval' ? (
              <div>
                <Pill variant="neutral">Pending approval</Pill>
                <h3 style={{ fontSize: 'var(--text-xl)', margin: 'var(--space-xs) 0 4px' }}>Registration under review.</h3>
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-muted)', marginBottom: 'var(--space-md)' }}>
                  Your registration application is being reviewed by the organizing committee.
                </p>
                <Button variant="secondary" size="sm" onClick={handleCancelRegistration} disabled={cancelling} full>
                  {cancelling ? 'Updating...' : 'Withdraw application'}
                </Button>
              </div>
            ) : isCapacityReached && !regConfig.waitlistEnabled ? (
              <div>
                <Pill variant="neutral">Full</Pill>
                <h3 style={{ fontSize: 'var(--text-xl)', margin: 'var(--space-xs) 0 4px' }}>
                  Registration Full / Capacity Reached
                </h3>
              </div>
            ) : isNotOpenYet ? (
              <div>
                <Pill variant="neutral">Not open yet</Pill>
                <h3 style={{ fontSize: 'var(--text-xl)', margin: 'var(--space-xs) 0 4px' }}>Registration opens soon.</h3>
                {regConfig.opensAt && (
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)' }}>
                    Opens: {new Date(regConfig.opensAt).toLocaleDateString()}
                  </p>
                )}
              </div>
            ) : isClosed ? (
              <div>
                <Pill variant="neutral">Closed</Pill>
                <h3 style={{ fontSize: 'var(--text-xl)', margin: 'var(--space-xs) 0 4px' }}>
                  Registration Closed
                </h3>
              </div>
            ) : (
              <div>
                {event.isPaid && event.price > 0 ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 'var(--space-xs)' }}>
                    <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-muted)' }}>Ticket</span>
                    <strong style={{ fontSize: 'var(--text-xl)', fontFamily: 'var(--font-mono)' }}>
                      ${event.price} {event.currency || 'USD'}
                    </strong>
                  </div>
                ) : (
                  <Pill variant="in">Free registration</Pill>
                )}

                <h3 style={{ fontSize: 'var(--text-xl)', margin: 'var(--space-xs) 0 var(--space-sm)' }}>
                  {event.isPaid && event.price > 0 ? 'Get ticket' : 'Register for event'}
                </h3>

                {!user ? (
                  <Button as={Link} to="/login" variant="primary" full>
                    Sign in to register
                  </Button>
                ) : !user.emailVerifiedAt ? (
                  <div style={{ display: 'grid', gap: 'var(--space-xs)' }}>
                    <strong style={{ fontSize: 'var(--text-sm)', color: 'var(--color-danger)' }}>
                      Email Verification Required
                    </strong>
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)' }}>
                      You must verify your email address before registering.
                    </p>
                    <Button as={Link} to="/profile" variant="secondary" size="sm" full>
                      Go to Profile to Verify
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="primary"
                    onClick={handleRegisterClick}
                    disabled={registering}
                    full
                  >
                    {registering
                      ? 'Processing...'
                      : isCapacityReached && regConfig.waitlistEnabled
                      ? 'Join waitlist'
                      : event.isPaid && event.price > 0
                      ? `Pay $${event.price} & Register for Event`
                      : 'Register for Event'}
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* Offline Event Pack Panel */}
          <div className="well" style={{ display: 'grid', gap: 'var(--space-xs)' }}>
            <strong style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink)' }}>
              Offline event pack
            </strong>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', lineHeight: 1.4 }}>
              Download schedule, rules, and venue details to your device for zero-internet use.
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleDownloadPack}
              disabled={downloadingPack || !isOnline}
              full
            >
              {downloadingPack ? 'Downloading Pack...' : hasPack ? 'Update Offline Pack' : 'Download Event Pack'}
            </Button>
            {hasPack && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleDeletePack}
                style={{ color: 'var(--color-danger)' }}
                full
              >
                Delete offline data
              </Button>
            )}
          </div>
        </aside>
      </div>

      {/* Registration Questions Modal */}
      {showQuestionModal && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalDialog}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-md)' }}>
              <h2 style={{ fontSize: 'var(--text-xl)', fontWeight: 700, margin: 0 }}>
                Registration questions
              </h2>
              <button
                type="button"
                onClick={() => setShowQuestionModal(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--color-muted)' }}
              >
                ✕
              </button>
            </div>
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-muted)', marginBottom: 'var(--space-lg)' }}>
              Please answer the following before completing registration.
            </p>

            <form onSubmit={handleQuestionFormSubmit}>
              {(event.registration?.questions || []).map((q) => (
                <div key={q.id} style={{ marginBottom: 'var(--space-md)' }}>
                  <label style={{ display: 'block', fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--color-ink)', marginBottom: '4px' }}>
                    {q.label} {q.required && <span style={{ color: 'var(--color-danger)' }}>*</span>}
                  </label>
                  {q.type === 'select' ? (
                    <select
                      className="form-control"
                      value={answers[q.id] || ''}
                      onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                      required={q.required}
                      style={{
                        width: '100%',
                        height: '44px',
                        padding: '0 var(--space-sm)',
                        borderRadius: 'var(--radius-control)',
                        border: '1px solid var(--color-border-strong)',
                        background: 'var(--color-paper)',
                      }}
                    >
                      <option value="">Select an option</option>
                      {(q.options || []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : q.type === 'textarea' ? (
                    <textarea
                      rows={3}
                      value={answers[q.id] || ''}
                      onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                      required={q.required}
                      maxLength={q.maxLength || 500}
                      style={{
                        width: '100%',
                        padding: 'var(--space-sm)',
                        borderRadius: 'var(--radius-control)',
                        border: '1px solid var(--color-border-strong)',
                        background: 'var(--color-paper)',
                      }}
                    />
                  ) : (
                    <input
                      type="text"
                      value={answers[q.id] || ''}
                      onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                      required={q.required}
                      maxLength={q.maxLength || 500}
                      style={{
                        width: '100%',
                        height: '44px',
                        padding: '0 var(--space-sm)',
                        borderRadius: 'var(--radius-control)',
                        border: '1px solid var(--color-border-strong)',
                        background: 'var(--color-paper)',
                      }}
                    />
                  )}
                </div>
              ))}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-xs)', marginTop: 'var(--space-xl)' }}>
                <Button type="button" variant="secondary" onClick={() => setShowQuestionModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={registering}>
                  {registering ? 'Submitting...' : 'Submit & register'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Checkout Modal (§10 Payments and checkout) */}
      {showPaymentModal && (
        <div className={styles.modalOverlay}>
          <div className={styles.checkoutDialog}>
            <div className={styles.checkoutHeader}>
              <h3 style={{ fontSize: 'var(--text-lg)', fontWeight: 700, margin: 0 }}>
                Order checkout
              </h3>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--color-muted)' }}
              >
                ✕
              </button>
            </div>

            {/* Order Summary */}
            <div className={styles.checkoutSummary}>
              <div className={styles.summaryLine}>
                <span>Event</span>
                <strong style={{ color: 'var(--color-ink)' }}>{event.name}</strong>
              </div>
              <div className={styles.summaryLine}>
                <span>Order code</span>
                <span className="font-mono">{paymentData?.paymentId || 'PAY-PENDING'}</span>
              </div>
              <div className={styles.summaryTotal}>
                <span style={{ fontWeight: 600, color: 'var(--color-ink)' }}>Total</span>
                <span className={styles.totalAmount}>
                  ${paymentData?.amount || event.price} {paymentData?.currency || event.currency || 'USD'}
                </span>
              </div>
            </div>

            {/* Payment Form */}
            <form onSubmit={handleProcessPayment} style={{ padding: 'var(--space-lg)' }}>
              <div style={{ marginBottom: 'var(--space-md)' }}>
                <label style={{ display: 'block', fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--color-ink)', marginBottom: '4px' }}>
                  Name on card
                </label>
                <input
                  type="text"
                  required
                  value={cardDetails.name || user?.name || ''}
                  onChange={(e) => setCardDetails({ ...cardDetails, name: e.target.value })}
                  placeholder="Cardholder name"
                  style={{
                    width: '100%',
                    height: '44px',
                    padding: '0 var(--space-sm)',
                    borderRadius: 'var(--radius-control)',
                    border: '1px solid var(--color-border-strong)',
                    fontSize: 'var(--text-sm)',
                    background: 'var(--color-paper)',
                  }}
                />
              </div>

              <div style={{ marginBottom: 'var(--space-md)' }}>
                <label style={{ display: 'block', fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--color-ink)', marginBottom: '4px' }}>
                  Card number
                </label>
                <input
                  type="text"
                  required
                  maxLength="19"
                  value={cardDetails.number}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '').replace(/(.{4})/g, '$1 ').trim();
                    setCardDetails({ ...cardDetails, number: val });
                  }}
                  placeholder="4242 4242 4242 4242"
                  style={{
                    width: '100%',
                    height: '44px',
                    padding: '0 var(--space-sm)',
                    borderRadius: 'var(--radius-control)',
                    border: '1px solid var(--color-border-strong)',
                    fontSize: 'var(--text-sm)',
                    fontFamily: 'var(--font-mono)',
                    background: 'var(--color-paper)',
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-sm)', marginBottom: 'var(--space-md)' }}>
                <div>
                  <label style={{ display: 'block', fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--color-ink)', marginBottom: '4px' }}>
                    Expires (MM/YY)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength="5"
                    value={cardDetails.exp}
                    onChange={(e) => {
                      let val = e.target.value.replace(/\D/g, '');
                      if (val.length > 2) val = val.slice(0, 2) + '/' + val.slice(2, 4);
                      setCardDetails({ ...cardDetails, exp: val });
                    }}
                    placeholder="12/28"
                    style={{
                      width: '100%',
                      height: '44px',
                      padding: '0 var(--space-sm)',
                      borderRadius: 'var(--radius-control)',
                      border: '1px solid var(--color-border-strong)',
                      fontSize: 'var(--text-sm)',
                      fontFamily: 'var(--font-mono)',
                      background: 'var(--color-paper)',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--color-ink)', marginBottom: '4px' }}>
                    CVC
                  </label>
                  <input
                    type="password"
                    required
                    maxLength="4"
                    value={cardDetails.cvc}
                    onChange={(e) => setCardDetails({ ...cardDetails, cvc: e.target.value.replace(/\D/g, '') })}
                    placeholder="123"
                    style={{
                      width: '100%',
                      height: '44px',
                      padding: '0 var(--space-sm)',
                      borderRadius: 'var(--radius-control)',
                      border: '1px solid var(--color-border-strong)',
                      fontSize: 'var(--text-sm)',
                      fontFamily: 'var(--font-mono)',
                      background: 'var(--color-paper)',
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: 'var(--space-xs)', justifyContent: 'flex-end', marginTop: 'var(--space-lg)' }}>
                <Button type="button" variant="secondary" onClick={() => setShowPaymentModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={paymentLoading || registering}>
                  {paymentLoading ? 'Authorizing...' : `Pay $${paymentData?.amount || event.price}`}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
