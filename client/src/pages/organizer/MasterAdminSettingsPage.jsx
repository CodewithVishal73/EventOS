import { useState, useEffect } from 'react';
import api from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import SkeletonLoader from '../../organizer/components/SkeletonLoader';

const TEMPLATE_VARS = {
  verification: ['{{name}}', '{{verifyUrl}}', '{{appName}}'],
  ticketConfirmation: ['{{name}}', '{{eventName}}', '{{ticketId}}', '{{venueName}}', '{{startDate}}', '{{ticketUrl}}'],
  organizerInvite: ['{{collegeName}}', '{{eventName}}', '{{inviteUrl}}', '{{appName}}'],
  incidentAlert: ['{{title}}', '{{priority}}', '{{location}}', '{{status}}', '{{description}}', '{{opsUrl}}'],
  announcement: ['{{eventName}}', '{{title}}', '{{message}}', '{{eventUrl}}'],
};

const TEMPLATE_PREVIEWS = {
  verification: {
    name: 'Alex Johnson',
    verifyUrl: 'https://eventos.io/verify-email?token=example_token_123',
    appName: 'EventOS',
  },
  ticketConfirmation: {
    name: 'Alex Johnson',
    eventName: 'Annual Hackathon 2026',
    ticketId: 'TKT-8F92A-4C',
    venueName: 'Main Tech Auditorium',
    startDate: 'November 20, 2026',
    ticketUrl: 'https://eventos.io/events/hack2026/ticket',
  },
  organizerInvite: {
    collegeName: 'State University',
    eventName: 'Spring Tech Fest',
    eventText: ' for event "Spring Tech Fest"',
    inviteUrl: 'https://eventos.io/organizer/accept-invite?token=invite_456',
    appName: 'EventOS',
  },
  incidentAlert: {
    title: 'Medical Assistance Requested',
    priority: 'HIGH',
    location: 'Gate 2 Courtyard',
    status: 'DISPATCHED',
    description: 'Attendee feeling faint near the main entrance stairs.',
    opsUrl: 'https://eventos.io/organizer/events/123/operations',
  },
  announcement: {
    eventName: 'Annual Hackathon 2026',
    title: 'Dinner Served at Mess Hall',
    message: 'Dinner is now open for all attendees at the ground floor dining hall. Please bring your QR ticket.',
    eventUrl: 'https://eventos.io/events/hack2026',
  },
};

