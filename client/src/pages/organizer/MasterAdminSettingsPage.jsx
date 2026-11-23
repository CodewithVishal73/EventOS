import { useState, useEffect } from 'react';
import api from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import SkeletonLoader from '../../organizer/components/SkeletonLoader';
import Button from '../../ui/Button';
import Pill from '../../ui/Pill';
import Footer from '../../ui/Footer';

const TEMPLATE_VARS = {
  verification: ['{{name}}', '{{verifyUrl}}', '{{appName}}'],
  passwordReset: ['{{name}}', '{{resetUrl}}', '{{appName}}'],
  ticketConfirmation: ['{{name}}', '{{eventName}}', '{{ticketId}}', '{{venueName}}', '{{startDate}}', '{{ticketUrl}}'],
  organizerInvite: ['{{collegeName}}', '{{eventName}}', '{{inviteUrl}}', '{{appName}}'],
  incidentAlert: ['{{title}}', '{{priority}}', '{{location}}', '{{status}}', '{{description}}', '{{opsUrl}}'],
  announcement: ['{{eventName}}', '{{title}}', '{{message}}', '{{eventUrl}}'],
};

const TEMPLATE_PREVIEWS = {
  verification: {
    name: 'Alex Johnson',
    verifyUrl: 'https://eventos.io/verify-email?token=token_preview_123',
    appName: 'EventOS',
  },
  passwordReset: {
    name: 'Alex Johnson',
    resetUrl: 'https://eventos.io/reset-password?token=reset_preview_789',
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
    inviteUrl: 'https://eventos.io/organizer/accept-invite?token=invite_preview_456',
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
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'stripe' | 'smtp' | 'templates' | 'colleges' | 'organizers' | 'audit'
  const [loading, setLoading] = useState(true);

  // Overview metrics
  const [overview, setOverview] = useState(null);

  // Stripe Settings
  const [stripe, setStripe] = useState({
    publishableKey: '',
    secretKey: '',
    webhookSecret: '',
    currency: 'USD',
    hasSecretKey: false,
    isConfigured: false,
  });
  const [showSecretKey, setShowSecretKey] = useState(false);
  const [savingStripe, setSavingStripe] = useState(false);
  const [testingStripe, setTestingStripe] = useState(false);
  const [stripeTestResult, setStripeTestResult] = useState(null);

  // SMTP Settings
  const [smtp, setSmtp] = useState({
    host: 'smtp.zoho.in',
    port: 465,
    secure: true,
    user: 'eventos@webneticstudios.in',
    pass: '',
    fromName: 'EventOS',
    fromEmail: 'eventos@webneticstudios.in',
    hasPassword: false,
    isConfigured: false,
  });
  const [showSmtpPassword, setShowSmtpPassword] = useState(false);
  const [savingSmtp, setSavingSmtp] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [testRecipient, setTestRecipient] = useState('');
  const [smtpTestResult, setSmtpTestResult] = useState(null);

  // Email Templates
  const [templates, setTemplates] = useState({});
  const [selectedTemplateKey, setSelectedTemplateKey] = useState('verification');
  const [savingTemplates, setSavingTemplates] = useState(false);

  // Colleges
  const [colleges, setColleges] = useState([]);
  const [loadingColleges, setLoadingColleges] = useState(false);
  const [showCollegeModal, setShowCollegeModal] = useState(false);
  const [newCollege, setNewCollege] = useState({ name: '', slug: '', emailDomains: '', status: 'active', isVerified: true });
  const [creatingCollege, setCreatingCollege] = useState(false);

  // Organizers
  const [organizers, setOrganizers] = useState([]);
  const [loadingOrganizers, setLoadingOrganizers] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteCollegeId, setInviteCollegeId] = useState('');
  const [sendingInvite, setSendingInvite] = useState(false);

  // Audit Logs
  const [auditLogs, setAuditLogs] = useState([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  // Platform Payments & Revenue
  const [payments, setPayments] = useState([]);
  const [loadingPayments, setLoadingPayments] = useState(false);

  const loadAllData = async () => {
    setLoading(true);
    try {
      const [ovRes, stRes, smRes, pmRes] = await Promise.all([
        api.get('/admin/overview').catch(() => ({ data: { success: false } })),
        api.get('/admin/settings/stripe').catch(() => ({ data: { success: false } })),
        api.get('/admin/settings/smtp').catch(() => ({ data: { success: false } })),
        api.get('/admin/payments').catch(() => ({ data: { success: false } })),
      ]);

      if (ovRes.data?.success) {
        setOverview(ovRes.data.data);
      }

      if (pmRes.data?.success) {
        setPayments(pmRes.data.data || []);
      }

      if (stRes.data?.success) {
        const sd = stRes.data.data;
        setStripe({
          publishableKey: sd.publishableKey || '',
          secretKey: sd.hasSecretKey ? '••••••••••••••••' : '',
          webhookSecret: sd.webhookSecretMasked || '',
          currency: sd.currency || 'USD',
          hasSecretKey: sd.hasSecretKey,
          isConfigured: sd.isConfigured,
        });
      }

      if (smRes.data?.success) {
        const md = smRes.data.data;
        setSmtp({
          host: md.host || '',
          port: md.port || 587,
          secure: Boolean(md.secure),
          user: md.user || '',
          pass: md.hasPassword ? '••••••••' : '',
          fromName: md.fromName || 'EventOS',
          fromEmail: md.fromEmail || 'no-reply@eventos.io',
          hasPassword: md.hasPassword,
          isConfigured: md.isConfigured,
        });
        if (md.templates) {
          setTemplates(md.templates);
        }
      }
    } catch {
      toast.error('Failed to load administrator settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  // Lazy loaders for individual tabs
  useEffect(() => {
    if (activeTab === 'colleges' && colleges.length === 0) {
      loadColleges();
    } else if (activeTab === 'organizers' && organizers.length === 0) {
      loadOrganizers();
    } else if (activeTab === 'audit' && auditLogs.length === 0) {
      loadAudit();
    }
  }, [activeTab]);

  const loadColleges = async () => {
    setLoadingColleges(true);
    try {
      const res = await api.get('/admin/colleges');
      if (res.data?.success) setColleges(res.data.data || []);
    } catch {
      toast.error('Failed to load colleges directory');
    } finally {
      setLoadingColleges(false);
    }
  };

  const loadOrganizers = async () => {
    setLoadingOrganizers(true);
    try {
      const res = await api.get('/admin/organizers');
      if (res.data?.success) setOrganizers(res.data.data || []);
    } catch {
      toast.error('Failed to load organizers queue');
    } finally {
      setLoadingOrganizers(false);
    }
  };

  const loadAudit = async () => {
    setLoadingAudit(true);
    try {
      const res = await api.get('/admin/audit');
      if (res.data?.success) {
        const list = res.data.data?.logs || (Array.isArray(res.data.data) ? res.data.data : []);
        setAuditLogs(Array.isArray(list) ? list : []);
      }
    } catch {
      toast.error('Failed to load platform audit trail');
    } finally {
      setLoadingAudit(false);
    }
  };

  // Stripe Handlers
  const handleSaveStripe = async (e) => {
    e.preventDefault();
    setSavingStripe(true);
    try {
      const payload = {
        publishableKey: stripe.publishableKey,
        currency: stripe.currency,
        secretKey: stripe.secretKey.includes('••••') ? undefined : stripe.secretKey,
        webhookSecret: stripe.webhookSecret.includes('••••') ? undefined : stripe.webhookSecret,
      };

      const res = await api.put('/admin/settings/stripe', payload);
      if (res.data?.success) {
        toast.success('Stripe payment credentials updated and active! 💳');
        setStripe((prev) => ({
          ...prev,
          isConfigured: res.data.data.isConfigured,
          hasSecretKey: res.data.data.hasSecretKey,
          secretKey: res.data.data.hasSecretKey ? '••••••••••••••••' : '',
        }));
        // Refresh overview
        const ov = await api.get('/admin/overview').catch(() => null);
        if (ov?.data?.success) setOverview(ov.data.data);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update Stripe credentials');
    } finally {
      setSavingStripe(false);
    }
  };

  const handleTestStripe = async () => {
    setTestingStripe(true);
    setStripeTestResult(null);
    try {
      const res = await api.post('/admin/settings/stripe/test', {
        secretKey: stripe.secretKey.includes('••••') ? undefined : stripe.secretKey,
      });
      if (res.data?.success) {
        setStripeTestResult({ success: true, message: res.data.message });
        toast.success('Stripe connection verified successfully! ⚡');
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Stripe API connection test failed';
      setStripeTestResult({ success: false, message: msg });
      toast.error(msg);
    } finally {
      setTestingStripe(false);
    }
  };

  // SMTP Handlers
  const handleSaveSmtp = async (e) => {
    e.preventDefault();
    setSavingSmtp(true);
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
      if (res.data?.success) {
        toast.success('SMTP configuration saved and operational! ✉️');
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
      setSavingSmtp(false);
    }
  };

  const handleTestSmtp = async () => {
    if (!testRecipient.trim()) {
      toast.error('Please enter a recipient email address for testing');
      return;
    }

    setTestingSmtp(true);
    setSmtpTestResult(null);
    try {
      const res = await api.post('/admin/settings/smtp/test', {
        host: smtp.host,
        port: Number(smtp.port),
        secure: Number(smtp.port) === 465 ? true : Boolean(smtp.secure),
        user: smtp.user,
        pass: smtp.pass.includes('••••') ? undefined : smtp.pass,
        fromName: smtp.fromName,
        fromEmail: smtp.fromEmail,
        testRecipient: testRecipient.trim(),
      });
      if (res.data?.success) {
        toast.success(res.data.message || 'Test email dispatched successfully! ✅');
        setSmtpTestResult({
          success: true,
          message: res.data.message || '✅ Test email dispatched successfully! Check your inbox.',
        });
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || err.message || 'SMTP test failed. Check credentials.';
      toast.error(errMsg);
      setSmtpTestResult({
        success: false,
        message: `❌ ${errMsg}`,
      });
    } finally {
      setTestingSmtp(false);
    }
  };

  // Templates Handlers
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
    setSavingTemplates(true);
    try {
      const res = await api.put('/admin/settings/smtp', { templates });
      if (res.data?.success) {
        toast.success('Email templates updated and ready! 📄');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save email templates');
    } finally {
      setSavingTemplates(false);
    }
  };

  // College Creation
  const handleCreateCollege = async (e) => {
    e.preventDefault();
    if (!newCollege.name || !newCollege.slug) {
      toast.error('College name and slug are required');
      return;
    }
    setCreatingCollege(true);
    try {
      const domains = newCollege.emailDomains
        ? newCollege.emailDomains.split(',').map((d) => d.trim().toLowerCase()).filter(Boolean)
        : [];
      const res = await api.post('/admin/colleges', {
        name: newCollege.name.trim(),
        slug: newCollege.slug.trim().toLowerCase(),
        emailDomains: domains,
        status: newCollege.status,
        isVerified: newCollege.isVerified,
      });
      if (res.data?.success) {
        toast.success(`College "${newCollege.name}" created! 🏛️`);
        setShowCollegeModal(false);
        setNewCollege({ name: '', slug: '', emailDomains: '', status: 'active', isVerified: true });
        loadColleges();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create college');
    } finally {
      setCreatingCollege(false);
    }
  };

  // Organizer Status Toggle
  const handleUpdateOrganizerStatus = async (organizerId, newStatus) => {
    try {
      const res = await api.patch(`/admin/organizers/${organizerId}/status`, { status: newStatus });
      if (res.data?.success) {
        toast.success(`Organizer status updated to ${newStatus}`);
        setOrganizers((prev) =>
          prev.map((o) => (o._id === organizerId ? { ...o, organizerStatus: newStatus } : o))
        );
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update organizer status');
    }
  };

  // Send Organizer Invite
  const handleSendInvite = async (e) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !inviteCollegeId) {
      toast.error('Email and college affiliation are required');
      return;
    }
    setSendingInvite(true);
    try {
      const res = await api.post('/admin/organizer-invites', {
        email: inviteEmail.trim().toLowerCase(),
        college: inviteCollegeId,
      });
      if (res.data?.success) {
        toast.success(`Organizer invite dispatched to ${inviteEmail}! ✉️`);
        setShowInviteModal(false);
        setInviteEmail('');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create organizer invite');
    } finally {
      setSendingInvite(false);
    }
  };

  const renderPreview = (tplBody, vars) => {
    if (!tplBody) return '';
    return tplBody.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) => vars[k] || `[${k}]`);
  };

  if (loading) {
    return (
      <div style={{ maxWidth: '1100px', margin: '2rem auto', padding: '0 1rem' }}>
        <SkeletonLoader count={4} type="card" />
      </div>
    );
  }

  const currentTpl = templates[selectedTemplateKey] || { subject: '', body: '' };
  const currentPreviewVars = TEMPLATE_PREVIEWS[selectedTemplateKey] || {};

  return (
    <div style={{ maxWidth: '1320px', margin: '0 auto', padding: '40px var(--space-lg, 24px) 80px', boxSizing: 'border-box' }}>
      {/* Page Header */}
      <div style={{ marginBottom: '32px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: '34px', fontWeight: 700, margin: 0, color: 'var(--color-ink, #0D0D0D)', letterSpacing: '-0.02em' }}>
              Platform settings
            </h1>
            <Pill variant={stripe.isConfigured ? 'in' : 'neutral'}>
              {stripe.isConfigured ? 'Stripe connected' : 'Stripe pending'}
            </Pill>
            <Pill variant={smtp.isConfigured ? 'in' : 'neutral'}>
              {smtp.isConfigured ? 'SMTP connected' : 'SMTP fallback'}
            </Pill>
          </div>
          <p style={{ color: 'var(--color-muted, #525252)', fontSize: '15px', margin: '8px 0 0', maxWidth: '68ch' }}>
            System configuration for platform payments, email delivery, institution directories, and audit logging.
          </p>
        </div>

        <Button
          type="button"
          onClick={loadAllData}
          variant="secondary"
          size="sm"
        >
          Refresh data
        </Button>
      </div>

      {/* Navigation Tabs Bar */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          borderBottom: '1px solid var(--color-rule, #DBDBD8)',
          marginBottom: '32px',
          overflowX: 'auto',
          paddingBottom: '2px',
        }}
      >
        {[
          { key: 'overview', label: 'Overview' },
          { key: 'stripe', label: 'Payments' },
          { key: 'smtp', label: 'Mail gateway' },
          { key: 'templates', label: 'Email templates' },
          { key: 'colleges', label: 'Institutions' },
          { key: 'organizers', label: 'Organizers' },
          { key: 'audit', label: 'Audit trail' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            style={{
              padding: '10px 16px',
              fontWeight: 600,
              fontSize: '14px',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: activeTab === tab.key ? 'var(--color-ink, #0D0D0D)' : 'var(--color-muted, #525252)',
              borderBottom: activeTab === tab.key ? '2px solid var(--color-ink, #0D0D0D)' : '2px solid transparent',
              marginBottom: '-3px',
              fontFamily: 'var(--font-sans)',
              whiteSpace: 'nowrap',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW & COMMAND CENTER */}
      {activeTab === 'overview' && (
        <div>
          {/* Key Metric Highlights */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '16px',
              marginBottom: '32px',
            }}
          >
            <div style={{ background: 'var(--color-paper-2)', borderRadius: '12px', border: '1px solid var(--color-rule)', padding: '20px' }}>
              <div style={{ fontSize: '13px', color: 'var(--color-muted)', fontWeight: 500 }}>Total users</div>
              <div style={{ fontSize: '34px', fontWeight: 700, color: 'var(--color-ink)', margin: '4px 0', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>
                {overview?.metrics?.totalUsers ?? 0}
              </div>
              <span style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                {overview?.metrics?.totalAttendees ?? 0} attendees, {overview?.metrics?.totalOrganizers ?? 0} organizers
              </span>
            </div>

            <div style={{ background: 'var(--color-paper-2)', borderRadius: '12px', border: '1px solid var(--color-rule)', padding: '20px' }}>
              <div style={{ fontSize: '13px', color: 'var(--color-muted)', fontWeight: 500 }}>Total events</div>
              <div style={{ fontSize: '34px', fontWeight: 700, color: 'var(--color-ink)', margin: '4px 0', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>
                {overview?.metrics?.totalEvents ?? 0}
              </div>
              <span style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                {overview?.metrics?.publishedEvents ?? 0} published, {overview?.metrics?.draftEvents ?? 0} draft
              </span>
            </div>

            <div style={{ background: 'var(--color-paper-2)', borderRadius: '12px', border: '1px solid var(--color-rule)', padding: '20px' }}>
              <div style={{ fontSize: '13px', color: 'var(--color-muted)', fontWeight: 500 }}>Registrations</div>
              <div style={{ fontSize: '34px', fontWeight: 700, color: 'var(--color-ink)', margin: '4px 0', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>
                {overview?.metrics?.totalRegistrations ?? 0}
              </div>
              <span style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                {overview?.metrics?.paidRegistrations ?? 0} paid, {overview?.metrics?.freeRegistrations ?? 0} free
              </span>
            </div>

            <div style={{ background: 'var(--color-paper-2)', borderRadius: '12px', border: '1px solid var(--color-rule)', padding: '20px' }}>
              <div style={{ fontSize: '13px', color: 'var(--color-muted)', fontWeight: 500 }}>Ticket volume</div>
              <div style={{ fontSize: '34px', fontWeight: 700, color: 'var(--color-ink)', margin: '4px 0', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>
                ${(overview?.metrics?.totalRevenue ?? 0).toLocaleString()} {overview?.services?.currency || 'USD'}
              </div>
              <span style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                Processed via Stripe
              </span>
            </div>
          </div>

          {/* Quick Config Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
            {/* Stripe Box */}
            <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>💳 Stripe Payment Account</h3>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '2px 8px', borderRadius: '6px', background: stripe.isConfigured ? '#ecfdf5' : '#fef3c7', color: stripe.isConfigured ? '#047857' : '#b45309' }}>
                  {stripe.isConfigured ? 'Connected' : 'Action Required'}
                </span>
              </div>
              <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1.25rem' }}>
                One unified Stripe account processes ticket payments for all paid events across all organizers.
              </p>
              <div style={{ fontSize: '0.8rem', marginBottom: '1rem', color: '#334155' }}>
                <div><strong>Default Currency:</strong> {stripe.currency || 'USD'}</div>
                <div><strong>Live Secret Key:</strong> {stripe.hasSecretKey ? '•••••••••••••••• (Installed)' : 'Missing'}</div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setActiveTab('stripe')}
              >
                Configure Stripe Credentials →
              </button>
            </div>

            {/* SMTP Box */}
            <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>🔌 SMTP Mail Relay</h3>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '2px 8px', borderRadius: '6px', background: smtp.isConfigured ? '#ecfdf5' : '#fef3c7', color: smtp.isConfigured ? '#047857' : '#b45309' }}>
                  {smtp.isConfigured ? 'Connected' : 'Fallback'}
                </span>
              </div>
              <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1.25rem' }}>
                Platform email sender for account verifications, ticket passes, QR invitations, and incident alerts.
              </p>
              <div style={{ fontSize: '0.8rem', marginBottom: '1rem', color: '#334155' }}>
                <div><strong>Server Host:</strong> {smtp.host || 'Not set (console fallback)'}</div>
                <div><strong>Sender Address:</strong> {smtp.fromEmail || 'no-reply@eventos.io'}</div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setActiveTab('smtp')}
              >
                Configure SMTP Server →
              </button>
            </div>
          </div>

          {/* Platform Payment Transactions Ledger */}
          <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '1.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                  💳 Platform Payment Transactions & Revenue Ledger
                </h3>
                <p style={{ fontSize: '0.85rem', color: '#64748b', margin: '2px 0 0' }}>
                  Live record of paid ticket purchases processed across all organizer events.
                </p>
              </div>
              <span
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: '6px',
                  background: '#ecfdf5',
                  color: '#059669',
                }}
              >
                Total Collected: ${(overview?.metrics?.totalRevenue ?? 0).toLocaleString()} {overview?.services?.currency || 'USD'}
              </span>
            </div>

            {payments.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b', background: '#f8fafc', borderRadius: '8px', border: '1px dashed #cbd5e1' }}>
                <div style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>💸</div>
                <div style={{ fontWeight: 600, color: '#334155' }}>No transactions recorded yet</div>
                <div style={{ fontSize: '0.85rem', marginTop: '4px' }}>
                  When attendees RSVP and complete payment on paid events, their order IDs and ticket payments will appear here automatically.
                </div>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                      <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Date</th>
                      <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Event</th>
                      <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Attendee</th>
                      <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Ticket ID</th>
                      <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Order / Stripe ID</th>
                      <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Amount</th>
                      <th style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#475569' }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '0.75rem 1rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                          {p.paidAt || p.createdAt ? new Date(p.paidAt || p.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'}
                        </td>
                        <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#0f172a' }}>
                          {p.event?.name || 'Event'}
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <div style={{ fontWeight: 600, color: '#1e293b' }}>{p.user?.name || 'Attendee'}</div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{p.user?.email || '—'}</div>
                        </td>
                        <td style={{ padding: '0.75rem 1rem', fontFamily: 'monospace', fontSize: '0.8rem' }}>
                          {p.ticketId}
                        </td>
                        <td style={{ padding: '0.75rem 1rem', fontFamily: 'monospace', fontSize: '0.78rem', color: '#475569' }}>
                          {p.paymentId || '—'}
                        </td>
                        <td style={{ padding: '0.75rem 1rem', fontWeight: 700, color: '#059669' }}>
                          ${p.amountPaid || p.event?.price || 0} {p.currency || p.event?.currency || 'USD'}
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              background: p.paymentStatus === 'completed' ? '#ecfdf5' : '#fef3c7',
                              color: p.paymentStatus === 'completed' ? '#047857' : '#b45309',
                              border: `1px solid ${p.paymentStatus === 'completed' ? '#a7f3d0' : '#fde68a'}`,
                              textTransform: 'capitalize',
                            }}
                          >
                            {p.paymentStatus || 'completed'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: STRIPE CREDENTIALS & PAYMENTS */}
      {activeTab === 'stripe' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '2rem' }}>
          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1.75rem', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>
                Stripe Platform Account Credentials
              </h2>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  padding: '3px 10px',
                  borderRadius: '9999px',
                  background: stripe.isConfigured ? '#ecfdf5' : '#fef3c7',
                  color: stripe.isConfigured ? '#047857' : '#b45309',
                  border: `1px solid ${stripe.isConfigured ? '#a7f3d0' : '#fde68a'}`,
                }}
              >
                {stripe.isConfigured ? '🟢 Gateway Ready' : '🟡 Needs Keys'}
              </span>
            </div>

            <div
              style={{
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                borderRadius: '8px',
                padding: '1rem',
                marginBottom: '1.75rem',
                fontSize: '0.85rem',
                color: '#1e3a8a',
                lineHeight: 1.5,
              }}
            >
              <strong>Master Stripe Account Architecture:</strong> Organizers can mark events as Free or Paid with a specific ticket price. Every paid event checkout processes through this master Stripe account, generating its own unique payment order ID and ticket confirmation.
            </div>

            <form onSubmit={handleSaveStripe}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem', marginBottom: '1.25rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Stripe Publishable Key
                  </label>
                  <input
                    type="text"
                    value={stripe.publishableKey}
                    onChange={(e) => setStripe({ ...stripe, publishableKey: e.target.value })}
                    placeholder="pk_test_..."
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem', fontFamily: 'monospace' }}
                  />
                  <small style={{ color: '#64748b', fontSize: '0.75rem', marginTop: '2px', display: 'block' }}>
                    Safe for browser client usage
                  </small>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Stripe Secret Key
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showSecretKey ? 'text' : 'password'}
                      value={stripe.secretKey}
                      onChange={(e) => setStripe({ ...stripe, secretKey: e.target.value })}
                      placeholder="sk_test_..."
                      style={{ width: '100%', padding: '9px 40px 9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem', fontFamily: 'monospace' }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecretKey(!showSecretKey)}
                      style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.9rem' }}
                      title="Toggle Key Visibility"
                    >
                      {showSecretKey ? '🙈' : '👁️'}
                    </button>
                  </div>
                  <small style={{ color: '#64748b', fontSize: '0.75rem', marginTop: '2px', display: 'block' }}>
                    Stored securely on the server; never exposed to attendees
                  </small>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Stripe Webhook Secret (Optional)
                  </label>
                  <input
                    type="password"
                    value={stripe.webhookSecret}
                    onChange={(e) => setStripe({ ...stripe, webhookSecret: e.target.value })}
                    placeholder="whsec_..."
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem', fontFamily: 'monospace' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Platform Default Currency
                  </label>
                  <select
                    value={stripe.currency}
                    onChange={(e) => setStripe({ ...stripe, currency: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem', background: '#ffffff' }}
                  >
                    <option value="USD">USD ($ - US Dollar)</option>
                    <option value="EUR">EUR (€ - Euro)</option>
                    <option value="GBP">GBP (£ - British Pound)</option>
                    <option value="INR">INR (₹ - Indian Rupee)</option>
                    <option value="CAD">CAD ($ - Canadian Dollar)</option>
                    <option value="AUD">AUD ($ - Australian Dollar)</option>
                  </select>
                </div>
              </div>

              {stripeTestResult && (
                <div
                  style={{
                    padding: '0.75rem 1rem',
                    borderRadius: '8px',
                    marginBottom: '1.25rem',
                    background: stripeTestResult.success ? '#ecfdf5' : '#fef2f2',
                    border: `1px solid ${stripeTestResult.success ? '#a7f3d0' : '#fecaca'}`,
                    color: stripeTestResult.success ? '#047857' : '#b91c1c',
                    fontSize: '0.85rem',
                  }}
                >
                  {stripeTestResult.message}
                </div>
              )}

              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={savingStripe}
                  style={{ fontWeight: 700 }}
                >
                  {savingStripe ? 'Saving Credentials...' : '💾 Save Stripe Credentials'}
                </button>

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleTestStripe}
                  disabled={testingStripe || !stripe.publishableKey}
                  style={{ fontWeight: 600 }}
                >
                  {testingStripe ? 'Testing Connection...' : '⚡ Test Stripe Connection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 3: SMTP MAIL CONFIGURATION */}
      {activeTab === 'smtp' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '2rem' }}>
          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1.75rem', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0 0 1rem', color: '#0f172a' }}>
              SMTP Server Details
            </h2>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1.5rem' }}>
              Credentials for your mail provider. Dispatches verification emails, password resets, tickets, and event notifications.
            </p>

            {/* Zoho Mail Presets Card */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem', marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                <strong style={{ fontSize: '0.95rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>📮</span> Zoho Mail Free Workspace (5GB) Configuration
                </strong>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>smtp.zoho.in for Free Organization accounts</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{
                    fontSize: '0.82rem',
                    padding: '8px 14px',
                    background: smtp.port === 465 && smtp.secure ? '#0f172a' : '#ffffff',
                    color: smtp.port === 465 && smtp.secure ? '#ffffff' : '#0f172a',
                    fontWeight: 600,
                  }}
                  onClick={() => {
                    setSmtp((prev) => ({
                      ...prev,
                      host: 'smtp.zoho.in',
                      port: 465,
                      secure: true,
                      user: prev.user || 'eventos@webneticstudios.in',
                      fromEmail: prev.user || 'eventos@webneticstudios.in',
                      fromName: prev.fromName || 'EventOS',
                    }));
                    toast.info('Loaded Zoho Free Workspace SSL (Port 465)');
                  }}
                >
                  Zoho Mail SSL (Port 465) — Recommended
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{
                    fontSize: '0.82rem',
                    padding: '8px 14px',
                    background: smtp.port === 587 && !smtp.secure ? '#0f172a' : '#ffffff',
                    color: smtp.port === 587 && !smtp.secure ? '#ffffff' : '#0f172a',
                    fontWeight: 600,
                  }}
                  onClick={() => {
                    setSmtp((prev) => ({
                      ...prev,
                      host: 'smtp.zoho.in',
                      port: 587,
                      secure: false,
                      user: prev.user || 'eventos@webneticstudios.in',
                      fromEmail: prev.user || 'eventos@webneticstudios.in',
                      fromName: prev.fromName || 'EventOS',
                    }));
                    toast.info('Loaded Zoho Free Workspace TLS (Port 587)');
                  }}
                >
                  Zoho Mail TLS (Port 587)
                </button>
              </div>
              <div style={{ fontSize: '0.8rem', color: '#334155', lineHeight: 1.6, background: '#ffffff', padding: '12px 14px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                <strong>Zoho Official Setup for Free Organization Users:</strong><br />
                • <strong>Outgoing Server:</strong> <code>smtp.zoho.in</code> | <strong>Port:</strong> <code>465 (SSL)</code> or <code>587 (TLS)</code><br />
                • <strong>Username & Sender:</strong> Must be <code>eventos@webneticstudios.in</code> (Zoho strictly requires username and From address to match).<br />
                • <strong>App Password Required:</strong> Zoho requires a 16-character <em>Application-Specific Password</em> from <code>accounts.zoho.in → Security → App Passwords</code>. Standard account passwords will fail with error 535.<br />
                • <strong>Duplicate Sent Emails:</strong> In Zoho Mail Settings → Mail Accounts → uncheck <em>'Save copy of sent emails'</em> so EventOS dispatches don't duplicate in your sent box.
              </div>
            </div>

            <form onSubmit={handleSaveSmtp}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem', marginBottom: '1.25rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    SMTP Host *
                  </label>
                  <input
                    type="text"
                    required
                    value={smtp.host}
                    onChange={(e) => setSmtp({ ...smtp, host: e.target.value })}
                    placeholder="smtp.zoho.in or smtppro.zoho.in"
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                      Port
                    </label>
                    <input
                      type="number"
                      value={smtp.port}
                      onChange={(e) => {
                        const p = Number(e.target.value);
                        setSmtp((prev) => ({
                          ...prev,
                          port: p,
                          secure: p === 465 ? true : (p === 587 ? false : prev.secure),
                        }));
                      }}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                      SSL / TLS
                    </label>
                    <select
                      value={smtp.secure ? 'ssl' : 'tls'}
                      onChange={(e) => setSmtp({ ...smtp, secure: e.target.value === 'ssl' })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem', background: '#ffffff' }}
                    >
                      <option value="tls">STARTTLS (587)</option>
                      <option value="ssl">SSL / TLS (465)</option>
                    </select>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem', marginBottom: '1.25rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Username / Auth Account *
                  </label>
                  <input
                    type="text"
                    required
                    value={smtp.user}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSmtp((prev) => ({
                        ...prev,
                        user: val,
                        fromEmail: (!prev.fromEmail || prev.fromEmail === 'no-reply@eventos.io' || prev.fromEmail === prev.user) ? val : prev.fromEmail,
                      }));
                    }}
                    placeholder="eventsos@webneticstudios.in"
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                  {smtp.user && !smtp.user.includes('@') && (
                    <div style={{ color: '#b91c1c', fontSize: '0.75rem', marginTop: '4px', fontWeight: 600 }}>
                      ⚠️ Must be your full email address (e.g. eventsos@webneticstudios.in), not just '{smtp.user}'.
                    </div>
                  )}
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Password / App Password *
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showSmtpPassword ? 'text' : 'password'}
                      value={smtp.pass}
                      onChange={(e) => setSmtp({ ...smtp, pass: e.target.value })}
                      placeholder="Password or App Password"
                      style={{ width: '100%', padding: '9px 40px 9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowSmtpPassword(!showSmtpPassword)}
                      style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.9rem' }}
                    >
                      {showSmtpPassword ? '🙈' : '👁️'}
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem', marginBottom: '1.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Sender Name
                  </label>
                  <input
                    type="text"
                    value={smtp.fromName}
                    onChange={(e) => setSmtp({ ...smtp, fromName: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Sender Email Address
                  </label>
                  <input
                    type="email"
                    value={smtp.fromEmail}
                    onChange={(e) => setSmtp({ ...smtp, fromEmail: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={savingSmtp}
                style={{ fontWeight: 700 }}
              >
                {savingSmtp ? 'Saving SMTP...' : '💾 Save SMTP Settings'}
              </button>
            </form>

            <div style={{ marginTop: '2rem', paddingTop: '1.75rem', borderTop: '1px solid #e2e8f0' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: '0 0 0.5rem', color: '#0f172a' }}>
                Test SMTP Mail Dispatch
              </h3>
              <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
                Dispatch a live verification email to confirm authentication and firewall settings.
              </p>
              <div style={{ display: 'flex', gap: '10px', maxWidth: '520px', flexWrap: 'wrap' }}>
                <input
                  type="email"
                  value={testRecipient}
                  onChange={(e) => setTestRecipient(e.target.value)}
                  placeholder="recipient@example.com"
                  style={{ flex: 1, minWidth: '220px', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleTestSmtp}
                  disabled={testingSmtp || !testRecipient.trim()}
                  style={{ fontWeight: 600 }}
                >
                  {testingSmtp ? 'Dispatching...' : '✉️ Send Test Email'}
                </button>
              </div>

              {smtpTestResult && (
                <div
                  style={{
                    marginTop: '1rem',
                    padding: '0.85rem 1rem',
                    borderRadius: '8px',
                    maxWidth: '520px',
                    background: smtpTestResult.success ? '#ecfdf5' : '#fef2f2',
                    border: `1px solid ${smtpTestResult.success ? '#a7f3d0' : '#fecaca'}`,
                    color: smtpTestResult.success ? '#047857' : '#b91c1c',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    lineHeight: 1.5,
                  }}
                >
                  {smtpTestResult.message}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: EMAIL TEMPLATES */}
      {activeTab === 'templates' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
          {/* Template Editor */}
          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1.5rem' }}>
            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                Select Notification Trigger
              </label>
              <select
                value={selectedTemplateKey}
                onChange={(e) => setSelectedTemplateKey(e.target.value)}
                style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem', background: '#ffffff' }}
              >
                <option value="verification">Verification Email (Email verification)</option>
                <option value="passwordReset">Password Reset (One-time password reset link)</option>
                <option value="ticketConfirmation">Ticket Confirmation (Pass + QR confirmation)</option>
                <option value="organizerInvite">Organizer Invitation (Campus organizer onboard)</option>
                <option value="incidentAlert">Incident Alert (Ops priority notification)</option>
                <option value="announcement">Announcement Broadcast (Public fest updates)</option>
              </select>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                Subject Line
              </label>
              <input
                type="text"
                value={currentTpl.subject}
                onChange={(e) => handleTemplateChange('subject', e.target.value)}
                style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
              />
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                HTML Body Template
              </label>
              <textarea
                rows={10}
                value={currentTpl.body}
                onChange={(e) => handleTemplateChange('body', e.target.value)}
                style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', fontFamily: 'monospace' }}
              />
            </div>

            <div style={{ marginBottom: '1.25rem' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', display: 'block', marginBottom: '6px' }}>
                Supported Placeholders:
              </span>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {(TEMPLATE_VARS[selectedTemplateKey] || []).map((v) => (
                  <code key={v} style={{ fontSize: '0.75rem', background: '#f1f5f9', color: '#1e293b', padding: '2px 6px', borderRadius: '4px' }}>
                    {v}
                  </code>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSaveTemplates}
              disabled={savingTemplates}
              style={{ fontWeight: 700 }}
            >
              {savingTemplates ? 'Updating Templates...' : '💾 Update Live Templates'}
            </button>
          </div>

          {/* Real-Time Preview */}
          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>
                Live Message Preview
              </h3>
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Simulated with preview values</span>
            </div>
            <div style={{ padding: '10px 12px', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0', marginBottom: '1rem', fontSize: '0.85rem' }}>
              <strong>Subject:</strong> {renderPreview(currentTpl.subject, currentPreviewVars)}
            </div>
            <div
              style={{
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '1.25rem',
                minHeight: '260px',
                background: '#ffffff',
              }}
              dangerouslySetInnerHTML={{ __html: renderPreview(currentTpl.body, currentPreviewVars) }}
            />
          </div>
        </div>
      )}

      {/* TAB 5: COLLEGES DIRECTORY */}
      {activeTab === 'colleges' && (
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>
                Campus & College Affiliations ({colleges.length})
              </h2>
              <p style={{ fontSize: '0.85rem', color: '#64748b', margin: '4px 0 0' }}>
                Manage verified campus domains, college slugs, and organizers association.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setShowCollegeModal(true)}
            >
              ➕ Register New College
            </button>
          </div>

          {loadingColleges ? (
            <SkeletonLoader count={3} type="card" />
          ) : colleges.length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.9rem' }}>No colleges registered yet.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', textAlign: 'left', borderBottom: '2px solid #e2e8f0' }}>
                    <th style={{ padding: '10px 12px' }}>Institution Name</th>
                    <th style={{ padding: '10px 12px' }}>Slug</th>
                    <th style={{ padding: '10px 12px' }}>Email Domains</th>
                    <th style={{ padding: '10px 12px' }}>Verification</th>
                    <th style={{ padding: '10px 12px' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {colleges.map((c) => (
                    <tr key={c._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 12px', fontWeight: 600 }}>{c.name}</td>
                      <td style={{ padding: '10px 12px', fontFamily: 'monospace' }}>{c.slug}</td>
                      <td style={{ padding: '10px 12px' }}>
                        {c.emailDomains?.map((d) => (
                          <span key={d} style={{ background: '#e2e8f0', padding: '1px 6px', borderRadius: '4px', marginRight: '4px' }}>
                            @{d}
                          </span>
                        ))}
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 700, background: c.isVerified ? '#ecfdf5' : '#fef3c7', color: c.isVerified ? '#047857' : '#b45309' }}>
                          {c.isVerified ? '✓ Verified' : 'Pending'}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{ textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 600, color: c.status === 'active' ? '#059669' : '#dc2626' }}>
                          {c.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: ORGANIZER APPROVAL QUEUE */}
      {activeTab === 'organizers' && (
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>
                Organizer Requests & Approvals ({organizers.length})
              </h2>
              <p style={{ fontSize: '0.85rem', color: '#64748b', margin: '4px 0 0' }}>
                Review and approve organizer applications representing verified campus institutions.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                if (colleges.length === 0) loadColleges();
                setShowInviteModal(true);
              }}
            >
              ✉️ Send Organizer Invitation
            </button>
          </div>

          {loadingOrganizers ? (
            <SkeletonLoader count={3} type="card" />
          ) : organizers.length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.9rem' }}>No pending organizer requests found.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', textAlign: 'left', borderBottom: '2px solid #e2e8f0' }}>
                    <th style={{ padding: '10px 12px' }}>Organizer Name</th>
                    <th style={{ padding: '10px 12px' }}>Email</th>
                    <th style={{ padding: '10px 12px' }}>College</th>
                    <th style={{ padding: '10px 12px' }}>Current Status</th>
                    <th style={{ padding: '10px 12px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {organizers.map((org) => (
                    <tr key={org._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 12px', fontWeight: 600 }}>{org.name}</td>
                      <td style={{ padding: '10px 12px' }}>{org.email}</td>
                      <td style={{ padding: '10px 12px' }}>{org.college?.name || 'Independent'}</td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{ textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 700, padding: '2px 6px', borderRadius: '4px', background: org.organizerStatus === 'approved' ? '#ecfdf5' : org.organizerStatus === 'pending' ? '#fffbeb' : '#fef2f2', color: org.organizerStatus === 'approved' ? '#047857' : org.organizerStatus === 'pending' ? '#b45309' : '#b91c1c' }}>
                          {org.organizerStatus}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          {org.organizerStatus !== 'approved' && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              style={{ fontSize: '0.75rem', padding: '3px 8px', background: '#059669', borderColor: '#059669' }}
                              onClick={() => handleUpdateOrganizerStatus(org._id, 'approved')}
                            >
                              Approve
                            </button>
                          )}
                          {org.organizerStatus !== 'rejected' && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ fontSize: '0.75rem', padding: '3px 8px', color: '#dc2626', borderColor: '#fca5a5' }}
                              onClick={() => handleUpdateOrganizerStatus(org._id, 'rejected')}
                            >
                              Reject
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 7: PLATFORM AUDIT LOGS */}
      {activeTab === 'audit' && (
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1.75rem' }}>
          <div style={{ marginBottom: '1.25rem' }}>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>
              Append-Only Platform Audit Log
            </h2>
            <p style={{ fontSize: '0.85rem', color: '#64748b', margin: '4px 0 0' }}>
              Immutable chronological record of administrator, college, settings, and credential mutations.
            </p>
          </div>

          {loadingAudit ? (
            <SkeletonLoader count={4} type="card" />
          ) : !Array.isArray(auditLogs) || auditLogs.length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.9rem' }}>No audit logs recorded yet.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', textAlign: 'left', borderBottom: '2px solid #e2e8f0' }}>
                    <th style={{ padding: '8px 10px' }}>Timestamp</th>
                    <th style={{ padding: '8px 10px' }}>Actor</th>
                    <th style={{ padding: '8px 10px' }}>Action</th>
                    <th style={{ padding: '8px 10px' }}>Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.slice(0, 50).map((log) => {
                    const timestamp = log.at || log.createdAt;
                    const actorName =
                      log.actor?.name ||
                      log.actor?.user?.name ||
                      log.actor?.user?.email ||
                      log.user?.name ||
                      log.user?.email ||
                      'System';
                    return (
                      <tr key={log._id || Math.random()} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '8px 10px', color: '#64748b', whiteSpace: 'nowrap' }}>
                          {timestamp ? new Date(timestamp).toLocaleString() : '—'}
                        </td>
                        <td style={{ padding: '8px 10px', fontWeight: 600 }}>{actorName}</td>
                        <td style={{ padding: '8px 10px' }}>
                          <code style={{ background: '#e2e8f0', padding: '1px 5px', borderRadius: '4px' }}>
                            {log.action}
                          </code>
                        </td>
                        <td style={{ padding: '8px 10px' }}>{log.summary}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* College Modal */}
      {showCollegeModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ background: '#ffffff', borderRadius: '12px', maxWidth: '480px', width: '100%', padding: '1.5rem', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)' }}>
            <h3 style={{ margin: '0 0 1rem', fontSize: '1.2rem', fontWeight: 700 }}>Register New Campus Institution</h3>
            <form onSubmit={handleCreateCollege}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '4px' }}>College Name *</label>
                <input
                  type="text"
                  required
                  value={newCollege.name}
                  onChange={(e) => setNewCollege({ ...newCollege, name: e.target.value })}
                  placeholder="e.g. Apex University"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '4px' }}>College Slug *</label>
                <input
                  type="text"
                  required
                  value={newCollege.slug}
                  onChange={(e) => setNewCollege({ ...newCollege, slug: e.target.value })}
                  placeholder="e.g. apex"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '4px' }}>Allowed Email Domains (comma-separated)</label>
                <input
                  type="text"
                  value={newCollege.emailDomains}
                  onChange={(e) => setNewCollege({ ...newCollege, emailDomains: e.target.value })}
                  placeholder="apex.edu, alumni.apex.edu"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowCollegeModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={creatingCollege}>
                  {creatingCollege ? 'Creating...' : 'Register College'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invite Modal */}
      {showInviteModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ background: '#ffffff', borderRadius: '12px', maxWidth: '480px', width: '100%', padding: '1.5rem', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)' }}>
            <h3 style={{ margin: '0 0 1rem', fontSize: '1.2rem', fontWeight: 700 }}>Invite Event Organizer</h3>
            <form onSubmit={handleSendInvite}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '4px' }}>Organizer Email *</label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="lead@college.edu"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '4px' }}>Affiliated Institution *</label>
                <select
                  required
                  value={inviteCollegeId}
                  onChange={(e) => setInviteCollegeId(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff' }}
                >
                  <option value="">-- Choose College --</option>
                  {colleges.map((c) => (
                    <option key={c._id} value={c._id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowInviteModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={sendingInvite}>
                  {sendingInvite ? 'Sending...' : 'Dispatch Invitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <Footer />
    </div>
  );
}
