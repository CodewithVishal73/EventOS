import { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../lib/api';
import { getEventPack } from '../lib/db';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import EmptyState from '../organizer/components/EmptyState';
import SkeletonLoader from '../organizer/components/SkeletonLoader';

export default function EventInfoPage() {
  const { id } = useParams();
  const isOnline = useOnlineStatus();

  const [event, setEvent] = useState(null);
  const [faqs, setFaqs] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Search filter for FAQs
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

      // Check offline pack first
      try {
        const cached = await getEventPack(id);
        if (mounted && cached?.event) {
          eventData = cached.event;
          faqList = cached.faqs || [];
          contactList = cached.contacts || [];
          docList = cached.documents || [];
        }
      } catch {
        // IDB lookup failed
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
      (f) => f.question?.toLowerCase().includes(q) || f.answer?.toLowerCase().includes(q) || f.category?.toLowerCase().includes(q)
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
      <div style={{ maxWidth: '900px', margin: '2rem auto', padding: '0 1rem' }}>
        <SkeletonLoader count={4} type="row" />
      </div>
    );
  }

  if (notFound || !event) {
    return (
      <div style={{ maxWidth: '600px', margin: '4rem auto', padding: '0 1rem' }}>
        <EmptyState
          icon="ℹ️"
          title="Information Not Available"
          description="The rules and FAQ directory for this event cannot be accessed."
          action={
            <Link to="/events" className="btn btn-primary btn-sm">
              Discover Other Events
            </Link>
          }
        />
      </div>
    );
  }

  const reg = event.registration || {};

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: '1.5rem 1rem 4rem' }}>
      {/* Header & Back Link */}
      <div style={{ marginBottom: '1.5rem' }}>
        <Link
          to={`/events/${id}`}
          style={{ fontSize: '0.85rem', color: '#2563eb', textDecoration: 'none', fontWeight: 600 }}
        >
          ← Back to Event Details
        </Link>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0f172a', marginTop: '0.5rem' }}>
          Rules, FAQs & Key Contacts
        </h1>
        <p style={{ fontSize: '0.875rem', color: '#64748b' }}>
          Everything you need to know before and during the event.
        </p>
      </div>

      {/* Registration Eligibility Card */}
      <div
        style={{
          background: 'var(--color-surface, #ffffff)',
          borderRadius: 'var(--radius-md, 12px)',
          border: '1px solid var(--color-border, #e2e8f0)',
          padding: '1.5rem',
          marginBottom: '1.75rem',
        }}
      >
        <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.75rem' }}>
          📋 Registration Requirements & Eligibility
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.875rem' }}>
          <div>
            <strong>Mode:</strong>{' '}
            <span style={{ textTransform: 'capitalize' }}>
              {reg.mode === 'none' ? 'Open Entry (Walk-In)' : reg.mode === 'external' ? 'External Portal' : 'EventOS Digital Pass'}
            </span>
          </div>
          {reg.eligibility && (
            <div>
              <strong>Eligibility Criteria:</strong> {reg.eligibility}
            </div>
          )}
          {reg.maxAttendees && (
            <div>
              <strong>Capacity:</strong> Limited to {reg.maxAttendees} attendees
            </div>
          )}
          {reg.opensAt && (
            <div>
              <strong>Registration Window:</strong> {new Date(reg.opensAt).toLocaleDateString()}
              {reg.closesAt && ` to ${new Date(reg.closesAt).toLocaleDateString()}`}
            </div>
          )}
        </div>
      </div>

      {/* Rules Section (if rules exist) */}
      {event.rules && (
        <div
          style={{
            background: 'var(--color-surface, #ffffff)',
            borderRadius: 'var(--radius-md, 12px)',
            border: '1px solid var(--color-border, #e2e8f0)',
            padding: '1.5rem',
            marginBottom: '1.75rem',
          }}
        >
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.75rem' }}>
            📜 Official Rules & Guidelines
          </h2>
          <div style={{ fontSize: '0.9rem', color: '#334155', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
            {event.rules}
          </div>
        </div>
      )}

      {/* Searchable FAQs Section */}
      <div
        style={{
          background: 'var(--color-surface, #ffffff)',
          borderRadius: 'var(--radius-md, 12px)',
          border: '1px solid var(--color-border, #e2e8f0)',
          padding: '1.5rem',
          marginBottom: '1.75rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
            ❓ Frequently Asked Questions
          </h2>
          <input
            type="text"
            value={faqSearch}
            onChange={(e) => setFaqSearch(e.target.value)}
            placeholder="Search FAQs..."
            style={{
              padding: '6px 12px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              fontSize: '0.85rem',
              maxWidth: '240px',
            }}
          />
        </div>

        {filteredFaqs.length === 0 ? (
          <div style={{ fontSize: '0.85rem', color: '#64748b', fontStyle: 'italic', padding: '1rem 0' }}>
            {faqSearch ? 'No FAQs match your search.' : 'No FAQs published yet.'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {filteredFaqs.map((faq, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div
                  key={faq._id || idx}
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    overflow: 'hidden',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    style={{
                      width: '100%',
                      padding: '0.875rem 1rem',
                      background: isOpen ? '#f8fafc' : '#ffffff',
                      border: 'none',
                      textAlign: 'left',
                      fontWeight: 600,
                      fontSize: '0.9rem',
                      color: '#0f172a',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <span>{faq.question}</span>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{isOpen ? '▲' : '▼'}</span>
                  </button>

                  {isOpen && (
                    <div
                      style={{
                        padding: '1rem',
                        fontSize: '0.85rem',
                        color: '#334155',
                        lineHeight: 1.5,
                        background: '#ffffff',
                        borderTop: '1px solid #f1f5f9',
                      }}
                    >
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Committee & Helpdesk Contacts */}
      <div
        style={{
          background: 'var(--color-surface, #ffffff)',
          borderRadius: 'var(--radius-md, 12px)',
          border: '1px solid var(--color-border, #e2e8f0)',
          padding: '1.5rem',
          marginBottom: '1.75rem',
        }}
      >
        <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', marginBottom: '1rem' }}>
          📞 Event Coordinators & Helpdesk
        </h2>

        {contacts.length === 0 ? (
          <div style={{ fontSize: '0.85rem', color: '#64748b', fontStyle: 'italic' }}>
            No coordinator contacts listed for this event.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '1rem' }}>
            {contacts.map((c) => (
              <div
                key={c._id}
                style={{
                  padding: '1rem',
                  borderRadius: '8px',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                }}
              >
                <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.95rem' }}>{c.name}</div>
                {c.role && <div style={{ fontSize: '0.8rem', color: '#4f46e5', fontWeight: 600 }}>{c.role}</div>}
                {c.committee && <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{c.committee}</div>}

                <div style={{ marginTop: '0.5rem', fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  {c.phone && (
                    <a href={`tel:${c.phone}`} style={{ color: '#2563eb', textDecoration: 'none' }}>
                      📞 {c.phone}
                    </a>
                  )}
                  {c.email && (
                    <a href={`mailto:${c.email}`} style={{ color: '#2563eb', textDecoration: 'none' }}>
                      ✉️ {c.email}
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Downloadable Documents Section */}
      <div
        style={{
          background: 'var(--color-surface, #ffffff)',
          borderRadius: 'var(--radius-md, 12px)',
          border: '1px solid var(--color-border, #e2e8f0)',
          padding: '1.5rem',
        }}
      >
        <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', marginBottom: '1rem' }}>
          📁 Downloadable Rulebooks & Assets
        </h2>

        {documents.length === 0 ? (
          <div style={{ fontSize: '0.85rem', color: '#64748b', fontStyle: 'italic' }}>
            No document attachments for this event.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {documents.map((doc) => (
              <div
                key={doc._id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0.875rem 1rem',
                  borderRadius: '8px',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                }}
              >
                <div>
                  <strong style={{ color: '#0f172a', fontSize: '0.9rem' }}>{doc.title}</strong>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    {doc.fileName} • {formatFileSize(doc.size)} • {doc.kind}
                  </div>
                </div>

                <a
                  href={`/api/events/${id}/documents/${doc._id}/download`}
                  download={doc.fileName}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                >
                  ⬇️ Download
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
