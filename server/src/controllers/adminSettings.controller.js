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
        host: effectiveConfig.isConfigured ? effectiveConfig.host : settings.smtp?.host || process.env.SMTP_HOST || '',
        port: effectiveConfig.isConfigured ? effectiveConfig.port : settings.smtp?.port || Number(process.env.SMTP_PORT) || 587,
        secure: effectiveConfig.isConfigured ? effectiveConfig.secure : settings.smtp?.secure ?? (Number(process.env.SMTP_PORT) === 465),
        user: effectiveConfig.isConfigured ? effectiveConfig.user : settings.smtp?.user || process.env.SMTP_USER || '',
        hasPassword: Boolean(settings.smtp?.pass || process.env.SMTP_PASS),
        fromName: effectiveConfig.isConfigured ? effectiveConfig.fromName : settings.smtp?.fromName || 'EventOS',
        fromEmail: effectiveConfig.isConfigured ? effectiveConfig.fromEmail : settings.smtp?.fromEmail || process.env.MAIL_FROM || 'no-reply@eventos.io',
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
    const changingMailbox = (host !== undefined && String(host).trim() !== settings.smtp.host) ||
      (user !== undefined && String(user).trim() !== settings.smtp.user);
    if (settings.smtp.pass && changingMailbox && (!pass?.trim() || pass.includes('••••'))) {
      return res.status(400).json({ success: false, message: 'Enter the SMTP password for the new host or username.' });
    }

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
 * Test SMTP connection and dispatch preview verification email.
 */
