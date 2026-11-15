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
import EmptyTicket from '../ui/EmptyTicket';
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
      <div className={styles.container} style={{ maxWidth: '640px', margin: '4rem auto' }}>
        <EmptyTicket
          title="Information not found"
          description="The guidelines and directory for this event cannot be accessed."
          action={
            <Button as={Link} to="/events" variant="primary">
              Discover events
            </Button>
          }
        />
      </div>
    );
  }

  const reg = event.registration || {};

  return (
    <div className={styles.container}>
      <Link to={`/events/${id}`} className={styles.backLink}>
        <ArrowLeft size={14} /> Back to event details
      </Link>

      <header className={styles.header}>
        <h1 className={styles.title}>Rules, answers & contacts</h1>
        <p className={styles.subtitle}>
          Information and guidelines for {event.name}.
        </p>
      </header>

      {/* Registration Eligibility Facts */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Registration & eligibility</h2>
        <div className="facts">
          <div>
            <div className="l">Entry access</div>
            <div className="v">
              {reg.mode === 'none'
                ? 'Open entry (walk-in)'
                : reg.mode === 'external'
                ? 'External portal'
                : 'Digital pass'}
            </div>
          </div>
          <div>
            <div className="l">Eligibility</div>
            <div className="v" style={{ fontSize: '18px' }}>
              {reg.eligibility || 'All participants welcome'}
            </div>
          </div>
          {reg.maxAttendees && (
            <div>
              <div className="l">Total capacity</div>
              <div className="v">
                {reg.maxAttendees} <span style={{ fontSize: '15px', fontWeight: 400, color: 'var(--color-muted)' }}>seats</span>
              </div>
            </div>
          )}
          {reg.opensAt && (
            <div>
              <div className="l">Registration window</div>
              <div className="v" style={{ fontSize: '16px' }}>
                {new Date(reg.opensAt).toLocaleDateString()}
                {reg.closesAt && ` to ${new Date(reg.closesAt).toLocaleDateString()}`}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Official Rules */}
      {event.rules && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Official rules</h2>
          <div style={{ fontSize: '15px', color: 'var(--color-ink-2)', lineHeight: 1.6, whiteSpace: 'pre-wrap', maxWidth: '68ch' }}>
            {event.rules}
          </div>
        </section>
      )}

      {/* Searchable FAQs */}
      <section className={styles.section}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '16px' }}>
          <h2 className={styles.sectionTitle} style={{ margin: 0 }}>
            Frequently asked questions
          </h2>
          <input
            type="text"
            value={faqSearch}
            onChange={(e) => setFaqSearch(e.target.value)}
            placeholder="Search answers..."
            className="ctl"
            style={{ maxWidth: '240px', minHeight: '44px' }}
            aria-label="Search FAQs"
          />
        </div>

        {filteredFaqs.length === 0 ? (
          <div style={{ fontSize: '14px', color: 'var(--color-muted)', padding: '16px 0', borderTop: '1px solid var(--color-rule)' }}>
            {faqSearch ? 'No answers match your search.' : 'No questions published yet.'}
          </div>
        ) : (
          <div style={{ borderTop: '1px solid var(--color-ink)' }}>
            {filteredFaqs.map((faq, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={faq._id || idx} className={styles.faqItem}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className={styles.faqQuestion}
                    aria-expanded={isOpen}
                  >
                    <span>{faq.question}</span>
                    {isOpen ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                  </button>
                  {isOpen && <div className={styles.faqAnswer}>{faq.answer}</div>}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Committee & Helpdesk Contacts */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>
          Coordinators & contacts
        </h2>

        {contacts.length === 0 ? (
          <div style={{ fontSize: '14px', color: 'var(--color-muted)', padding: '16px 0', borderTop: '1px solid var(--color-rule)' }}>
            No coordinator contacts listed for this event.
          </div>
        ) : (
          <ul className="ruled-list">
            {contacts.map((c) => (
              <li key={c._id}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '16px', fontWeight: 600, color: 'var(--color-ink)' }}>{c.name}</span>
                    {c.role && <Pill variant="quiet">{c.role}</Pill>}
                  </div>
                  {c.committee && (
                    <div style={{ fontSize: '14px', color: 'var(--color-muted)', marginTop: '2px' }}>
                      {c.committee}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '16px', alignItems: 'center', fontSize: '14px' }}>
                  {c.phone && (
                    <a href={`tel:${c.phone}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Phone size={13} aria-hidden="true" /> {c.phone}
                    </a>
                  )}
                  {c.email && (
                    <a href={`mailto:${c.email}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Mail size={13} aria-hidden="true" /> {c.email}
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Downloadable Documents */}
      {documents.length > 0 && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>
            Rulebooks & attachments
          </h2>
          <ul className="ruled-list">
            {documents.map((doc) => (
              <li key={doc._id}>
                <div>
                  <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--color-ink)' }}>
                    {doc.title}
                  </div>
                  <div style={{ fontSize: '13px', color: 'var(--color-muted)', marginTop: '2px' }}>
                    {doc.fileName} · <span className="mono">{formatFileSize(doc.size)}</span> · {doc.kind}
                  </div>
                </div>

                <a
                  href={`/api/events/${id}/documents/${doc._id}/download`}
                  download={doc.fileName}
                  target="_blank"
                  rel="noreferrer"
                  style={{ textDecoration: 'none' }}
                >
                  <Button variant="secondary" size="sm">
                    <Download size={13} style={{ marginRight: '6px' }} aria-hidden="true" />
                    Download
                  </Button>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
