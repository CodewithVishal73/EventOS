import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { HelpCircle, Send, ThumbsUp, ThumbsDown, Check, ExternalLink } from 'lucide-react';
import api from '../lib/api';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { features } from '../config/features';
import Button from '../ui/Button';
import Pill from '../ui/Pill';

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

  const handleFeedback = async (entryId, isHelpful) => {
    if (feedbackGiven[entryId] !== undefined) return;
    setFeedbackGiven((prev) => ({ ...prev, [entryId]: isHelpful }));

    try {
      await api.post(`/events/${eventId}/assistant/feedback`, {
        helpful: isHelpful,
      });
    } catch {
      // Ignored
    }
  };

  if (checking || !enabled) {
    return null;
  }

  return (
    <section
      style={{
        background: 'var(--color-paper)',
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius-sm)',
        padding: 'var(--space-6)',
        marginTop: 'var(--space-8)',
      }}
      aria-label="Event Assistant"
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <HelpCircle size={18} style={{ color: 'var(--color-accent)' }} />
          <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: 0, color: 'var(--color-ink)' }}>
            Ask About This Event
          </h2>
        </div>
        <Pill variant="quiet">Automated Assistant</Pill>
      </div>

      <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)', lineHeight: 'var(--leading-normal)', margin: '0 0 var(--space-4)' }}>
        Answers strictly and exclusively from published schedule, FAQs, venue, and rules for <strong>{eventName}</strong> with verified sources.
      </p>

      {!isOnline ? (
        <div
          style={{
            background: 'var(--color-paper-2)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-sm)',
            padding: 'var(--space-3)',
            color: 'var(--color-ink-2)',
            fontSize: 'var(--text-xs)',
          }}
        >
          <strong>{features.offline ? 'Assistant is not available offline.' : 'Assistant is currently unavailable.'}</strong>{' '}
          {features.offline ? 'Please browse the downloaded schedule and FAQs above.' : 'Please browse the event schedule and FAQs.'}
        </div>
      ) : (
        <>
          {/* Quick Prompts */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: 'var(--space-4)' }}>
            {QUICK_PROMPTS.map((promptText, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleAsk(promptText)}
                disabled={loading}
                style={{
                  fontSize: 'var(--text-xs)',
                  background: 'var(--color-paper-2)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '0 var(--space-3)',
                  minHeight: '44px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  color: 'var(--color-ink)',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  textAlign: 'left',
                }}
              >
                {promptText}
              </button>
            ))}
          </div>

          {/* Question Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk();
            }}
            style={{ marginBottom: 'var(--space-4)' }}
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
                  padding: 'var(--space-2) var(--space-3)',
                  fontSize: 'var(--text-sm)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--color-border-strong)',
                  background: 'var(--color-paper)',
                  color: 'var(--color-ink)',
                  minHeight: '40px',
                }}
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={loading || question.trim().length < 3}
                loading={loading}
              >
                Ask
              </Button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)', color: 'var(--color-muted)', marginTop: '8px', paddingLeft: '2px' }}>
              <span>Strictly grounded answers with citations</span>
              <span>{question.length}/250</span>
            </div>
          </form>

          {/* Conversation history */}
          {history.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', marginTop: 'var(--space-4)' }}>
              {history.map((item) => (
                <div
                  key={item.id}
                  style={{
                    background: 'var(--color-paper-2)',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--color-border)',
                    padding: 'var(--space-4)',
                    fontSize: 'var(--text-xs)',
                  }}
                >
                  <div style={{ fontWeight: 700, color: 'var(--color-ink)', marginBottom: '4px' }}>
                    Q: {item.question}
                  </div>

                  {item.error ? (
                    <div style={{ color: 'var(--color-danger)', fontSize: 'var(--text-xs)' }}>{item.error}</div>
                  ) : item.answer === null ? (
                    <div style={{ color: 'var(--color-muted)', fontStyle: 'italic', fontSize: 'var(--text-xs)' }}>
                      Retrieving event information and verifying citations...
                    </div>
                  ) : (
                    <div>
                      <p style={{ color: 'var(--color-ink-2)', lineHeight: 'var(--leading-normal)', margin: '0 0 var(--space-2)' }}>
                        {item.answer}
                      </p>

                      {item.sources && item.sources.length > 0 && (
                        <div style={{ marginTop: 'var(--space-2)', paddingTop: 'var(--space-2)', borderTop: '1px dashed var(--color-border)' }}>
                          <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-muted)', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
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
                                    fontSize: 'var(--text-xs)',
                                    background: 'var(--color-paper)',
                                    color: 'var(--color-ink)',
                                    border: '1px solid var(--color-border)',
                                    padding: '2px 8px',
                                    borderRadius: 'var(--radius-sm)',
                                    textDecoration: 'none',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    fontWeight: 500,
                                  }}
                                >
                                  <span>{src.title}</span>
                                  <ExternalLink size={10} style={{ color: 'var(--color-muted)' }} />
                                </Link>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Feedback */}
                      <div
                        style={{
                          marginTop: 'var(--space-2)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          fontSize: 'var(--text-xs)',
                          color: 'var(--color-muted)',
                        }}
                      >
                        <span>Was this helpful?</span>
                        {feedbackGiven[item.id] !== undefined ? (
                          <span style={{ color: 'var(--color-accent)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Check size={12} /> Thank you for your feedback!
                          </span>
                        ) : (
                          <div style={{ display: 'flex', gap: '4px' }}>
                            <button
                              type="button"
                              onClick={() => handleFeedback(item.id, true)}
                              style={{
                                background: 'transparent',
                                border: '1px solid var(--color-border-strong)',
                                borderRadius: 'var(--radius-sm)',
                                padding: '2px 6px',
                                cursor: 'pointer',
                                fontSize: 'var(--text-xs)',
                                color: 'var(--color-ink)',
                              }}
                              aria-label="Helpful"
                            >
                              Yes
                            </button>
                            <button
                              type="button"
                              onClick={() => handleFeedback(item.id, false)}
                              style={{
                                background: 'transparent',
                                border: '1px solid var(--color-border-strong)',
                                borderRadius: 'var(--radius-sm)',
                                padding: '2px 6px',
                                cursor: 'pointer',
                                fontSize: 'var(--text-xs)',
                                color: 'var(--color-ink)',
                              }}
                              aria-label="Not helpful"
                            >
                              No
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
    </section>
  );
}