export const testSmtpSettings = async (req, res) => {
  try {
    const { host, port, secure, user, pass, fromName, fromEmail, testRecipient } = req.body;

    let effectiveHost = host;
    let effectivePort = Number(port);
    let effectiveSecure = secure;
    let effectiveUser = user;
    let effectivePass = pass;
    let effectiveFromName = fromName;
    let effectiveFromEmail = fromEmail;

    // If password was omitted or masked, read current password from DB or env
    if (!effectivePass || effectivePass.includes('••••')) {
      const saved = await getEffectiveSmtpConfig();
      if ((host && host !== saved.host) || (user && user !== saved.user)) {
        return res.status(400).json({ success: false, message: 'Enter the SMTP password for the new host or username.' });
      }
      effectivePass = saved.pass;
      effectiveHost ||= saved.host;
      effectiveUser ||= saved.user;
      effectivePort ||= saved.port;
      effectiveSecure ??= saved.secure;
      effectiveFromName ||= saved.fromName;
      effectiveFromEmail ||= saved.fromEmail;
    }

    if (!effectiveHost || !effectiveUser || !effectivePass) {
      return res.status(400).json({
        success: false,
        message: 'Host, Username, and Password are required to test SMTP connection',
      });
    }

    if (effectiveHost && effectiveHost.toLowerCase().includes('zoho')) {
      if (!effectiveFromEmail || effectiveFromEmail === 'no-reply@eventos.io' || !effectiveFromEmail.includes('@') || (effectiveUser.includes('@') && effectiveFromEmail.split('@')[1] !== effectiveUser.split('@')[1])) {
        effectiveFromEmail = effectiveUser;
      }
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

/**
 * GET /api/admin/settings/stripe
 * Retrieve platform Stripe payment credentials (secret key masked).
 */
export const getStripeSettings = async (req, res) => {
  try {
    let settings = await PlatformSettings.findOne({ key: 'system_settings' });
    if (!settings) {
      settings = await PlatformSettings.create({ key: 'system_settings' });
    }

    const hasSecret = Boolean(settings.stripe?.secretKey || process.env.STRIPE_SECRET_KEY);
    const hasPublishable = Boolean(settings.stripe?.publishableKey || process.env.STRIPE_PUBLISHABLE_KEY);

    res.json({
      success: true,
      data: {
        publishableKey: settings.stripe?.publishableKey || process.env.STRIPE_PUBLISHABLE_KEY || '',
        hasSecretKey: hasSecret,
        secretKeyMasked: hasSecret ? '••••••••••••••••' : '',
        webhookSecretMasked: settings.stripe?.webhookSecret ? '••••••••••••••••' : '',
        currency: settings.stripe?.currency || 'USD',
        isConfigured: Boolean(hasSecret && hasPublishable),
        updatedAt: settings.updatedAt,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * PUT /api/admin/settings/stripe
 * Update platform Stripe credentials and currency.
 */
export const updateStripeSettings = async (req, res) => {
  try {
    const { publishableKey, secretKey, webhookSecret, currency } = req.body;

    let settings = await PlatformSettings.findOne({ key: 'system_settings' });
    if (!settings) {
      settings = new PlatformSettings({ key: 'system_settings' });
    }

    if (!settings.stripe) settings.stripe = {};

    if (publishableKey !== undefined) settings.stripe.publishableKey = String(publishableKey).trim();
    if (currency !== undefined) settings.stripe.currency = String(currency).trim().toUpperCase();

    // Only update secret keys if non-empty and not masked
    if (secretKey && typeof secretKey === 'string' && secretKey.trim() && !secretKey.includes('••••')) {
      settings.stripe.secretKey = secretKey.trim();
    }
    if (webhookSecret && typeof webhookSecret === 'string' && webhookSecret.trim() && !webhookSecret.includes('••••')) {
      settings.stripe.webhookSecret = webhookSecret.trim();
    }

    settings.stripe.isConfigured = Boolean(
      settings.stripe.publishableKey && (settings.stripe.secretKey || process.env.STRIPE_SECRET_KEY)
    );

    settings.updatedBy = req.user?._id;
    await settings.save();

    await recordAudit({
      user: req.user,
      action: 'settings:stripe_update',
      entityType: 'PlatformSettings',
      entityId: settings._id,
      summary: `Updated platform Stripe payment configuration (Currency: ${settings.stripe.currency})`,
      req,
    });

    res.json({
      success: true,
      message: 'Stripe credentials updated successfully',
      data: {
        publishableKey: settings.stripe.publishableKey,
        hasSecretKey: Boolean(settings.stripe.secretKey),
        currency: settings.stripe.currency,
        isConfigured: settings.stripe.isConfigured,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/admin/settings/stripe/test
 * Test Stripe connection with API key.
 */
export const testStripeSettings = async (req, res) => {
  try {
    const { secretKey } = req.body;

    let keyToTest = secretKey;
    if (!keyToTest || keyToTest.includes('••••')) {
      const settings = await PlatformSettings.findOne({ key: 'system_settings' });
      keyToTest = settings?.stripe?.secretKey || process.env.STRIPE_SECRET_KEY;
    }

    if (!keyToTest) {
      return res.status(400).json({
        success: false,
        message: 'Stripe Secret Key is required to test connection',
      });
    }

    // Call Stripe API to verify credentials
    const stripeRes = await fetch('https://api.stripe.com/v1/balance', {
      headers: {
        Authorization: `Bearer ${keyToTest.trim()}`,
      },
    });

    const stripeData = await stripeRes.json();

    if (!stripeRes.ok) {
      return res.status(400).json({
        success: false,
        message: `Stripe connection rejected: ${stripeData.error?.message || 'Invalid API Key'}`,
      });
    }

    res.json({
      success: true,
      message: 'Stripe connection verified successfully! Live API key is active.',
      livemode: stripeData.livemode ?? false,
      availableCurrencies: stripeData.available?.map((b) => b.currency.toUpperCase()) || ['USD'],
    });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: `Stripe test failed: ${err.message}`,
    });
  }
};

/**
 * GET /api/admin/overview
 * Extensive metrics for single master admin dashboard.
 */
export const getPlatformOverviewStats = async (req, res) => {
  try {
    const User = (await import('../models/User.model.js')).default;
    const Event = (await import('../models/Event.model.js')).default;
    const Registration = (await import('../models/Registration.model.js')).default;
    const College = (await import('../models/College.model.js')).default;

    const [
      totalUsers,
      totalAttendees,
      totalOrganizers,
      totalColleges,
      totalEvents,
      publishedEvents,
      draftEvents,
      totalRegistrations,
      paidRegistrations,
      revenueResult,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'attendee' }),
      User.countDocuments({ role: { $in: ['organizer', 'admin'] } }),
      College.countDocuments(),
      Event.countDocuments(),
      Event.countDocuments({ status: { $in: ['published', 'live'] } }),
      Event.countDocuments({ status: 'draft' }),
      Registration.countDocuments({ status: 'registered' }),
      Registration.countDocuments({ paymentStatus: 'completed' }),
      Registration.aggregate([
        { $match: { paymentStatus: 'completed' } },
        { $group: { _id: null, total: { $sum: '$amountPaid' } } },
      ]),
    ]);

    const totalRevenue = revenueResult[0]?.total || 0;

    let settings = await PlatformSettings.findOne({ key: 'system_settings' });

    res.json({
      success: true,
      data: {
        metrics: {
          totalUsers,
          totalAttendees,
          totalOrganizers,
          totalColleges,
          totalEvents,
          publishedEvents,
          draftEvents,
          totalRegistrations,
          paidRegistrations,
          freeRegistrations: Math.max(0, totalRegistrations - paidRegistrations),
          totalRevenue,
        },
        services: {
          smtp: Boolean(settings?.smtp?.isConfigured),
          stripe: Boolean(settings?.stripe?.isConfigured),
          currency: settings?.stripe?.currency || 'USD',
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/admin/payments
 * Retrieve platform-wide transactions / payments for master admin oversight.
 */
export const getPlatformPayments = async (req, res) => {
  try {
    const Registration = (await import('../models/Registration.model.js')).default;
    const { page = 1, limit = 20, search = '' } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10)));

    const query = {
      $or: [
        { paymentStatus: { $in: ['completed', 'refunded', 'pending'] } },
        { amountPaid: { $gt: 0 } },
      ],
    };

    if (search && search.trim()) {
      const term = search.trim();
      const User = (await import('../models/User.model.js')).default;
      const Event = (await import('../models/Event.model.js')).default;

      const [matchingUsers, matchingEvents] = await Promise.all([
        User.find({
          $or: [
            { name: { $regex: term, $options: 'i' } },
            { email: { $regex: term, $options: 'i' } },
          ],
        }).select('_id'),
        Event.find({ name: { $regex: term, $options: 'i' } }).select('_id'),
      ]);

      query.$and = [
        {
          $or: [
            { paymentId: { $regex: term, $options: 'i' } },
            { ticketId: { $regex: term, $options: 'i' } },
            { user: { $in: matchingUsers.map((u) => u._id) } },
            { event: { $in: matchingEvents.map((e) => e._id) } },
          ],
        },
      ];
    }

    const [total, payments, revenueResult] = await Promise.all([
      Registration.countDocuments(query),
      Registration.find(query)
        .populate('user', 'name email college')
        .populate('event', 'name slug isPaid price currency')
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      Registration.aggregate([
        { $match: { paymentStatus: 'completed' } },
        { $group: { _id: null, total: { $sum: '$amountPaid' }, count: { $sum: 1 } } },
      ]),
    ]);

    res.json({
      success: true,
      data: payments,
      summary: {
        totalRevenue: revenueResult[0]?.total || 0,
        paidCount: revenueResult[0]?.count || 0,
      },
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};


