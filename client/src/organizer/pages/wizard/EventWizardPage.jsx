import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../../lib/api';
import { formatMoney } from '../../../lib/currency';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import FormField from '../../components/FormField';
import MapPicker from '../../components/MapPicker';
import StatusBadge from '../../components/StatusBadge';
import EventCard from '../../../ui/EventCard';
import Pill from '../../../ui/Pill';
import styles from './EventWizardPage.module.css';

// Preset configurations for event sections by event type
const SECTION_PRESETS = {
  fest: {
    schedule: true,
    map: true,
    rules: true,
    faqs: true,
    documents: true,
    contacts: true,
    announcements: true,
    incidents: true,
    volunteers: true,
  },
  hackathon: {
    schedule: true,
    map: true,
    rules: true,
    faqs: true,
    documents: true,
    contacts: true,
    announcements: true,
    incidents: true,
    volunteers: true,
  },
  workshop: {
    schedule: true,
    map: false,
    rules: false,
    faqs: true,
    documents: true,
    contacts: true,
    announcements: true,
    incidents: false,
    volunteers: false,
  },
  conference: {
    schedule: true,
    map: true,
    rules: false,
    faqs: true,
    documents: true,
    contacts: true,
    announcements: true,
    incidents: false,
    volunteers: true,
  },
  exhibition: {
    schedule: true,
    map: true,
    rules: false,
    faqs: true,
    documents: true,
    contacts: true,
    announcements: true,
    incidents: true,
    volunteers: true,
  },
  sports: {
    schedule: true,
    map: true,
    rules: true,
    faqs: false,
    documents: true,
    contacts: true,
    announcements: true,
    incidents: true,
    volunteers: true,
  },
  concert: {
    schedule: true,
    map: true,
    rules: true,
    faqs: true,
    documents: false,
    contacts: true,
    announcements: true,
    incidents: true,
    volunteers: true,
  },
  meetup: {
    schedule: true,
    map: true,
    rules: false,
    faqs: true,
    documents: false,
    contacts: true,
    announcements: true,
    incidents: false,
    volunteers: false,
  },
  webinar: {
    schedule: true,
    map: false,
    rules: false,
    faqs: true,
    documents: true,
    contacts: true,
    announcements: true,
    incidents: false,
    volunteers: false,
  },
  other: {
    schedule: true,
    map: true,
    rules: false,
    faqs: true,
    documents: false,
    contacts: true,
    announcements: true,
    incidents: false,
    volunteers: false,
  },
};

