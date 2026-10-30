import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

const QUICK_PROMPTS = [
  'What time does the event start?',
  'Where is the venue located?',
  'What are the eligibility and rules?',
  'Who can I contact for queries?',
];

export default function EventAssistant({ eventId, eventName }) {
  const isOnline = useOnlineStatus();
  const [enabled, setEnabled] = useState(false);
  const [checking, setChecking] = useState(true);

  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);
  const [feedbackGiven, setFeedbackGiven] = useState({});

  // Check if assistant is enabled on mount
  useEffect(() => {
    let mounted = true;
    if (!eventId) return;

    api
      .get(`/events/${eventId}/assistant`)
      .then((res) => {
        if (mounted && res.data?.data?.enabled) {
          setEnabled(true);
        }
      })
      .catch(() => {
        if (mounted) setEnabled(false);
      })
      .finally(() => {
        if (mounted) setChecking(false);
      });

    return () => {
      mounted = false;
    };
  }, [eventId]);

  const handleAsk = async (qText) => {
    const q = (qText || question).trim();
    if (!q || loading || !isOnline) return;

    setLoading(true);
    setQuestion('');

    const entryId = Date.now().toString();
    const newEntry = {
      id: entryId,
      question: q,
      answer: null,
      sources: [],
      error: null,
    };

    setHistory((prev) => [newEntry, ...prev]);

    try {
      const res = await api.post(`/events/${eventId}/assistant`, { question: q });
      const { answer, sources } = res.data?.data || {};

      setHistory((prev) =>
        prev.map((item) =>
          item.id === entryId
            ? { ...item, answer: answer || "I couldn't find that in the event information.", sources: sources || [] }
            : item
        )
      );
    } catch (err) {
      const msg = err.response?.data?.message || 'Could not reach assistant. Please try again.';
      setHistory((prev) =>
        prev.map((item) => (item.id === entryId ? { ...item, error: msg } : item))
      );
    } finally {
      setLoading(false);
    }
  };

  const handleFeedback = async (entryId, helpful) => {
    if (feedbackGiven[entryId]) return;
    setFeedbackGiven((prev) => ({ ...prev, [entryId]: helpful }));

    try {
      await api.post(`/events/${eventId}/assistant/feedback`, { helpful });
    } catch {
      // Non-blocking
    }
  };

  // If assistant feature flag is disabled, hide completely
  if (checking || !enabled) {
    return null;
  }

  return (
    <div
      style={{
        background: 'var(--color-surface, #ffffff)',
        borderRadius: 'var(--radius-md, 12px)',
        border: '1px solid var(--color-border, #e2e8f0)',
        padding: '1.5rem',
        marginBottom: '1.5rem',
        boxShadow: 'var(--shadow-sm, 0 1px 2px rgba(0,0,0,0.05))',
      }}
    >
      {/* Header with automated tag */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '1.25rem' }}>🤖</span>
          <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
            Ask About This Event
          </h2>
        </div>
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 600,
            background: '#e0e7ff',
            color: '#4338ca',
            padding: '2px 8px',
            borderRadius: '999px',
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
          }}
        >
          Automated Assistant
        </span>
      </div>

      <p style={{ fontSize: '0.825rem', color: '#64748b', lineHeight: 1.4, marginBottom: '1rem' }}>
        Answers strictly and exclusively from published schedule, FAQs, venue, and rules for <strong>{eventName}</strong> with verified sources.
      </p>

      {/* Offline message guard */}
      {!isOnline ? (
        <div
          style={{
            background: '#fffbeb',
            border: '1px solid #fef3c7',
            borderRadius: '8px',
            padding: '0.875rem',
            color: '#92400e',
            fontSize: '0.85rem',
          }}
        >
          ⚠️ <strong>Assistant is not available offline.</strong> Please browse the downloaded schedule and FAQs above.
        </div>
      ) : (
        <>
          {/* Quick Prompts */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '1rem' }}>
            {QUICK_PROMPTS.map((promptText, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleAsk(promptText)}
                disabled={loading}
                style={{
                  fontSize: '0.75rem',
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  padding: '4px 10px',
                  color: '#334155',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  textAlign: 'left',
                }}
              >
                💬 {promptText}
              </button>
            ))}
          </div>

          {/* Question Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk();
            }}
            style={{ marginBottom: '1rem' }}
          >
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                maxLength={250}
                placeholder="Ask about start time, rules, venue, contacts..."
                disabled={loading}
                aria-label="Ask about this event"
                style={{
                  flex: 1,
                  padding: '0.6rem 0.85rem',
                  fontSize: '0.875rem',
                  borderRadius: '8px',
                  border: '1px solid var(--color-border, #cbd5e1)',
                  background: '#ffffff',
                }}
              />
              <button
                type="submit"
                disabled={loading || question.trim().length < 3}
                className="btn btn-primary btn-sm"
                style={{ padding: '0 1rem', whiteSpace: 'nowrap' }}
              >
                {loading ? 'Searching...' : 'Ask'}
              </button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#94a3b8', marginTop: '4px', paddingLeft: '2px' }}>
              <span>Strictly grounded answers with citations</span>
              <span>{question.length}/250</span>
            </div>
          </form>

          {/* Conversation history */}
          {history.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem', marginTop: '1rem' }}>
              {history.map((item) => (
                <div
                  key={item.id}
                  style={{
                    background: '#f8fafc',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    padding: '0.875rem',
                    fontSize: '0.875rem',
                  }}
                >
                  <div style={{ fontWeight: 600, color: '#0f172a', marginBottom: '6px' }}>
                    Q: {item.question}
                  </div>

                  {item.error ? (
                    <div style={{ color: '#dc2626', fontSize: '0.825rem' }}>{item.error}</div>
                  ) : item.answer === null ? (
                    <div style={{ color: '#64748b', fontStyle: 'italic', fontSize: '0.825rem' }}>
                      Retrieving event information and verifying citations...
                    </div>
                  ) : (
                    <div>
                      <p style={{ color: '#334155', lineHeight: 1.5, margin: '0 0 8px 0' }}>
                        {item.answer}
                      </p>

                      {/* Source Citation Pills */}
                      {item.sources && item.sources.length > 0 && (
                        <div style={{ marginTop: '6px', paddingTop: '6px', borderTop: '1px dashed #e2e8f0' }}>
                          <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                            Verified Sources:
                          </span>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                            {item.sources.map((src, sIdx) => {
                              const linkPath =
                                src.target === 'schedule'
                                  ? `/events/${eventId}/schedule`
                                  : src.target === 'map'
                                  ? `/events/${eventId}/map`
                                  : `/events/${eventId}/info`;

                              return (
                                <Link
                                  key={sIdx}
                                  to={linkPath}
                                  style={{
                                    fontSize: '0.75rem',
                                    background: '#e2e8f0',
                                    color: '#1e293b',
                                    padding: '2px 8px',
                                    borderRadius: '4px',
                                    textDecoration: 'none',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    fontWeight: 500,
                                  }}
                                >
                                  <span>📌</span>
                                  <span>{src.title}</span>
                                  <span style={{ fontSize: '0.65rem', color: '#64748b' }}>↗</span>
                                </Link>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Anonymous Feedback Controls */}
                      <div
                        style={{
                          marginTop: '8px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          fontSize: '0.75rem',
                          color: '#64748b',
                        }}
                      >
                        <span>Was this helpful?</span>
                        {feedbackGiven[item.id] !== undefined ? (
                          <span style={{ color: '#16a34a', fontWeight: 600 }}>
                            ✓ Thank you for your feedback!
                          </span>
                        ) : (
                          <div style={{ display: 'flex', gap: '4px' }}>
                            <button
                              type="button"
                              onClick={() => handleFeedback(item.id, true)}
                              style={{
                                background: 'transparent',
                                border: '1px solid #cbd5e1',
                                borderRadius: '4px',
                                padding: '2px 6px',
                                cursor: 'pointer',
                                fontSize: '0.75rem',
                              }}
                              aria-label="Helpful"
                            >
                              👍 Yes
                            </button>
                            <button
                              type="button"
                              onClick={() => handleFeedback(item.id, false)}
                              style={{
                                background: 'transparent',
                                border: '1px solid #cbd5e1',
                                borderRadius: '4px',
                                padding: '2px 6px',
                                cursor: 'pointer',
                                fontSize: '0.75rem',
                              }}
                              aria-label="Not helpful"
                            >
                              👎 No
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