export default function MasterAdminSettingsPage() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState('smtp'); // 'smtp' | 'templates'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  // SMTP Settings
  const [smtp, setSmtp] = useState({
    host: '',
    port: 587,
    secure: false,
    user: '',
    pass: '',
    fromName: 'EventOS',
    fromEmail: 'no-reply@eventos.io',
    hasPassword: false,
    isConfigured: false,
    source: 'none',
  });

  const [testRecipient, setTestRecipient] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Email Templates
  const [templates, setTemplates] = useState({});
  const [selectedTemplateKey, setSelectedTemplateKey] = useState('verification');

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/settings/smtp');
      if (res.data.success) {
        const d = res.data.data;
        setSmtp({
          host: d.host || '',
          port: d.port || 587,
          secure: Boolean(d.secure),
          user: d.user || '',
          pass: d.hasPassword ? '••••••••' : '',
          fromName: d.fromName || 'EventOS',
          fromEmail: d.fromEmail || 'no-reply@eventos.io',
          hasPassword: d.hasPassword,
          isConfigured: d.isConfigured,
          source: d.source,
        });
        if (d.templates) {
          setTemplates(d.templates);
        }
      }
    } catch {
      toast.error('Failed to load platform SMTP settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSmtpSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        host: smtp.host,
        port: Number(smtp.port),
        secure: smtp.secure,
        user: smtp.user,
        pass: smtp.pass.includes('••••') ? undefined : smtp.pass,
        fromName: smtp.fromName,
        fromEmail: smtp.fromEmail,
      };

      const res = await api.put('/admin/settings/smtp', payload);
      if (res.data.success) {
        toast.success('SMTP configuration saved and active! 🚀');
        setSmtp((prev) => ({
          ...prev,
          isConfigured: res.data.data.isConfigured,
          hasPassword: res.data.data.hasPassword,
          pass: res.data.data.hasPassword ? '••••••••' : '',
        }));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save SMTP settings');
    } finally {
      setSaving(false);
    }
  };

  const handleTestSmtp = async () => {
    if (!testRecipient.trim()) {
      toast.error('Please enter a recipient email address for testing');
      return;
    }

    setTesting(true);
    try {
      const res = await api.post('/admin/settings/smtp/test', {
        host: smtp.host,
        port: smtp.port,
        secure: smtp.secure,
        user: smtp.user,
        pass: smtp.pass.includes('••••') ? undefined : smtp.pass,
        fromName: smtp.fromName,
        fromEmail: smtp.fromEmail,
        testRecipient: testRecipient.trim(),
      });

      if (res.data.success) {
        toast.success(res.data.message || 'Test email dispatched successfully! ✅');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'SMTP test failed. Check credentials and server logs.');
    } finally {
      setTesting(false);
    }
  };

  const handleTemplateChange = (field, val) => {
    setTemplates((prev) => ({
      ...prev,
      [selectedTemplateKey]: {
        ...(prev[selectedTemplateKey] || {}),
        [field]: val,
      },
    }));
  };

  const handleSaveTemplates = async () => {
    setSaving(true);
    try {
      const res = await api.put('/admin/settings/smtp', { templates });
      if (res.data.success) {
        toast.success('Email templates updated and ready for live notifications! ✉️');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save email templates');
    } finally {
      setSaving(false);
    }
  };

  const renderPreview = (tplBody, vars) => {
    if (!tplBody) return '';
    return tplBody.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) => vars[k] || `[${k}]`);
  };

  if (loading) {
    return (
      <div style={{ maxWidth: '1000px', margin: '2rem auto', padding: '0 1rem' }}>
        <SkeletonLoader count={4} type="card" />
      </div>
    );
  }

  const currentTpl = templates[selectedTemplateKey] || { subject: '', body: '' };
  const currentPreviewVars = TEMPLATE_PREVIEWS[selectedTemplateKey] || {};

  return (
    <div style={{ maxWidth: '1080px', margin: '0 auto', padding: '2rem 1.25rem 4rem' }}>
      {/* Page Header */}
      <div style={{ marginBottom: '1.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, margin: 0, color: '#0f172a' }}>
            ⚙️ Master Admin & System Settings
          </h1>
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 800,
              textTransform: 'uppercase',
              padding: '3px 10px',
              borderRadius: '9999px',
              background: smtp.isConfigured ? '#ecfdf5' : '#fffbeb',
              color: smtp.isConfigured ? '#047857' : '#b45309',
              border: `1px solid ${smtp.isConfigured ? '#a7f3d0' : '#fde68a'}`,
            }}
          >
            {smtp.isConfigured ? '🟢 SMTP Active' : '🟡 SMTP Fallback (Console)'}
          </span>
        </div>
        <p style={{ color: '#64748b', fontSize: '0.9rem', margin: '6px 0 0' }}>
          Configure platform SMTP email gateway, verification triggers, ticket confirmations, and live message templates.
        </p>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '2px solid #e2e8f0', marginBottom: '2rem' }}>
        <button
          type="button"
          onClick={() => setActiveTab('smtp')}
          style={{
            padding: '10px 18px',
            fontWeight: 700,
            fontSize: '0.95rem',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'smtp' ? '3px solid #2563eb' : '3px solid transparent',
            color: activeTab === 'smtp' ? '#2563eb' : '#64748b',
            cursor: 'pointer',
            marginBottom: '-2px',
          }}
        >
          🔌 SMTP Configuration & Test
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('templates')}
          style={{
            padding: '10px 18px',
            fontWeight: 700,
            fontSize: '0.95rem',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'templates' ? '3px solid #2563eb' : '3px solid transparent',
            color: activeTab === 'templates' ? '#2563eb' : '#64748b',
            cursor: 'pointer',
            marginBottom: '-2px',
          }}
        >
          ✉️ Email Templates & Live Previews
        </button>
      </div>

      {/* TAB 1: SMTP CONFIGURATION */}
      {activeTab === 'smtp' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '2rem' }}>
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '1.75rem',
              boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            }}
          >
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0 0 1rem', color: '#0f172a' }}>
              SMTP Server Details
            </h2>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1.5rem' }}>
              Provide credentials for your mail provider (e.g. Gmail App Password, Mailgun, Brevo, AWS SES, or custom college relay). Once saved, all verification codes, ticket passes, and alerts will be dispatched through this connection.
            </p>

            <form onSubmit={handleSmtpSubmit}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem', marginBottom: '1.25rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    SMTP Host *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. smtp.gmail.com or mail.college.edu"
                    value={smtp.host}
                    onChange={(e) => setSmtp({ ...smtp, host: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Port *
                  </label>
                  <input
                    type="number"
                    required
                    placeholder="587, 465, or 25"
                    value={smtp.port}
                    onChange={(e) => setSmtp({ ...smtp, port: Number(e.target.value) })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem', marginBottom: '1.25rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    SMTP Username / Email *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. notifications@college.edu"
                    value={smtp.user}
                    onChange={(e) => setSmtp({ ...smtp, user: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    SMTP Password / App Secret *
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required={!smtp.hasPassword}
                      placeholder={smtp.hasPassword ? '•••••••• (leave unchanged to keep current)' : 'Enter password'}
                      value={smtp.pass}
                      onChange={(e) => setSmtp({ ...smtp, pass: e.target.value })}
                      style={{ width: '100%', padding: '9px 40px 9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      style={{
                        position: 'absolute',
                        right: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '0.85rem',
                      }}
                    >
                      {showPassword ? '🙈' : '👁️'}
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Sender Display Name
                  </label>
                  <input
                    type="text"
                    placeholder="EventOS Notifications"
                    value={smtp.fromName}
                    onChange={(e) => setSmtp({ ...smtp, fromName: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Sender From Email
                  </label>
                  <input
                    type="email"
                    placeholder="no-reply@eventos.io"
                    value={smtp.fromEmail}
                    onChange={(e) => setSmtp({ ...smtp, fromEmail: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: '1.5rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.9rem' }}>
                  <input
                    type="checkbox"
                    checked={smtp.secure}
                    onChange={(e) => setSmtp({ ...smtp, secure: e.target.checked })}
                  />
                  <span>Use SSL/TLS Direct Encryption (typically for Port 465; leave unchecked for STARTTLS / Port 587)</span>
                </label>
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn btn-primary"
                  style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                >
                  {saving ? 'Saving...' : '💾 Save SMTP Configuration'}
                </button>
              </div>
            </form>
          </div>

          {/* Test Dispatcher Card */}
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '1.5rem',
            }}
          >
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 6px', color: '#0f172a' }}>
              🧪 Send Test Email
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
              Verify connectivity to the configured mail server without saving placeholder details.
            </p>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="email"
                placeholder="Enter recipient email (e.g. you@domain.com)"
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                style={{ flex: 1, minWidth: '260px', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
              />
              <button
                type="button"
                onClick={handleTestSmtp}
                disabled={testing}
                className="btn btn-secondary"
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                {testing ? 'Verifying & Sending...' : '🚀 Test Connection & Send'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EMAIL TEMPLATES */}
      {activeTab === 'templates' && (
        <div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
            {[
              { key: 'verification', label: '✉️ Attendee Verification' },
              { key: 'ticketConfirmation', label: '🎟️ Ticket Confirmation & QR' },
              { key: 'organizerInvite', label: '💌 Organizer Invitation' },
              { key: 'incidentAlert', label: '🚨 Operations Incident Alert' },
              { key: 'announcement', label: '📢 Event Announcement' },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setSelectedTemplateKey(t.key)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  border: selectedTemplateKey === t.key ? '2px solid #2563eb' : '1px solid #cbd5e1',
                  background: selectedTemplateKey === t.key ? '#eff6ff' : '#ffffff',
                  color: selectedTemplateKey === t.key ? '#2563eb' : '#334155',
                  cursor: 'pointer',
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
            {/* Template Editor */}
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '1.5rem',
              }}
            >
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 1rem', color: '#0f172a' }}>
                Edit Template
              </h3>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                  Email Subject
                </label>
                <input
                  type="text"
                  value={currentTpl.subject || ''}
                  onChange={(e) => handleTemplateChange('subject', e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                />
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                  Email HTML Body
                </label>
                <textarea
                  rows={14}
                  value={currentTpl.body || ''}
                  onChange={(e) => handleTemplateChange('body', e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                    fontFamily: 'monospace',
                    lineHeight: 1.5,
                  }}
                />
              </div>

              <div style={{ marginBottom: '1.25rem' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>
                  Supported Dynamic Placeholders:
                </span>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' }}>
                  {TEMPLATE_VARS[selectedTemplateKey]?.map((v) => (
                    <code
                      key={v}
                      style={{
                        fontSize: '0.75rem',
                        padding: '2px 6px',
                        background: '#f1f5f9',
                        borderRadius: '4px',
                        color: '#2563eb',
                      }}
                    >
                      {v}
                    </code>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={handleSaveTemplates}
                className="btn btn-primary"
                style={{ width: '100%' }}
              >
                {saving ? 'Saving...' : '💾 Save All Templates'}
              </button>
            </div>

            {/* Live Preview */}
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '1.5rem',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>
                  👁️ Live Client Preview
                </h3>
                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Simulated with sample values</span>
              </div>

              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  padding: '10px 14px',
                  marginBottom: '1rem',
                  fontSize: '0.85rem',
                }}
              >
                <div><strong>Subject:</strong> {renderPreview(currentTpl.subject, currentPreviewVars)}</div>
                <div style={{ color: '#64748b', marginTop: '2px' }}>
                  <strong>From:</strong> {smtp.fromName} &lt;{smtp.fromEmail}&gt;
                </div>
              </div>

              <div
                style={{
                  flex: 1,
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '1.25rem',
                  background: '#ffffff',
                  overflowY: 'auto',
                  maxHeight: '450px',
                }}
                dangerouslySetInnerHTML={{
                  __html: renderPreview(currentTpl.body, currentPreviewVars),
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