export default function EventWizardPage() {
  const { organizerUser, isAdmin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [currentStep, setCurrentStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    document.title = 'Create Event — EventOS';
  }, []);

  const [formData, setFormData] = useState({
    // Step 1: Basics
    name: '',
    tagline: '',
    eventType: 'fest',
    tags: '',
    description: '',
    bannerUrl: '',

    // Step 2: Dates & Venue
    startDate: '',
    endDate: '',
    venueName: '',
    venueAddress: '',
    venueMapUrl: '',
    lat: null,
    lng: null,

    // Step 3: Audience
    visibility: 'public',
    collegeId: organizerUser?.college?._id || '',
    privateInvites: '',

    // Step 4: Registration
    registrationMode: 'internal', // internal | external | none
    isPaid: false,
    price: 0,
    currency: 'USD',
    externalUrl: '',
    registrationOpensAt: '',
    registrationClosesAt: '',
    maxAttendees: 500,
    eligibility: '',
    waitlistEnabled: false,
    maxWaitlist: 100,
    approvalRequired: false,
    questions: [],

    // Step 5: Sections
    enabledSections: { ...SECTION_PRESETS.fest },
  });

  const updateField = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleTypeChange = (newType) => {
    setFormData((prev) => ({
      ...prev,
      eventType: newType,
      enabledSections: SECTION_PRESETS[newType] || prev.enabledSections,
    }));
  };

  const toggleSection = (sectionKey) => {
    setFormData((prev) => ({
      ...prev,
      enabledSections: {
        ...prev.enabledSections,
        [sectionKey]: !prev.enabledSections[sectionKey],
      },
    }));
  };

  // Step validations
  const validateStep = (stepNumber) => {
    const newErrors = {};

    if (stepNumber === 1) {
      if (!formData.name.trim()) newErrors.name = 'Event name is required';
      else if (formData.name.trim().length > 200) newErrors.name = 'Name must be 200 characters or fewer';
    } else if (stepNumber === 2) {
      if (!formData.startDate) newErrors.startDate = 'Start date and time is required';
      if (!formData.endDate) newErrors.endDate = 'End date and time is required';
      if (formData.startDate && formData.endDate) {
        if (new Date(formData.endDate) <= new Date(formData.startDate)) {
          newErrors.endDate = 'End date must be after start date';
        }
      }
      if (!formData.venueName.trim()) newErrors.venueName = 'Venue name is required';
    } else if (stepNumber === 3) {
      if (formData.visibility === 'college' && !formData.collegeId && !organizerUser?.college) {
        newErrors.visibility = 'College affiliation required for college-restricted visibility';
      }
    } else if (stepNumber === 4) {
      if (formData.registrationMode === 'external' && !formData.externalUrl.trim()) {
        newErrors.externalUrl = 'External registration URL is required';
      }
      if (formData.maxAttendees !== '' && Number(formData.maxAttendees) < 1) {
        newErrors.maxAttendees = 'Capacity must be at least 1';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const goToNextStep = () => {
    if (validateStep(currentStep)) {
      setCurrentStep((prev) => Math.min(6, prev + 1));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      toast.error('Please fix validation errors before proceeding');
    }
  };

  const goToPrevStep = () => {
    setCurrentStep((prev) => Math.max(1, prev - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Prepare payload for backend
  const buildPayload = (publishImmediately = false) => {
    const tagsArray = formData.tags
      ? formData.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

    const defaultStart = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const defaultEnd = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000 + 4 * 3600 * 1000).toISOString();

    const venue = formData.venueName.trim()
      ? {
          name: formData.venueName.trim(),
          address: formData.venueAddress.trim() || undefined,
          mapUrl: formData.venueMapUrl.trim() || undefined,
          lat: formData.lat !== null && formData.lat !== undefined ? Number(formData.lat) : undefined,
          lng: formData.lng !== null && formData.lng !== undefined ? Number(formData.lng) : undefined,
        }
      : publishImmediately
      ? undefined
      : { name: 'TBD' };

    const isPaid = Boolean(formData.isPaid);
    const price = isPaid ? Number(formData.price || 0) : 0;
    const currency = String(formData.currency || 'USD').toUpperCase();

    const registration = {
      mode: formData.registrationMode,
      isPaid,
      price,
      currency,
      externalUrl: formData.registrationMode === 'external' ? formData.externalUrl.trim() : undefined,
      opensAt: formData.registrationOpensAt ? new Date(formData.registrationOpensAt).toISOString() : undefined,
      closesAt: formData.registrationClosesAt ? new Date(formData.registrationClosesAt).toISOString() : undefined,
      maxAttendees: formData.maxAttendees ? parseInt(formData.maxAttendees, 10) : undefined,
      eligibility: formData.eligibility.trim() || undefined,
      waitlistEnabled: Boolean(formData.waitlistEnabled),
      maxWaitlist: formData.maxWaitlist ? parseInt(formData.maxWaitlist, 10) : 100,
      approvalRequired: Boolean(formData.approvalRequired),
      questions: formData.questions || [],
    };

    return {
      name: formData.name.trim(),
      tagline: formData.tagline.trim() || undefined,
      description: formData.description.trim() || undefined,
      eventType: formData.eventType,
      tags: tagsArray,
      isPaid,
      price,
      currency,
      status: publishImmediately ? 'published' : 'draft',
      bannerUrl: formData.bannerUrl.trim() || undefined,
      startDate: formData.startDate
        ? new Date(formData.startDate).toISOString()
        : publishImmediately
        ? undefined
        : defaultStart,
      endDate: formData.endDate
        ? new Date(formData.endDate).toISOString()
        : publishImmediately
        ? undefined
        : defaultEnd,
      venue,
      visibility: formData.visibility,
      college: isAdmin && formData.collegeId ? formData.collegeId : undefined,
      registration,
      enabledSections: formData.enabledSections,
      maxAttendees: registration.maxAttendees,
    };
  };

  const handleSaveDraft = async () => {
    if (!formData.name.trim()) {
      setErrors({ name: 'Event name is required to save a draft' });
      setCurrentStep(1);
      toast.error('Event name is required');
      return;
    }

    setSubmitting(true);
    try {
      const payload = buildPayload(false);
      const res = await api.post('/organizer/events', payload);
      if (res.data.success) {
        toast.success('Draft event saved successfully!');
        const createdId = res.data.data._id;

        // If private invites exist, add them
        if (formData.visibility === 'private' && formData.privateInvites.trim()) {
          const emails = formData.privateInvites
            .split(/[\n,]/)
            .map((e) => e.trim().toLowerCase())
            .filter(Boolean);
          for (const email of emails) {
            try {
              await api.post(`/organizer/events/${createdId}/private-access`, { email });
            } catch {
              // Ignore individual invite errors on draft save
            }
          }
        }

        navigate(`/organizer/events/${createdId}`);
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to save event draft';
      toast.error(msg);
      if (err.response?.data?.errors) {
        setErrors(err.response.data.errors);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePublishNow = async () => {
    // Validate steps 1, 2, 4
    if (!validateStep(1) || !validateStep(2) || !validateStep(4)) {
      toast.error('Please complete all required fields before publishing');
      return;
    }

    setSubmitting(true);
    try {
      const payload = buildPayload(true);
      const createRes = await api.post('/organizer/events', payload);
      if (createRes.data.success) {
        const eventId = createRes.data.data._id;

        // Ensure published if backend didn't set published status on creation
        if (createRes.data.data.status !== 'published') {
          await api.post(`/organizer/events/${eventId}/publish`);
        }
        toast.success('Event created and published successfully! 🚀');
        navigate(`/organizer/events/${eventId}`);
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to publish event';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  // Step 6 checklist evaluation
  const reviewItems = [
    { label: 'Event Basics (Name & Type)', ok: Boolean(formData.name.trim() && formData.eventType) },
    { label: 'Start & End Dates', ok: Boolean(formData.startDate && formData.endDate && new Date(formData.endDate) > new Date(formData.startDate)) },
    { label: 'Venue Specified', ok: Boolean(formData.venueName.trim()) },
    { label: 'Audience Visibility Configured', ok: Boolean(formData.visibility) },
    { label: 'Registration Mode Configured', ok: Boolean(formData.registrationMode && (formData.registrationMode !== 'external' || formData.externalUrl.trim())) },
  ];

  const canPublish = reviewItems.every((item) => item.ok);

  const previewD = formData.startDate ? new Date(formData.startDate) : null;
  const previewDay = previewD && !isNaN(previewD.getTime()) ? String(previewD.getDate()).padStart(2, '0') : '12';
  const previewWeekday = previewD && !isNaN(previewD.getTime()) ? previewD.toLocaleDateString(undefined, { weekday: 'long' }) : 'Thursday';
  const previewTime = previewD && !isNaN(previewD.getTime()) ? previewD.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '';

  return (
    <div className={styles.container}>
      {/* Header */}
      <div className={styles.topBar}>
        <div>
          <h1>Create event</h1>
          <p>Step {currentStep} of 6. You can save a draft at any stage.</p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={handleSaveDraft}
          disabled={submitting}
        >
          {submitting ? 'Saving...' : 'Save draft'}
        </button>
      </div>

      {/* Wizard Progress Bar */}
      <nav aria-label="Creation wizard steps" className={styles.stepNav}>
        {[
          { num: 1, label: 'Basics' },
          { num: 2, label: 'Dates & venue' },
          { num: 3, label: 'Audience' },
          { num: 4, label: 'Registration' },
          { num: 5, label: 'Sections' },
          { num: 6, label: 'Review' },
        ].map((s) => {
          const isCompleted = s.num < currentStep;
          const isCurrent = s.num === currentStep;
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => setCurrentStep(s.num)}
              className={`${styles.stepBtn} ${isCurrent ? styles.stepBtnActive : ''} ${isCompleted ? styles.stepBtnCompleted : ''}`}
            >
              <span className={styles.stepNum}>
                {isCompleted ? '✓' : `0${s.num}`}
              </span>
              <span>{s.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Layout: Form Card + Sticky Live Preview */}
      <div className={styles.layout}>
        <div className={styles.card}>
          {/* STEP 1: BASICS */}
          {currentStep === 1 && (
            <div>
              <h2 className={styles.cardTitle}>Step 1: Event Basics</h2>
              <p className={styles.cardLead}>
                Give your event a clear title, category, and descriptive summary.
              </p>

              <FormField
                id="event-name"
                label="Event Name"
                required
                placeholder="e.g. Annual Tech Symposium 2026"
                value={formData.name}
                onChange={(e) => updateField('name', e.target.value)}
                error={errors.name}
              />

              <FormField
                id="event-tagline"
                label="Tagline / Short Summary"
                placeholder="e.g. Innovate, Build, and Code for the Future"
                value={formData.tagline}
                onChange={(e) => updateField('tagline', e.target.value)}
                hint="Shown in event preview cards (recommended under 150 characters)"
              />

              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: 'var(--ink, #0F0F10)', marginBottom: '8px' }}>
                  Select Category
                </label>
                <div className={styles.categoryPicker} aria-label="Visual Category Selector">
                  {[
                    { type: 'fest', label: 'Fest', color: '#FF9A2E' },
                    { type: 'concert', label: 'Music / Concert', color: '#FF9BC2' },
                    { type: 'conference', label: 'Conference', color: '#2F5BFF' },
                    { type: 'hackathon', label: 'Hackathon', color: '#FF6B4A' },
                    { type: 'workshop', label: 'Workshop', color: '#FFC932' },
                    { type: 'sports', label: 'Sports', color: '#C6E64A' },
                    { type: 'exhibition', label: 'Exhibition', color: '#7CC8FF' },
                    { type: 'meetup', label: 'Meetup', color: '#9AE6B4' },
                    { type: 'webinar', label: 'Webinar', color: '#A78BFA' },
                    { type: 'other', label: 'Other', color: '#E2DDCF' },
                  ].map((c) => (
                    <div
                      key={c.type}
                      onClick={() => handleTypeChange(c.type)}
                      className={`${styles.categoryCard} ${formData.eventType === c.type ? styles.categoryCardSelected : ''}`}
                    >
                      <span className={styles.categoryDot} style={{ background: c.color }} />
                      <span style={{ fontSize: '12px', fontWeight: 700 }}>{c.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              <FormField
                id="event-type"
                label="Event Type"
                type="select"
                value={formData.eventType}
                onChange={(e) => handleTypeChange(e.target.value)}
                hint="Controls section presets and default features"
              >
              <option value="fest">Fest / Festival (Multi-activity)</option>
              <option value="concert">Music / Concert / Live Show</option>
              <option value="hackathon">Hackathon</option>
              <option value="workshop">Hands-on Workshop</option>
              <option value="conference">Conference</option>
              <option value="exhibition">Exhibition / Product Showcase</option>
              <option value="sports">Sports Tournament</option>
              <option value="meetup">Community Meetup / Networking</option>
              <option value="webinar">Webinar / Online Session</option>
              <option value="other">Other Event</option>
            </FormField>

            <FormField
              id="event-tags"
              label="Category Tags"
              placeholder="ai, robotics, coding, hackathon (comma-separated)"
              value={formData.tags}
              onChange={(e) => updateField('tags', e.target.value)}
              hint="Helps attendees search and filter events"
            />

            <FormField
              id="event-description"
              label="Full Description"
              type="textarea"
              rows={4}
              placeholder="Provide a detailed overview of the event, eligibility, tracks, and what participants can expect..."
              value={formData.description}
              onChange={(e) => updateField('description', e.target.value)}
            />

            <FormField
              id="event-banner"
              label="Banner Image URL"
              placeholder="https://example.com/banner.jpg"
              value={formData.bannerUrl}
              onChange={(e) => updateField('bannerUrl', e.target.value)}
              hint="Recommended aspect ratio 16:9 for optimal display"
            />
          </div>
        )}

        {/* STEP 2: DATES AND VENUE */}
        {currentStep === 2 && (
          <div>
            <h2 className={styles.cardTitle}>Step 2: Dates and Venue</h2>
            <p className={styles.cardLead}>
              Specify the timeline and location coordinates. Times are shown in your browser&apos;s local timezone ({Intl.DateTimeFormat().resolvedOptions().timeZone}).
            </p>

            <div className={styles.twoCol}>
              <FormField
                id="event-start-date"
                label="Start Date & Time"
                type="datetime-local"
                required
                value={formData.startDate}
                onChange={(e) => updateField('startDate', e.target.value)}
                error={errors.startDate}
              />

              <FormField
                id="event-end-date"
                label="End Date & Time"
                type="datetime-local"
                required
                value={formData.endDate}
                onChange={(e) => updateField('endDate', e.target.value)}
                error={errors.endDate}
              />
            </div>

            <FormField
              id="event-venue-name"
              label="Venue Name"
              required
              placeholder="e.g. Ramanujan Auditorium, Main Campus"
              value={formData.venueName}
              onChange={(e) => updateField('venueName', e.target.value)}
              error={errors.venueName}
            />

            <FormField
              id="event-venue-address"
              label="Physical Address / Landmark"
              placeholder="e.g. North Block 3rd Floor, University Circle"
              value={formData.venueAddress}
              onChange={(e) => updateField('venueAddress', e.target.value)}
            />

            <FormField
              id="event-venue-map-url"
              label="External Map Link (Google Maps / OpenStreetMap)"
              placeholder="https://maps.google.com/?q=..."
              value={formData.venueMapUrl}
              onChange={(e) => updateField('venueMapUrl', e.target.value)}
            />

            <MapPicker
              lat={formData.lat}
              lng={formData.lng}
              onChange={({ lat, lng }) => {
                updateField('lat', lat);
                updateField('lng', lng);
              }}
            />
          </div>
        )}

        {/* STEP 3: AUDIENCE & VISIBILITY */}
        {currentStep === 3 && (
          <div>
            <h2 className={styles.cardTitle}>Step 3: Audience and College Visibility</h2>
            <p className={styles.cardLead}>
              Choose who can discover and register for this event. Visibility is strictly enforced on all APIs.
            </p>

            <div className={styles.radioList}>
              <label
                className={`${styles.radioCard} ${formData.visibility === 'college' ? styles.radioCardSelected : ''}`}
              >
                <input
                  type="radio"
                  name="visibility"
                  value="college"
                  checked={formData.visibility === 'college'}
                  onChange={(e) => updateField('visibility', e.target.value)}
                  style={{ marginTop: '3px' }}
                />
                <div>
                  <div className={styles.radioTitleRow}>
                    <strong>🏛️ College-Restricted</strong>
                    <StatusBadge status="college" />
                  </div>
                  <p className={styles.radioDesc}>
                    Only verified students and staff from{' '}
                    <strong>{organizerUser?.college?.name || 'your college'}</strong> can see, search, or register for this event. Hidden from visitors and students from other colleges.
                  </p>
                </div>
              </label>

              <label
                className={`${styles.radioCard} ${formData.visibility === 'public' ? styles.radioCardSelected : ''}`}
              >
                <input
                  type="radio"
                  name="visibility"
                  value="public"
                  checked={formData.visibility === 'public'}
                  onChange={(e) => updateField('visibility', e.target.value)}
                  style={{ marginTop: '3px' }}
                />
                <div>
                  <div className={styles.radioTitleRow}>
                    <strong>🌐 Public (Open to All)</strong>
                    <StatusBadge status="public" />
                  </div>
                  <p className={styles.radioDesc}>
                    Visible to all college students, guest attendees, and visitors. Appears on public explore boards.
                  </p>
                </div>
              </label>

              <label
                className={`${styles.radioCard} ${formData.visibility === 'private' ? styles.radioCardSelected : ''}`}
              >
                <input
                  type="radio"
                  name="visibility"
                  value="private"
                  checked={formData.visibility === 'private'}
                  onChange={(e) => updateField('visibility', e.target.value)}
                  style={{ marginTop: '3px' }}
                />
                <div>
                  <div className={styles.radioTitleRow}>
                    <strong>🔒 Private (Invite Only)</strong>
                    <StatusBadge status="private" />
                  </div>
                  <p className={styles.radioDesc}>
                    Hidden from search and lists entirely (returns 404 to everyone else). Visible only to event staff and explicitly invited attendee emails.
                  </p>
                </div>
              </label>
            </div>

            {formData.visibility === 'private' && (
              <FormField
                id="private-invites"
                label="Invite Attendee Emails (Optional)"
                type="textarea"
                rows={3}
                placeholder="alice@college.edu, bob@college.edu"
                value={formData.privateInvites}
                onChange={(e) => updateField('privateInvites', e.target.value)}
                hint="Invited emails can view the event once their email is verified"
              />
            )}
          </div>
        )}

        {/* STEP 4: REGISTRATION */}
        {currentStep === 4 && (
          <div>
            <h2 className={styles.cardTitle}>Step 4: Registration Settings</h2>
            <p className={styles.cardLead}>
              Configure how attendees sign up and ticket capacity.
            </p>

            <FormField
              id="registration-mode"
              label="Registration Mode"
              type="select"
              value={formData.registrationMode}
              onChange={(e) => updateField('registrationMode', e.target.value)}
            >
              <option value="internal">🎟️ EventOS Internal Registration (QR Tickets)</option>
              <option value="external">🔗 External Registration Link (Google Form, Unstop, etc.)</option>
              <option value="none">🚫 No Registration Required (Walk-in / Open Entry)</option>
            </FormField>

            {/* Event Pricing Option */}
            <div className={styles.pricingBox}>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: 'var(--ink, #0F0F10)', marginBottom: '10px' }}>
                Event Admission & Ticket Pricing
              </label>
              <div className={styles.pricingGrid}>
                <label className={`${styles.pricingOption} ${!formData.isPaid ? styles.pricingOptionSelected : ''}`}>
                  <input
                    type="radio"
                    name="isPaid"
                    checked={!formData.isPaid}
                    onChange={() => updateField('isPaid', false)}
                  />
                  <span>Free Admission (Open RSVP)</span>
                </label>
                <label className={`${styles.pricingOption} ${formData.isPaid ? styles.pricingOptionSelected : ''}`}>
                  <input
                    type="radio"
                    name="isPaid"
                    checked={formData.isPaid}
                    onChange={() => updateField('isPaid', true)}
                  />
                  <span>Paid Ticket Event</span>
                </label>
              </div>

              {formData.isPaid && (
                <div className={styles.twoCol} style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid var(--rule, #E4E0D4)' }}>
                  <FormField
                    id="ticket-price"
                    label="Ticket Price"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="e.g. 25.00"
                    value={formData.price}
                    onChange={(e) => updateField('price', e.target.value)}
                    hint="Collected via platform Stripe account"
                  />
                  <FormField
                    id="ticket-currency"
                    label="Currency"
                    type="select"
                    value={formData.currency}
                    onChange={(e) => updateField('currency', e.target.value)}
                  >
                    <option value="USD">USD ($ - US Dollar)</option>
                    <option value="EUR">EUR (€ - Euro)</option>
                    <option value="GBP">GBP (£ - British Pound)</option>
                    <option value="INR">INR (₹ - Indian Rupee)</option>
                    <option value="CAD">CAD ($ - Canadian Dollar)</option>
                    <option value="AUD">AUD ($ - Australian Dollar)</option>
                  </FormField>
                </div>
              )}
            </div>

            {formData.registrationMode === 'external' && (
              <FormField
                id="external-reg-url"
                label="External Registration URL"
                required
                placeholder="https://forms.gle/... or https://unstop.com/..."
                value={formData.externalUrl}
                onChange={(e) => updateField('externalUrl', e.target.value)}
                error={errors.externalUrl}
              />
            )}

            {formData.registrationMode === 'internal' && (
              <>
                <div className={styles.twoCol}>
                  <FormField
                    id="reg-capacity"
                    label="Maximum Attendees Capacity"
                    type="number"
                    min="1"
                    placeholder="e.g. 200"
                    value={formData.maxAttendees}
                    onChange={(e) => updateField('maxAttendees', e.target.value)}
                    error={errors.maxAttendees}
                    hint="Atomic capacity check enforced by server"
                  />
                  <FormField
                    id="reg-eligibility"
                    label="Eligibility Criteria"
                    placeholder="e.g. Open to 2nd & 3rd year CS students"
                    value={formData.eligibility}
                    onChange={(e) => updateField('eligibility', e.target.value)}
                  />
                </div>

                <div className={styles.twoCol}>
                  <FormField
                    id="reg-opens-at"
                    label="Registration Opens At (Optional)"
                    type="datetime-local"
                    value={formData.registrationOpensAt}
                    onChange={(e) => updateField('registrationOpensAt', e.target.value)}
                  />
                  <FormField
                    id="reg-closes-at"
                    label="Registration Closes At (Optional)"
                    type="datetime-local"
                    value={formData.registrationClosesAt}
                    onChange={(e) => updateField('registrationClosesAt', e.target.value)}
                  />
                </div>

                {/* Waitlist & Approval Toggles */}
                <div className={styles.togglesBox}>
                  <label className={styles.checkboxRow} htmlFor="enable-waitlist">
                    <input
                      id="enable-waitlist"
                      type="checkbox"
                      checked={formData.waitlistEnabled}
                      onChange={(e) => updateField('waitlistEnabled', e.target.checked)}
                    />
                    <span className={styles.checkboxLabel}>
                      Enable Waitlist Queue (Auto-promote applicants when spots open up)
                    </span>
                  </label>

                  <label className={styles.checkboxRow} htmlFor="require-approval">
                    <input
                      id="require-approval"
                      type="checkbox"
                      checked={formData.approvalRequired}
                      onChange={(e) => updateField('approvalRequired', e.target.checked)}
                    />
                    <span className={styles.checkboxLabel}>
                      Require Organizer Approval before tickets are issued
                    </span>
                  </label>
                </div>

                {/* Custom Registration Questions */}
                <div style={{ marginTop: '24px' }}>
                  <div className={styles.questionsHeader}>
                    <div>
                      <h4 style={{ fontSize: '15px', fontWeight: 800, margin: 0, color: 'var(--ink, #0F0F10)' }}>
                        Custom Attendee Questions ({formData.questions?.length || 0}/10)
                      </h4>
                      <p style={{ fontSize: '13px', color: 'var(--muted, #5E6068)', margin: '2px 0 0' }}>
                        Ask attendees for T-shirt sizes, dietary preferences, portfolio links, or custom notes.
                      </p>
                    </div>
                    {(formData.questions?.length || 0) < 10 && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          const qId = `q_${Date.now()}`;
                          const newQ = { id: qId, label: '', type: 'text', required: false, options: [] };
                          updateField('questions', [...(formData.questions || []), newQ]);
                        }}
                      >
                        + Add Question
                      </button>
                    )}
                  </div>

                  {(formData.questions || []).map((q, idx) => (
                    <div key={q.id} className={styles.questionItem}>
                      <div className={styles.questionControls}>
                        <div style={{ flex: '1 1 200px' }}>
                          <input
                            type="text"
                            className="ctl"
                            placeholder="Question label (e.g. T-Shirt Size, GitHub Profile)"
                            value={q.label}
                            onChange={(e) => {
                              const updated = [...formData.questions];
                              updated[idx].label = e.target.value;
                              updateField('questions', updated);
                            }}
                            required
                          />
                        </div>
                        <div style={{ width: '140px' }}>
                          <select
                            className="ctl"
                            value={q.type}
                            onChange={(e) => {
                              const updated = [...formData.questions];
                              updated[idx].type = e.target.value;
                              updateField('questions', updated);
                            }}
                          >
                            <option value="text">Text Input</option>
                            <option value="select">Dropdown</option>
                            <option value="textarea">Paragraph</option>
                          </select>
                        </div>
                        <label className={styles.checkboxRow} htmlFor={`req-${q.id}`} style={{ height: '44px' }}>
                          <input
                            id={`req-${q.id}`}
                            type="checkbox"
                            checked={q.required}
                            onChange={(e) => {
                              const updated = [...formData.questions];
                              updated[idx].required = e.target.checked;
                              updateField('questions', updated);
                            }}
                          />
                          <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink, #0F0F10)' }}>Required</span>
                        </label>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ height: '44px', padding: '0 12px', color: '#C2261D' }}
                          onClick={() => {
                            const updated = formData.questions.filter((_, i) => i !== idx);
                            updateField('questions', updated);
                          }}
                        >
                          ✕
                        </button>
                      </div>

                      {q.type === 'select' && (
                        <div style={{ marginTop: '10px' }}>
                          <input
                            type="text"
                            className="ctl"
                            placeholder="Comma-separated options (e.g. Small, Medium, Large, XL)"
                            value={q.options ? q.options.join(', ') : ''}
                            onChange={(e) => {
                              const updated = [...formData.questions];
                              updated[idx].options = e.target.value
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean);
                              updateField('questions', updated);
                            }}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* STEP 5: SECTIONS */}
        {currentStep === 5 && (
          <div>
            <h2 className={styles.cardTitle}>Step 5: Optional Event Sections</h2>
            <p className={styles.cardLead}>
              Choose which operational sections to enable. Only name, dates, and venue are mandatory; everything else is optional.
            </p>

            <div className={styles.presetRow}>
              <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink, #0F0F10)' }}>
                Presets:
              </span>
              {['fest', 'hackathon', 'workshop', 'conference', 'sports'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleTypeChange(preset)}
                  style={{ textTransform: 'capitalize', fontSize: '12px', padding: '4px 12px' }}
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className={styles.sectionGrid}>
              {[
                { key: 'schedule', label: '📅 Detailed Schedule', desc: 'Sub-events, tracks & sessions' },
                { key: 'map', label: '🗺️ Map & Zones', desc: 'Venue map pins and zone markers' },
                { key: 'faqs', label: '❓ FAQs', desc: 'Frequently asked questions' },
                { key: 'rules', label: '📜 Rules & Guidelines', desc: 'Official event guidelines' },
                { key: 'documents', label: '📁 Documents & Rulebooks', desc: 'PDF rulebooks and brochures' },
                { key: 'contacts', label: '📞 Committee Contacts', desc: 'Staff and student organizer directory' },
                { key: 'announcements', label: '📢 Live Announcements', desc: 'Real-time broadcast notices' },
                { key: 'incidents', label: '🚨 Incident Reporting', desc: 'Attendee reporting & resolution' },
                { key: 'volunteers', label: '🤝 Volunteer Operations', desc: 'Volunteer roster & tasks' },
              ].map(({ key, label, desc }) => {
                const isEnabled = Boolean(formData.enabledSections[key]);
                return (
                  <label
                    key={key}
                    className={`${styles.sectionItem} ${isEnabled ? styles.sectionItemActive : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={isEnabled}
                      onChange={() => toggleSection(key)}
                      style={{ marginTop: '2px' }}
                    />
                    <div>
                      <div className={styles.sectionTitle}>{label}</div>
                      <div className={styles.sectionDesc}>{desc}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 6: REVIEW AND PUBLISH */}
        {currentStep === 6 && (
          <div>
            <h2 className={styles.cardTitle}>Step 6: Review & Readiness Checklist</h2>
            <p className={styles.cardLead}>
              Check required fields before publishing. You can publish now or save as a draft to edit later.
            </p>

            <div className={styles.reviewList}>
              {reviewItems.map((item, i) => (
                <div
                  key={i}
                  className={`${styles.reviewItem} ${item.ok ? styles.reviewItemOk : styles.reviewItemIncomplete}`}
                >
                  <span style={{ fontSize: '14px', fontWeight: 700, color: item.ok ? '#0E8F4F' : '#C2261D' }}>
                    {item.label}
                  </span>
                  <span style={{ fontSize: '13px', fontWeight: 800, color: item.ok ? '#0E8F4F' : '#C2261D' }}>
                    {item.ok ? '✓ Ready' : '✗ Incomplete'}
                  </span>
                </div>
              ))}
            </div>

            <div className={styles.reviewSummary}>
              <h3>Summary</h3>
              <p>
                <strong>Title:</strong> {formData.name || 'Untitled'} ({formData.eventType})
              </p>
              <p>
                <strong>Dates:</strong> {formData.startDate ? new Date(formData.startDate).toLocaleString() : 'Not set'} →{' '}
                {formData.endDate ? new Date(formData.endDate).toLocaleString() : 'Not set'}
              </p>
              <p>
                <strong>Venue:</strong> {formData.venueName || 'Not set'}
              </p>
              <p>
                <strong>Visibility:</strong> <StatusBadge status={formData.visibility} />
              </p>
            </div>
          </div>
        )}

        {/* Action Bar */}
        <div className={styles.actionBar}>
            <div>
              {currentStep > 1 && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={goToPrevStep}
                  disabled={submitting}
                >
                  ← Back
                </button>
              )}
            </div>

            <div className={styles.actionRight}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleSaveDraft}
                disabled={submitting}
              >
                {submitting ? 'Saving...' : 'Save draft'}
              </button>

              {currentStep < 6 ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={goToNextStep}
                  disabled={submitting}
                >
                  Next step →
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handlePublishNow}
                  disabled={!canPublish || submitting}
                >
                  {submitting ? 'Publishing...' : 'Publish event'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Live Preview Side Column */}
        <aside className={styles.previewCol} aria-label="Event preview">
          <div className={styles.previewHeader}>
            <span className={styles.previewBadge}>Live Preview</span>
            <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted, #5E6068)' }}>Public Feed</span>
          </div>

          <div style={{ pointerEvents: 'none' }}>
            <EventCard
              to="#"
              category={formData.eventType}
              day={previewDay}
              weekday={previewWeekday}
              title={formData.name.trim() || 'Your Event Title'}
              time={previewTime ? `${previewTime} IST` : 'Time not set'}
              venue={formData.venueName.trim() || 'Venue not set yet'}
              pill={
                formData.isPaid && formData.price > 0 ? (
                  <Pill variant="neutral">{formatMoney(formData.price, formData.currency)}</Pill>
                ) : (
                  <Pill variant="in">Free</Pill>
                )
              }
            />
          </div>

          <p className={styles.previewHint}>
            This live card updates in real time as you configure event titles, dates, categories and pricing.
          </p>
        </aside>
      </div>
    </div>
  );
}
