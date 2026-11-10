import { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  FileText,
  HelpCircle,
  Phone,
  Mail,
  Download,
  BookOpen,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import api from '../lib/api';
import { getEventPack } from '../lib/db';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import Button from '../ui/Button';
import Pill from '../ui/Pill';
import Skeleton from '../ui/Skeleton';
import EmptyState from '../ui/EmptyState';
import styles from './EventInfoPage.module.css';

export default function EventInfoPage() {
  const { id } = useParams();
  const isOnline = useOnlineStatus();

  const [event, setEvent] = useState(null);
  const [faqs, setFaqs] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [faqSearch, setFaqSearch] = useState('');
  const [openFaqIndex, setOpenFaqIndex] = useState(null);

  useEffect(() => {
    let mounted = true;

    const loadInfoData = async () => {
      setLoading(true);
      setNotFound(false);

      let eventData = null;
      let faqList = [];
      let contactList = [];
      let docList = [];

      try {
        const cached = await getEventPack(id);
        if (mounted && cached?.event) {
          eventData = cached.event;
          faqList = cached.faqs || [];
          contactList = cached.contacts || [];
          docList = cached.documents || [];
        }
      } catch {
        // IDB fallback
      }

      if (isOnline) {
        try {
          const [eventRes, faqRes, contactRes, docRes] = await Promise.all([
            api.get(`/events/${id}`),
            api.get(`/events/${id}/faqs`).catch(() => ({ data: { data: [] } })),
            api.get(`/events/${id}/contacts`).catch(() => ({ data: { data: [] } })),
            api.get(`/events/${id}/documents`).catch(() => ({ data: { data: [] } })),
          ]);

          if (mounted && eventRes.data.success) {
            eventData = eventRes.data.data;
            faqList = faqRes.data.data || [];
            contactList = contactRes.data.data || [];
            docList = docRes.data.data || [];
          }
        } catch (err) {
          if (mounted && err.response?.status === 404 && !eventData) {
            setNotFound(true);
          }
        }
      } else if (!eventData && mounted) {
        setNotFound(true);
      }

      if (mounted) {
        setEvent(eventData);
        setFaqs(faqList);
        setContacts(contactList);
        setDocuments(docList);
        setLoading(false);
      }
    };

    loadInfoData();
    return () => {
      mounted = false;
    };
  }, [id, isOnline]);

  const filteredFaqs = useMemo(() => {
    if (!faqSearch.trim()) return faqs;
    const q = faqSearch.trim().toLowerCase();
    return faqs.filter(
      (f) =>
        f.question?.toLowerCase().includes(q) ||
        f.answer?.toLowerCase().includes(q) ||
        f.category?.toLowerCase().includes(q)
    );
  }, [faqs, faqSearch]);

  const formatFileSize = (bytes) => {
    if (!bytes) return '0 KB';
    const kb = bytes / 1024;
    if (kb < 1024) return `${Math.round(kb)} KB`;
    return `${(kb / 1024).toFixed(1)} MB`;
  };

  if (loading) {
    return (
      <div className={styles.container}>
        <Skeleton height="32px" width="220px" style={{ marginBottom: '16px' }} />
        <Skeleton height="100px" style={{ marginBottom: '16px' }} />
        <Skeleton height="100px" />
      </div>
    );
  }

  if (notFound || !event) {
    return (
      <div className={styles.container} style={{ maxWidth: '600px', margin: '4rem auto', textAlign: 'center' }}>
        <EmptyState
          title="Information Not Available"
          description="The rules and FAQ directory for this event cannot be accessed."
          action={
            <Link to="/events">
              <Button variant="primary" size="sm">Discover Other Events</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const reg = event.registration || {};

  return (
    <div className={styles.container}>
      <Link to={`/events/${id}`} className={styles.backLink}>
        <ArrowLeft size={14} /> Back to Event Details
      </Link>

      <header className={styles.header}>
        <h1 className={styles.title}>Rules, FAQs & Key Contacts</h1>
        <p className={styles.subtitle}>
          Everything you need to know before and during the event.
        </p>
      </header>

      {/* Registration Eligibility */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>
            <FileText size={18} /> Registration Requirements & Eligibility
          </h2>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)' }}>
          <div>
            <strong style={{ color: 'var(--color-ink)' }}>Mode: </strong>
            <span style={{ textTransform: 'capitalize' }}>
              {reg.mode === 'none'
                ? 'Open Entry (Walk-In)'
                : reg.mode === 'external'
                ? 'External Portal'
                : 'EventOS Digital Pass'}
            </span>
          </div>
          {reg.eligibility && (
            <div>
              <strong style={{ color: 'var(--color-ink)' }}>Eligibility: </strong> {reg.eligibility}
            </div>
          )}
          {reg.maxAttendees && (
            <div>
              <strong style={{ color: 'var(--color-ink)' }}>Capacity: </strong> Limited to {reg.maxAttendees} attendees
            </div>
          )}
          {reg.opensAt && (
            <div>
              <strong style={{ color: 'var(--color-ink)' }}>Registration Window: </strong> {new Date(reg.opensAt).toLocaleDateString()}
              {reg.closesAt && ` to ${new Date(reg.closesAt).toLocaleDateString()}`}
            </div>
          )}
        </div>
      </section>

      {/* Official Rules */}
      {event.rules && (
        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>
              <BookOpen size={18} /> Official Rules & Guidelines
            </h2>
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)', lineHeight: 'var(--leading-normal)', whiteSpace: 'pre-wrap' }}>
            {event.rules}
          </div>
        </section>
      )}

      {/* Searchable FAQs */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>
            <HelpCircle size={18} /> Frequently Asked Questions
          </h2>
          <input
            type="text"
            value={faqSearch}
            onChange={(e) => setFaqSearch(e.target.value)}
            placeholder="Search FAQs..."
            className={styles.faqSearchInput}
            aria-label="Search FAQs"
          />
        </div>

        {filteredFaqs.length === 0 ? (
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', padding: 'var(--space-3) 0' }}>
            {faqSearch ? 'No FAQs match your search.' : 'No FAQs published yet.'}
          </div>
        ) : (
          <div>
            {filteredFaqs.map((faq, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={faq._id || idx} className={styles.faqItem}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className={`${styles.faqQuestion}${isOpen ? ` ${styles.faqQuestionOpen}` : ''}`}
                  >
                    <span>{faq.question}</span>
                    {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                  {isOpen && <div className={styles.faqAnswer}>{faq.answer}</div>}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Committee & Helpdesk Contacts */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>
            <Phone size={18} /> Event Coordinators & Helpdesk
          </h2>
        </div>

        {contacts.length === 0 ? (
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', padding: 'var(--space-2) 0' }}>
            No coordinator contacts listed for this event.
          </div>
        ) : (
          <div className={styles.contactsGrid}>
            {contacts.map((c) => (
              <div key={c._id} className={styles.contactCard}>
                <strong style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink)' }}>{c.name}</strong>
                {c.role && <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-accent)', fontWeight: 600 }}>{c.role}</span>}
                {c.committee && <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)' }}>{c.committee}</span>}

                <div style={{ marginTop: 'var(--space-2)', fontSize: 'var(--text-xs)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {c.phone && (
                    <a href={`tel:${c.phone}`} style={{ color: 'var(--color-ink)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Phone size={12} /> {c.phone}
                    </a>
                  )}
                  {c.email && (
                    <a href={`mailto:${c.email}`} style={{ color: 'var(--color-ink)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Mail size={12} /> {c.email}
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Downloadable Documents */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>
            <Download size={18} /> Downloadable Rulebooks & Assets
          </h2>
        </div>

        {documents.length === 0 ? (
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', padding: 'var(--space-2) 0' }}>
            No document attachments for this event.
          </div>
        ) : (
          <div>
            {documents.map((doc) => (
              <div key={doc._id} className={styles.docItem}>
                <div>
                  <strong style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink)', display: 'block' }}>
                    {doc.title}
                  </strong>
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)' }}>
                    {doc.fileName} • {formatFileSize(doc.size)} • {doc.kind}
                  </span>
                </div>

                <a
                  href={`/api/events/${id}/documents/${doc._id}/download`}
                  download={doc.fileName}
                  target="_blank"
                  rel="noreferrer"
                  style={{ textDecoration: 'none' }}
                >
                  <Button variant="secondary" size="sm">
                    <Download size={14} style={{ marginRight: '4px' }} />
                    Download
                  </Button>
                </a>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
