import PlatformSettings from '../models/PlatformSettings.model.js';
import {
  getEffectiveSmtpConfig,
  invalidateTransporterCache,
  testSmtpConnection,
} from '../services/mailer.service.js';
import { recordAudit } from '../services/auditLog.service.js';

/**
 * GET /api/admin/settings/smtp
 * Retrieve platform SMTP settings and email templates (password masked).
 */
export const getSmtpSettings = async (req, res) => {
  try {
    let settings = await PlatformSettings.findOne({ key: 'system_settings' });
    if (!settings) {
      settings = await PlatformSettings.create({ key: 'system_settings' });
    }

    const effectiveConfig = await getEffectiveSmtpConfig();

    res.json({
      success: true,
      data: {
        host: settings.smtp?.host || process.env.SMTP_HOST || '',
        port: settings.smtp?.port || Number(process.env.SMTP_PORT) || 587,
        secure: settings.smtp?.secure ?? (Number(process.env.SMTP_PORT) === 465),
        user: settings.smtp?.user || process.env.SMTP_USER || '',
        hasPassword: Boolean(settings.smtp?.pass || process.env.SMTP_PASS),
        fromName: settings.smtp?.fromName || 'EventOS',
        fromEmail: settings.smtp?.fromEmail || process.env.MAIL_FROM || 'no-reply@eventos.io',
        isConfigured: effectiveConfig.isConfigured,
        source: effectiveConfig.source,
        templates: settings.templates,
        updatedAt: settings.updatedAt,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * PUT /api/admin/settings/smtp
 * Update platform SMTP credentials and email templates.
 */
export const updateSmtpSettings = async (req, res) => {
  try {
    const {
      host,
      port,
      secure,
      user,
      pass,
      fromName,
      fromEmail,
      templates,
    } = req.body;

    let settings = await PlatformSettings.findOne({ key: 'system_settings' });
    if (!settings) {
      settings = new PlatformSettings({ key: 'system_settings' });
    }

    const beforeState = settings.toObject();

    if (host !== undefined) settings.smtp.host = String(host).trim();
    if (port !== undefined) settings.smtp.port = Number(port) || 587;
    if (secure !== undefined) settings.smtp.secure = Boolean(secure);
    if (user !== undefined) settings.smtp.user = String(user).trim();
    // Only update password if a non-empty string is provided (avoid overwriting with mask)
    if (pass && typeof pass === 'string' && pass.trim() && !pass.includes('••••')) {
      settings.smtp.pass = pass.trim();
    }
    if (fromName !== undefined) settings.smtp.fromName = String(fromName).trim();
    if (fromEmail !== undefined) settings.smtp.fromEmail = String(fromEmail).trim();

    settings.smtp.isConfigured = Boolean(
      settings.smtp.host && settings.smtp.user && settings.smtp.pass
    );

    if (templates && typeof templates === 'object') {
      if (!settings.templates) settings.templates = {};
      Object.keys(templates).forEach((key) => {
        if (templates[key]) {
          settings.templates[key] = {
            subject: templates[key].subject || settings.templates[key]?.subject || '',
            body: templates[key].body || settings.templates[key]?.body || '',
          };
        }
      });
    }

    settings.updatedBy = req.user?._id;
    await settings.save();

    // Reset transporter cache immediately
    invalidateTransporterCache();

    // Audit log
    await recordAudit({
      user: req.user,
      action: 'settings:smtp_update',
      entityType: 'PlatformSettings',
      entityId: settings._id,
      summary: `Updated platform SMTP configuration (Host: ${settings.smtp.host || 'unset'})`,
      before: { host: beforeState.smtp?.host, port: beforeState.smtp?.port, user: beforeState.smtp?.user },
      after: { host: settings.smtp.host, port: settings.smtp.port, user: settings.smtp.user },
      req,
    });

    res.json({
      success: true,
      message: 'SMTP settings and email templates updated successfully',
      data: {
        host: settings.smtp.host,
        port: settings.smtp.port,
        secure: settings.smtp.secure,
        user: settings.smtp.user,
        hasPassword: Boolean(settings.smtp.pass),
        fromName: settings.smtp.fromName,
        fromEmail: settings.smtp.fromEmail,
        isConfigured: settings.smtp.isConfigured,
        templates: settings.templates,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/admin/settings/smtp/test
 * Test SMTP connection and dispatch sample email.
 */
export const testSmtpSettings = async (req, res) => {
  try {
    const { host, port, secure, user, pass, fromName, fromEmail, testRecipient } = req.body;

    let effectiveHost = host;
    let effectivePort = port;
    let effectiveSecure = secure;
    let effectiveUser = user;
    let effectivePass = pass;
    let effectiveFromName = fromName;
    let effectiveFromEmail = fromEmail;

    // If password was omitted or masked, read current password from DB or env
    if (!effectivePass || effectivePass.includes('••••')) {
      const settings = await PlatformSettings.findOne({ key: 'system_settings' });
      effectivePass = settings?.smtp?.pass || process.env.SMTP_PASS;
      if (!effectiveHost) effectiveHost = settings?.smtp?.host || process.env.SMTP_HOST;
      if (!effectiveUser) effectiveUser = settings?.smtp?.user || process.env.SMTP_USER;
      if (!effectivePort) effectivePort = settings?.smtp?.port || process.env.SMTP_PORT || 587;
      if (effectiveSecure === undefined) effectiveSecure = settings?.smtp?.secure;
    }

    if (!effectiveHost || !effectiveUser || !effectivePass) {
      return res.status(400).json({
        success: false,
        message: 'Host, Username, and Password are required to test SMTP connection',
      });
    }

    const recipient = testRecipient || req.user?.email || effectiveUser;

    const result = await testSmtpConnection(
      {
        host: effectiveHost,
        port: Number(effectivePort) || 587,
        secure: Boolean(effectiveSecure),
        user: effectiveUser,
        pass: effectivePass,
        fromName: effectiveFromName || 'EventOS Test',
        fromEmail: effectiveFromEmail || effectiveUser,
      },
      recipient
    );

    res.json({
      success: true,
      message: `Test email successfully sent to ${recipient}!`,
      info: {
        messageId: result.messageId,
        accepted: result.accepted,
      },
    });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: `SMTP test failed: ${err.message}`,
    });
  }
};

