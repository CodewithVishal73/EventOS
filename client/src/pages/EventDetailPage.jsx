import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../lib/api';
import { getEventPack, saveEventPack, deleteEventPack } from '../lib/db';
import { verifyEventPack } from '../lib/verify';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import StatusBadge from '../organizer/components/StatusBadge';
import EmptyState from '../organizer/components/EmptyState';
import SkeletonLoader from '../organizer/components/SkeletonLoader';
import MapPicker from '../organizer/components/MapPicker';
import EventAssistant from '../components/EventAssistant';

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
      <div style={{ maxWidth: '1000px', margin: '2rem auto', padding: '0 1rem' }}>
        <SkeletonLoader count={4} type="row" />
      </div>
    );
  }

  if (notFound || !event) {
    return (
      <div style={{ maxWidth: '600px', margin: '4rem auto', padding: '0 1rem' }}>
        <EmptyState
          icon="🎪"
          title="Event Not Available"
          description="This event does not exist, has been archived, or is restricted to members of another institution."
          action={
            <Link to="/events" className="btn btn-primary btn-sm">
              Discover Other Events
            </Link>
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
    <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '1rem 1rem 4rem' }}>
      {/* Offline Pack Status Banner */}
      {hasPack && (
        <div
          style={{
            background: '#ecfdf5',
            border: '1px solid #a7f3d0',
            borderRadius: '8px',
            padding: '0.625rem 1rem',
            marginBottom: '1rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '0.85rem',
            color: '#065f46',
            fontWeight: 600,
          }}
        >
          <span>📦 Offline Pack Saved (v{packMeta?.packVersion || event.packVersion || 1})</span>
          <span style={{ fontSize: '0.75rem', fontWeight: 500, color: '#047857' }}>
            {packMeta?.generatedAt ? `Cached on ${new Date(packMeta.generatedAt).toLocaleDateString()}` : 'Available with no internet'}
          </span>
        </div>
      )}

      {/* Banner Image */}
      {event.bannerUrl ? (
        <div
          style={{
            height: '260px',
            borderRadius: 'var(--radius-lg, 18px)',
            overflow: 'hidden',
            marginBottom: '1.5rem',
            background: '#0f172a',
          }}
        >
          <img
            src={event.bannerUrl}
            alt={`${event.name} banner`}
            loading="lazy"
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </div>
      ) : null}

      {/* Hero Header */}
      <div style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
          <StatusBadge status={event.status} />
          <StatusBadge status={event.visibility} />
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              color: '#64748b',
              background: '#f1f5f9',
              padding: '2px 8px',
              borderRadius: '4px',
            }}
          >
            {event.eventType || 'Event'}
          </span>
          {event.college?.name && (
            <span style={{ fontSize: '0.8rem', color: '#475569', fontWeight: 600 }}>
              🏛️ {event.college.name}
            </span>
          )}
        </div>

        <h1 style={{ fontSize: '2rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.25 }}>
          {event.name}
        </h1>
        {event.tagline && (
          <p style={{ fontSize: '1.05rem', color: '#475569', marginTop: '4px' }}>
            {event.tagline}
          </p>
        )}
      </div>

      {/* Urgent Notices / Schedule Changes Banner */}
      {urgentOrChanged.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
          {urgentOrChanged.map((notice) => (
            <div
              key={notice._id}
              style={{
                background: notice.kind === 'urgent' ? '#fef2f2' : '#fffbeb',
                border: `1px solid ${notice.kind === 'urgent' ? '#fecaca' : '#fde68a'}`,
                borderRadius: '8px',
                padding: '0.875rem 1rem',
                borderLeft: `4px solid ${notice.kind === 'urgent' ? '#ef4444' : '#f59e0b'}`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    background: notice.kind === 'urgent' ? '#fee2e2' : '#fef3c7',
                    color: notice.kind === 'urgent' ? '#b91c1c' : '#b45309',
                    padding: '2px 6px',
                    borderRadius: '4px',
                  }}
                >
                  {notice.kind === 'schedule-change' ? '⏰ Schedule Changed' : notice.kind === 'venue-change' ? '📍 Venue Changed' : '🚨 Urgent Notice'}
                </span>
                <strong style={{ fontSize: '0.9rem', color: '#0f172a' }}>{notice.title}</strong>
              </div>
              <p style={{ fontSize: '0.85rem', color: '#334155', marginTop: '2px' }}>
                {notice.body}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Main Content & Registration Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1.5rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', gap: '1.5rem', alignItems: 'start' }}>
          {/* Left Column: Details & Quick Links */}
          <div>
            {/* Quick Navigation Pills */}
            <div
              style={{
                display: 'flex',
                gap: '0.5rem',
                flexWrap: 'wrap',
                marginBottom: '1.5rem',
              }}
            >
              <Link to={`/events/${id}/schedule`} className="btn btn-secondary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <span>📅</span>
                <span>Schedule & Agenda</span>
              </Link>
              <Link to={`/events/${id}/map`} className="btn btn-secondary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <span>🗺️</span>
                <span>Campus Map</span>
              </Link>
              <Link to={`/events/${id}/info`} className="btn btn-secondary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <span>ℹ️</span>
                <span>Rules, FAQs & Contacts</span>
              </Link>
              {isRegistered && event.enabledSections?.incidents !== false && (
                <Link to={`/events/${id}/report`} className="btn btn-secondary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#b91c1c' }}>
                  <span>🚨</span>
                  <span>Report Issue</span>
                </Link>
              )}
            </div>

            {/* Optional "Ask about this event" Assistant */}
            <EventAssistant eventId={id} eventName={event.name} />

            {/* Description */}
            {event.description && (
              <div
                style={{
                  background: 'var(--color-surface, #ffffff)',
                  borderRadius: 'var(--radius-md, 12px)',
                  border: '1px solid var(--color-border, #e2e8f0)',
                  padding: '1.5rem',
                  marginBottom: '1.5rem',
                }}
              >
                <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.75rem' }}>
                  About the Event
                </h2>
                <p style={{ fontSize: '0.9rem', color: '#334155', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                  {event.description}
                </p>

                {event.tags && event.tags.length > 0 && (
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '1rem' }}>
                    {event.tags.map((tag) => (
                      <span
                        key={tag}
                        style={{
                          fontSize: '0.75rem',
                          background: '#f1f5f9',
                          color: '#475569',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontWeight: 500,
                        }}
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Dates & Venue Info Card */}
            <div
              style={{
                background: 'var(--color-surface, #ffffff)',
                borderRadius: 'var(--radius-md, 12px)',
                border: '1px solid var(--color-border, #e2e8f0)',
                padding: '1.5rem',
                marginBottom: '1.5rem',
              }}
            >
              <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', marginBottom: '1rem' }}>
                Date, Time and Venue
              </h2>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.9rem' }}>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.8rem', display: 'block', fontWeight: 600 }}>DATES & HOURS</span>
                  <span style={{ color: '#0f172a', fontWeight: 600 }}>
                    {event.startDate ? new Date(event.startDate).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' }) : 'TBD'}
                    {' → '}
                    {event.endDate ? new Date(event.endDate).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' }) : 'TBD'}
                  </span>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px' }}>
                    Local Timezone: {Intl.DateTimeFormat().resolvedOptions().timeZone}
                  </div>
                </div>

                <div>
                  <span style={{ color: '#64748b', fontSize: '0.8rem', display: 'block', fontWeight: 600 }}>LOCATION</span>
                  <strong style={{ color: '#0f172a' }}>{venueName || 'Venue TBD'}</strong>
                  {venueAddress && <div style={{ color: '#475569', fontSize: '0.85rem' }}>{venueAddress}</div>}
                </div>
              </div>

              {/* Venue Map Pin Preview or Clean Fallback */}
              {venueCoords ? (
                <div style={{ marginTop: '1rem' }}>
                  <MapPicker
                    lat={venueCoords.lat}
                    lng={venueCoords.lng}
                    disabled={true}
                    label="Venue Map Location"
                  />
                  <div style={{ marginTop: '0.5rem', textAlign: 'right' }}>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${venueCoords.lat},${venueCoords.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: '0.75rem' }}
                    >
                      Open in External Maps ↗
                    </a>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    marginTop: '1rem',
                    padding: '0.75rem',
                    borderRadius: '8px',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    fontSize: '0.85rem',
                    color: '#64748b',
                  }}
                >
                  📍 GPS coordinates not specified by organizer. Follow physical signs to {venueName}.
                </div>
              )}
            </div>

            {/* Event Documents & Rulebooks Card */}
            {documents.length > 0 && (
              <div
                style={{
                  background: 'var(--color-surface, #ffffff)',
                  borderRadius: 'var(--radius-md, 12px)',
                  border: '1px solid var(--color-border, #e2e8f0)',
                  padding: '1.5rem',
                  marginBottom: '1.5rem',
                }}
              >
                <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>📁</span>
                  <span>Event Documents & Rulebooks ({documents.length})</span>
                </h2>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {documents.map((doc) => (
                    <div
                      key={doc._id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 14px',
                        borderRadius: '8px',
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                        <span style={{ fontSize: '1.4rem' }}>
                          {doc.kind === 'rulebook' ? '📜' : doc.kind === 'map' ? '🗺️' : '📄'}
                        </span>
                        <div style={{ minWidth: 0, overflow: 'hidden' }}>
                          <div style={{ fontWeight: 600, fontSize: '0.9rem', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {doc.title}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            {doc.fileName} • {doc.kind}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDownloadDoc(doc)}
                        disabled={downloadingDocId === doc._id}
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: '0.78rem', padding: '4px 10px', flexShrink: 0 }}
                      >
                        {downloadingDocId === doc._id ? '⏳ Downloading...' : '⬇️ Download'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Registration Card & Offline Download */}
          <div>
            {/* Registration Action Panel */}
            <div
              style={{
                background: 'var(--color-surface, #ffffff)',
                borderRadius: 'var(--radius-md, 12px)',
                border: '1px solid var(--color-border, #e2e8f0)',
                padding: '1.5rem',
                boxShadow: 'var(--shadow-md, 0 4px 6px -1px rgba(0,0,0,0.07))',
                marginBottom: '1.5rem',
              }}
            >
              <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.75rem' }}>
                Registration
              </h2>

              {isNone ? (
                <div>
                  <div style={{ color: '#15803d', fontWeight: 700, fontSize: '0.95rem', marginBottom: '4px' }}>
                    🎉 Open Entry (Walk-In)
                  </div>
                  <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
                    No pre-registration is needed for this event. Simply show up at the venue during event hours.
                  </p>
                </div>
              ) : isExternal ? (
                <div>
                  <div style={{ fontSize: '0.85rem', color: '#475569', marginBottom: '1rem' }}>
                    Registration for this event is handled via an external portal.
                  </div>
                  {regConfig.externalUrl ? (
                    <a
                      href={regConfig.externalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-primary"
                      style={{ width: '100%', textAlign: 'center', display: 'block' }}
                    >
                      Register on External Site ↗
                    </a>
                  ) : (
                    <div style={{ fontSize: '0.85rem', color: '#64748b', fontStyle: 'italic' }}>
                      External link not provided.
                    </div>
                  )}
                </div>
              ) : (
                /* Internal EventOS Registration */
                <div>
                  {registrationStatus === 'registered' ? (
                    <div>
                      <div
                        style={{
                          background: '#ecfdf5',
                          border: '1px solid #a7f3d0',
                          borderRadius: '8px',
                          padding: '0.875rem',
                          color: '#065f46',
                          marginBottom: '1rem',
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: '2px' }}>
                          ✅ You Are Registered!
                        </div>
                        <div style={{ fontSize: '0.8rem' }}>
                          Your QR pass is active and available in your passes.
                        </div>
                      </div>
                      <Link to="/my-tickets" className="btn btn-primary" style={{ width: '100%', textAlign: 'center', display: 'block', marginBottom: '0.5rem' }}>
                        View My Pass 🎟️
                      </Link>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ width: '100%', color: '#dc2626' }}
                        onClick={handleCancelRegistration}
                        disabled={cancelling}
                      >
                        {cancelling ? 'Cancelling...' : 'Cancel Registration'}
                      </button>
                    </div>
                  ) : registrationStatus === 'waitlisted' ? (
                    <div>
                      <div
                        style={{
                          background: '#fffbeb',
                          border: '1px solid #fde68a',
                          borderRadius: '8px',
                          padding: '0.875rem',
                          color: '#92400e',
                          marginBottom: '1rem',
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: '2px' }}>
                          ⏳ You Are on the Waitlist
                        </div>
                        <div style={{ fontSize: '0.8rem' }}>
                          If a spot opens up, waitlisted applicants are automatically promoted to registered attendees!
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ width: '100%', color: '#dc2626' }}
                        onClick={handleCancelRegistration}
                        disabled={cancelling}
                      >
                        {cancelling ? 'Updating...' : 'Leave Waitlist'}
                      </button>
                    </div>
                  ) : registrationStatus === 'pending_approval' ? (
                    <div>
                      <div
                        style={{
                          background: '#eff6ff',
                          border: '1px solid #bfdbfe',
                          borderRadius: '8px',
                          padding: '0.875rem',
                          color: '#1e40af',
                          marginBottom: '1rem',
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: '2px' }}>
                          ⏱️ Pending Organizer Approval
                        </div>
                        <div style={{ fontSize: '0.8rem' }}>
                          Your application has been received and is being reviewed by the organizing committee.
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ width: '100%', color: '#dc2626' }}
                        onClick={handleCancelRegistration}
                        disabled={cancelling}
                      >
                        {cancelling ? 'Updating...' : 'Withdraw Application'}
                      </button>
                    </div>
                  ) : !user ? (
                    <div>
                      <p style={{ fontSize: '0.85rem', color: '#475569', marginBottom: '1rem' }}>
                        Sign in to register and secure your QR entry pass.
                      </p>
                      <Link to="/login" className="btn btn-primary" style={{ width: '100%', textAlign: 'center', display: 'block' }}>
                        Sign In to Register
                      </Link>
                    </div>
                  ) : !user.emailVerifiedAt ? (
                    <div
                      style={{
                        background: '#fef3c7',
                        border: '1px solid #fde68a',
                        borderRadius: '8px',
                        padding: '1rem',
                      }}
                    >
                      <div style={{ color: '#92400e', fontWeight: 700, fontSize: '0.9rem', marginBottom: '4px' }}>
                        ⚠️ Email Verification Required
                      </div>
                      <p style={{ fontSize: '0.8rem', color: '#78350f', marginBottom: '0.75rem', lineHeight: 1.4 }}>
                        You must verify your email address before registering for college events.
                      </p>
                      <Link to="/profile" className="btn btn-secondary btn-sm" style={{ width: '100%', textAlign: 'center', display: 'block' }}>
                        Go to Profile to Verify
                      </Link>
                    </div>
                  ) : isCapacityReached && !regConfig.waitlistEnabled ? (
                    <div>
                      {regConfig.eligibility && (
                        <div style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: '0.75rem' }}>
                          <strong>Eligibility:</strong> {regConfig.eligibility}
                        </div>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled
                        style={{ width: '100%', cursor: 'not-allowed', opacity: 0.7 }}
                      >
                        🚫 Registration Full / Capacity Reached
                      </button>
                    </div>
                  ) : isNotOpenYet ? (
                    <div>
                      {regConfig.eligibility && (
                        <div style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: '0.75rem' }}>
                          <strong>Eligibility:</strong> {regConfig.eligibility}
                        </div>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled
                        style={{ width: '100%', cursor: 'not-allowed', opacity: 0.7 }}
                      >
                        ⏳ Registration Not Open Yet
                      </button>
                      <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px', textAlign: 'center' }}>
                        Opens: {new Date(regConfig.opensAt).toLocaleDateString()}
                      </div>
                    </div>
                  ) : isClosed ? (
                    <div>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled
                        style={{ width: '100%', cursor: 'not-allowed', opacity: 0.7 }}
                      >
                        🔒 Registration Closed
                      </button>
                    </div>
                  ) : (
                    <div>
                      {regConfig.eligibility && (
                        <div style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: '0.75rem' }}>
                          <strong>Eligibility:</strong> {regConfig.eligibility}
                        </div>
                      )}

                      {event.isPaid && event.price > 0 ? (
                        <div
                          style={{
                            marginBottom: '0.85rem',
                            padding: '0.85rem',
                            background: '#f5f3ff',
                            borderRadius: '8px',
                            border: '1px solid #ddd6fe',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '0.85rem', color: '#5b21b6', fontWeight: 600 }}>Ticket Fee</span>
                            <strong style={{ fontSize: '1.15rem', color: '#4338ca' }}>
                              ${event.price} {event.currency || 'USD'}
                            </strong>
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#6d28d9', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <span>🔒</span> Secured via Platform Stripe Account
                          </div>
                        </div>
                      ) : (
                        <div
                          style={{
                            marginBottom: '0.85rem',
                            padding: '0.6rem 0.85rem',
                            background: '#ecfdf5',
                            borderRadius: '8px',
                            border: '1px solid #a7f3d0',
                            fontSize: '0.85rem',
                            color: '#047857',
                            fontWeight: 600,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                          }}
                        >
                          <span>✨</span> Free Admission RSVP (No Payment Required)
                        </div>
                      )}

                      {!user ? (
                        <Link
                          to="/login"
                          className="btn btn-primary"
                          style={{ width: '100%', textAlign: 'center', display: 'block' }}
                        >
                          🔑 Sign In to RSVP / Register
                        </Link>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={handleRegisterClick}
                          disabled={registering}
                          style={{
                            width: '100%',
                            background: event.isPaid && event.price > 0 ? '#4f46e5' : '#059669',
                            borderColor: event.isPaid && event.price > 0 ? '#4f46e5' : '#059669',
                          }}
                        >
                          {registering
                            ? 'Processing...'
                            : isCapacityReached && regConfig.waitlistEnabled
                            ? '⏳ Join Event Waitlist'
                            : event.isPaid && event.price > 0
                            ? `💳 Pay & Register for Event ($${event.price} ${event.currency || 'USD'})`
                            : '🎟️ Register for Event (Free RSVP)'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Offline Pack Download Panel */}
            <div
              style={{
                background: 'var(--color-surface, #ffffff)',
                borderRadius: 'var(--radius-md, 12px)',
                border: '1px solid var(--color-border, #e2e8f0)',
                padding: '1.25rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                <span style={{ fontSize: '1.25rem' }}>📦</span>
                <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>Offline Event Pack</strong>
              </div>
              <p style={{ fontSize: '0.8rem', color: '#64748b', lineHeight: 1.4, marginBottom: '0.875rem' }}>
                Download the complete schedule, contacts, rules, and map coordinates to your device for zero-internet use during the fest.
              </p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleDownloadPack}
                disabled={downloadingPack || !isOnline}
                style={{ width: '100%' }}
              >
                {downloadingPack ? 'Downloading Pack...' : hasPack ? '🔄 Update Offline Pack' : '⬇️ Download Event Pack'}
              </button>
              {hasPack && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleDeletePack}
                  style={{
                    width: '100%',
                    marginTop: '0.5rem',
                    color: '#dc2626',
                    borderColor: '#fca5a5',
                    background: '#fff5f5',
                  }}
                >
                  🗑️ Delete Offline Data
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Registration Questions Modal */}
      {showQuestionModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            backdropFilter: 'blur(4px)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '12px',
              maxWidth: '520px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '1.75rem',
              boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
                Event Registration Questions
              </h2>
              <button
                type="button"
                onClick={() => setShowQuestionModal(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1.25rem' }}>
              Please answer the following questions before completing your registration.
            </p>

            <form onSubmit={handleQuestionFormSubmit}>
              {(event.registration?.questions || []).map((q) => (
                <div key={q.id} style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    {q.label} {q.required && <span style={{ color: '#dc2626' }}>*</span>}
                  </label>
                  {q.type === 'select' ? (
                    <select
                      className="form-control"
                      value={answers[q.id] || ''}
                      onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                      required={q.required}
                    >
                      <option value="">-- Select an option --</option>
                      {(q.options || []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : q.type === 'textarea' ? (
                    <textarea
                      className="form-control"
                      rows={3}
                      value={answers[q.id] || ''}
                      onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                      required={q.required}
                      maxLength={q.maxLength || 500}
                    />
                  ) : (
                    <input
                      type="text"
                      className="form-control"
                      value={answers[q.id] || ''}
                      onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                      required={q.required}
                      maxLength={q.maxLength || 500}
                    />
                  )}
                </div>
              ))}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '1.5rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowQuestionModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={registering}
                >
                  {registering ? 'Submitting...' : 'Submit & Register'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stripe Payment Modal */}
      {showPaymentModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.65)',
            backdropFilter: 'blur(4px)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              maxWidth: '480px',
              width: '100%',
              overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
              border: '1px solid #e2e8f0',
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)',
                color: '#ffffff',
                padding: '1.25rem 1.5rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '1.25rem' }}>💳</span>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0 }}>
                    Secure Ticket Checkout
                  </h3>
                </div>
                <p style={{ margin: '4px 0 0', fontSize: '0.78rem', color: '#c7d2fe' }}>
                  Powered by EventOS Platform Stripe Gateway
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                style={{
                  background: 'rgba(255,255,255,0.15)',
                  border: 'none',
                  color: '#ffffff',
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                ✕
              </button>
            </div>

            {/* Order Summary */}
            <div style={{ padding: '1.25rem 1.5rem', background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Event:</span>
                <strong style={{ fontSize: '0.85rem', color: '#0f172a' }}>{event.name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Order ID:</span>
                <code style={{ fontSize: '0.78rem', background: '#e2e8f0', padding: '1px 5px', borderRadius: '4px' }}>
                  {paymentData?.paymentId || 'PAY-PENDING'}
                </code>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px', paddingTop: '8px', borderTop: '1px dashed #cbd5e1' }}>
                <span style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>Total Due:</span>
                <span style={{ fontSize: '1.2rem', fontWeight: 800, color: '#4338ca' }}>
                  ${paymentData?.amount || event.price} {paymentData?.currency || event.currency || 'USD'}
                </span>
              </div>
            </div>

            {/* Payment Form */}
            <form onSubmit={handleProcessPayment} style={{ padding: '1.25rem 1.5rem' }}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                  Name on Card
                </label>
                <input
                  type="text"
                  required
                  value={cardDetails.name || user?.name || ''}
                  onChange={(e) => setCardDetails({ ...cardDetails, name: e.target.value })}
                  placeholder="Cardholder Name"
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                  }}
                />
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                  Card Number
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
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.95rem',
                    fontFamily: 'monospace',
                    letterSpacing: '0.05em',
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1.25rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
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
                      padding: '8px 12px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                      fontFamily: 'monospace',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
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
                      padding: '8px 12px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                      fontFamily: 'monospace',
                    }}
                  />
                </div>
              </div>

              <div
                style={{
                  background: paymentData?.stripeActive ? '#ecfdf5' : '#fffbeb',
                  border: `1px solid ${paymentData?.stripeActive ? '#a7f3d0' : '#fde68a'}`,
                  borderRadius: '6px',
                  padding: '8px 12px',
                  fontSize: '0.75rem',
                  color: paymentData?.stripeActive ? '#065f46' : '#92400e',
                  marginBottom: '1.25rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span>{paymentData?.stripeActive ? '🟢' : '🟡'}</span>
                <span>
                  {paymentData?.stripeActive
                    ? 'Live Stripe Gateway Active. Card will be verified directly by Stripe.'
                    : 'Simulation Mode: Live Stripe keys not set in Master Admin (/admin/settings). Real cards require Stripe keys.'}
                </span>
              </div>

              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowPaymentModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={paymentLoading || registering}
                  style={{
                    background: '#4f46e5',
                    borderColor: '#4f46e5',
                    fontWeight: 700,
                  }}
                >
                  {paymentLoading ? 'Authorizing Payment...' : `Confirm & Pay $${paymentData?.amount || event.price}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
