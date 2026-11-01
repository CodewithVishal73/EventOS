import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import webpush from 'web-push';
import { startDb, stopDb, clearDb } from './helpers/setup.js';
import { createUser, authHeader } from './helpers/factories.js';
import College from '../src/models/College.model.js';
import Event from '../src/models/Event.model.js';
import SubEvent from '../src/models/SubEvent.model.js';
import Registration from '../src/models/Registration.model.js';
import EventStaff from '../src/models/EventStaff.model.js';
import UserAgendaItem from '../src/models/UserAgendaItem.model.js';
import Notification from '../src/models/Notification.model.js';
import UserNotification from '../src/models/UserNotification.model.js';
import NotificationPreference from '../src/models/NotificationPreference.model.js';
import PushSubscription from '../src/models/PushSubscription.model.js';
import AuditLog from '../src/models/AuditLog.model.js';
import notificationService from '../src/services/notification.service.js';

let app;

describe('Prompt 16: Notification Pipeline Backend Suite', () => {
  let collegeA, collegeB;
  let organizerA, orgTokenA;
  let organizerB, orgTokenB;
  let attendee1, attToken1;
  let attendee2, attToken2;
  let outsider, outsiderToken;
  let publicEvent, collegeEvent;

  beforeAll(async () => {
    await startDb();
    const mod = await import('../src/app.js');
    app = mod.app;
  });

  afterAll(stopDb);

  beforeEach(async () => {
    await clearDb();
    vi.restoreAllMocks();

    collegeA = await College.create({
      name: 'College Alpha',
      slug: `college-alpha-${Date.now()}`,
      emailDomains: ['alpha.edu'],
      status: 'active',
      isVerified: true,
    });

    collegeB = await College.create({
      name: 'College Beta',
      slug: `college-beta-${Date.now()}`,
      emailDomains: ['beta.edu'],
      status: 'active',
      isVerified: true,
    });

    organizerA = await createUser({
      name: 'Organizer Alpha',
      email: `org.alpha-${Date.now()}@alpha.edu`,
      role: 'organizer',
      college: collegeA._id,
      emailVerifiedAt: new Date(),
    });
    orgTokenA = authHeader(organizerA, 'organizer').Authorization;

    organizerB = await createUser({
      name: 'Organizer Beta',
      email: `org.beta-${Date.now()}@beta.edu`,
      role: 'organizer',
      college: collegeB._id,
      emailVerifiedAt: new Date(),
    });
    orgTokenB = authHeader(organizerB, 'organizer').Authorization;

    attendee1 = await createUser({
      name: 'Attendee 1',
      email: `att1-${Date.now()}@alpha.edu`,
      role: 'attendee',
      college: collegeA._id,
      emailVerifiedAt: new Date(),
    });
    attToken1 = authHeader(attendee1, 'attendee').Authorization;

    attendee2 = await createUser({
      name: 'Attendee 2',
      email: `att2-${Date.now()}@alpha.edu`,
      role: 'attendee',
      college: collegeA._id,
      emailVerifiedAt: new Date(),
    });
    attToken2 = authHeader(attendee2, 'attendee').Authorization;

    outsider = await createUser({
      name: 'Outsider User',
      email: `outsider-${Date.now()}@beta.edu`,
      role: 'attendee',
      college: collegeB._id,
      emailVerifiedAt: new Date(),
    });
    outsiderToken = authHeader(outsider, 'attendee').Authorization;

    publicEvent = await Event.create({
      name: 'Alpha Open Tech Fest',
      organizer: organizerA._id,
      college: collegeA._id,
      visibility: 'public',
      status: 'live',
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      venue: { name: 'Main Campus', address: 'Tech Street 1', lat: 28.5, lng: 77.2 },
    });

    collegeEvent = await Event.create({
      name: 'Alpha Internal Summit',
      organizer: organizerA._id,
      college: collegeA._id,
      visibility: 'college',
      status: 'live',
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      venue: { name: 'Alpha Hall', address: 'Inner Block', lat: 28.5, lng: 77.2 },
    });

    // Assign organizer permissions in EventStaff
    await EventStaff.create({
      event: publicEvent._id,
      user: organizerA._id,
      role: 'owner',
    });
    await EventStaff.create({
      event: collegeEvent._id,
      user: organizerA._id,
      role: 'owner',
    });

    // Register attendees
    await Registration.create({
      event: publicEvent._id,
      user: attendee1._id,
      status: 'registered',
      ticketId: 't-101',
    });
    await Registration.create({
      event: publicEvent._id,
      user: attendee2._id,
      status: 'registered',
      ticketId: 't-102',
    });
  });

  describe('1. Audience Resolution & Visibility Matrix', () => {
    it('strictly resolves audience only among users who can view the event', async () => {
      // Register an outsider from College B into collegeEvent (which should be hidden to College B)
      await Registration.create({
        event: collegeEvent._id,
        user: outsider._id,
        status: 'registered',
        ticketId: 't-hidden',
      });
      await Registration.create({
        event: collegeEvent._id,
        user: attendee1._id,
        status: 'registered',
        ticketId: 't-visible',
      });

      const recipients = await notificationService.resolveAudience(collegeEvent, {
        type: 'all-registered',
      });

      // Attendee1 (from College A) CAN view collegeEvent; Outsider (from College B) CANNOT
      expect(recipients).toContain(String(attendee1._id));
      expect(recipients).not.toContain(String(outsider._id));
    });

    it('resolves agenda-subscribers strictly for the targeted subEvent', async () => {
      const sub1 = await SubEvent.create({
        event: publicEvent._id,
        title: 'Keynote 1',
        type: 'ceremony',
        status: 'scheduled',
        startTime: new Date(Date.now() + 3600000),
        endTime: new Date(Date.now() + 7200000),
      });

      await UserAgendaItem.create({
        user: attendee1._id,
        event: publicEvent._id,
        subEvent: sub1._id,
      });

      const recipients = await notificationService.resolveAudience(publicEvent, {
        type: 'agenda-subscribers',
        subEventId: sub1._id,
      });

      expect(recipients).toContain(String(attendee1._id));
      expect(recipients).not.toContain(String(attendee2._id));
    });
  });

  describe('2. Preferences, Quiet Hours and Urgent Overrides', () => {
    it('respects user category mute for non-urgent notifications', async () => {
      // Mute schedule-change
      await NotificationPreference.create({
        user: attendee1._id,
        event: publicEvent._id,
        categories: {
          'schedule-change': false,
        },
      });

      const normalNotif = {
        kind: 'schedule-change',
        priority: 'normal',
      };

      const res = await notificationService.checkUserPreferences(attendee1._id, publicEvent, normalNotif);
      expect(res.allowInApp).toBe(false);
      expect(res.allowPush).toBe(false);
    });

    it('urgent notification overrides category mute and quiet hours completely', async () => {
      // Mute everything and set active quiet hours
      await NotificationPreference.create({
        user: attendee1._id,
        event: publicEvent._id,
        categories: {
          announcement: false,
          urgent: false,
        },
        quietHours: {
          enabled: true,
          from: '00:00',
          to: '23:59',
          tz: 'UTC',
        },
      });

      const urgentNotif = {
        kind: 'urgent',
        priority: 'urgent',
      };

      const res = await notificationService.checkUserPreferences(attendee1._id, publicEvent, urgentNotif);
      expect(res.allowInApp).toBe(true);
      expect(res.allowPush).toBe(true);
    });
  });

  describe('3. DedupeKey & Scheduler Idempotency', () => {
    it('prevents double sending when identical dedupeKey is provided', async () => {
      const dedupeKey = `unique-reminder-${Date.now()}`;

      const notif1 = await notificationService.sendNotification({
        event: publicEvent,
        kind: 'reminder',
        title: 'Session Reminder',
        body: 'Starts in 15 mins',
        dedupeKey,
      });

      const notif2 = await notificationService.sendNotification({
        event: publicEvent,
        kind: 'reminder',
        title: 'Session Reminder 2',
        body: 'Starts in 15 mins 2',
        dedupeKey,
      });

      expect(String(notif1._id)).toBe(String(notif2._id));
      const totalCreated = await Notification.countDocuments({ dedupeKey });
      expect(totalCreated).toBe(1);
    });

    it('atomically claims scheduled notifications without double execution', async () => {
      const scheduled = await Notification.create({
        event: publicEvent._id,
        kind: 'announcement',
        title: 'Scheduled Broadcast',
        body: 'Scheduled message body',
        status: 'scheduled',
        scheduledAt: new Date(Date.now() - 1000), // Ready to send
        audience: { type: 'all-registered' },
      });

      // Simulate 2 concurrent workers attempting to claim the job
      const [worker1Claim, worker2Claim] = await Promise.all([
        notificationService.claimAndDispatchScheduledNotifications(),
        notificationService.claimAndDispatchScheduledNotifications(),
      ]);

      // Exactly one worker claims it, the other gets null
      const claimedJobs = [worker1Claim, worker2Claim].filter(Boolean);
      expect(claimedJobs.length).toBe(1);
      expect(String(claimedJobs[0]._id)).toBe(String(scheduled._id));
    });

    it('retracts pending scheduled reminders when a SubEvent is cancelled', async () => {
      const sub = await SubEvent.create({
        event: publicEvent._id,
        title: 'Robo Race',
        type: 'competition',
        status: 'scheduled',
        startTime: new Date(Date.now() + 1000000),
        endTime: new Date(Date.now() + 2000000),
      });

      const scheduledReminder = await Notification.create({
        event: publicEvent._id,
        kind: 'reminder',
        title: 'Robo Race starting soon',
        body: 'Starts in 15m',
        status: 'scheduled',
        scheduledAt: new Date(Date.now() + 500000),
        source: { type: 'reminder', id: String(sub._id) },
      });

      await notificationService.retractRemindersForSubEvent(sub._id);

      const refreshed = await Notification.findById(scheduledReminder._id);
      expect(refreshed.status).toBe('cancelled');
    });
  });

  describe('4. Web Push Mocking, 410 Cleanup & Failure Handling', () => {
    it('deletes push subscription on HTTP 410 Gone error and logs failure', async () => {
      const sub = await PushSubscription.create({
        user: attendee1._id,
        endpoint: 'https://fcm.googleapis.com/fcm/send/dead-endpoint',
        keys: { p256dh: 'mock-p256', auth: 'mock-auth' },
      });

      // Mock webpush.sendNotification to reject with 410 Gone
      vi.spyOn(webpush, 'sendNotification').mockRejectedValueOnce({
        statusCode: 410,
        message: 'Subscription has expired or is no longer valid',
      });

      const pushRes = await notificationService.sendWebPush(attendee1._id, { title: 'Test' });
      expect(pushRes.status).toBe('failed');

      // Subscription must be automatically removed from DB
      const exists = await PushSubscription.findById(sub._id);
      expect(exists).toBeNull();
    });
  });

  describe('5. Attendee API Endpoints (/api/me/notifications)', () => {
    it('returns cursor-paginated notifications with unread count and read actions', async () => {
      // Create test notifications for attendee1
      const notif1 = await Notification.create({
        event: publicEvent._id,
        kind: 'announcement',
        title: 'First Notification',
        body: 'Body 1',
        status: 'sent',
      });
      const notif2 = await Notification.create({
        event: publicEvent._id,
        kind: 'announcement',
        title: 'Second Notification',
        body: 'Body 2',
        status: 'sent',
      });

      const userNotif1 = await UserNotification.create({
        user: attendee1._id,
        notification: notif1._id,
        event: publicEvent._id,
        deliveredInApp: true,
      });
      await UserNotification.create({
        user: attendee1._id,
        notification: notif2._id,
        event: publicEvent._id,
        deliveredInApp: true,
      });

      // 1. Get unread count
      const unreadRes = await request(app)
        .get('/api/me/notifications/unread-count')
        .set('Authorization', attToken1);
      expect(unreadRes.status).toBe(200);
      expect(unreadRes.body.data.unreadCount).toBe(2);

      // 2. Mark single as read
      const readRes = await request(app)
        .post(`/api/me/notifications/${userNotif1._id}/read`)
        .set('Authorization', attToken1);
      expect(readRes.status).toBe(200);
      expect(readRes.body.data.readAt).not.toBeNull();

      // 3. Mark all read
      const markAllRes = await request(app)
        .post('/api/me/notifications/read-all')
        .set('Authorization', attToken1);
      expect(markAllRes.status).toBe(200);

      const refreshedUnread = await request(app)
        .get('/api/me/notifications/unread-count')
        .set('Authorization', attToken1);
      expect(refreshedUnread.body.data.unreadCount).toBe(0);
    });

    it('validates push subscription endpoint and stores subscription', async () => {
      const invalidRes = await request(app)
        .post('/api/me/notifications/push-subscription')
        .set('Authorization', attToken1)
        .send({ endpoint: 'http://insecure-endpoint.com', keys: { p256dh: 'k', auth: 'a' } });
      expect(invalidRes.status).toBe(400);

      const validRes = await request(app)
        .post('/api/me/notifications/push-subscription')
        .set('Authorization', attToken1)
        .send({
          endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/mock-endpoint',
          keys: { p256dh: 'valid-p256', auth: 'valid-auth' },
        });
      expect(validRes.status).toBe(200);
      expect(validRes.body.data.endpoint).toContain('https://updates.push');
    });
  });

  describe('6. Organizer API & Emergency Broadcast Protection', () => {
    it('strictly enforces notify:send permission and rejects cross-college organizer', async () => {
      // 1. Unrelated organizer from College B is rejected with 404 (anti-enumeration)
      const res1 = await request(app)
        .post(`/api/organizer/events/${publicEvent._id}/notifications`)
        .set('Authorization', orgTokenB)
        .send({
          title: 'Illicit Broadcast',
          body: 'Cross-college attempt',
        });
      expect(res1.status).toBe(404);

      // 2. Staff member with 'viewer' role on publicEvent is rejected with 403 (forbidden)
      await EventStaff.create({
        event: publicEvent._id,
        user: organizerB._id,
        role: 'viewer',
      });

      const res2 = await request(app)
        .post(`/api/organizer/events/${publicEvent._id}/notifications`)
        .set('Authorization', orgTokenB)
        .send({
          title: 'Viewer Attempt',
          body: 'Viewer cannot send',
        });
      expect(res2.status).toBe(403);
    });

    it('rejects external links and enforces internal route validation', async () => {
      const res = await request(app)
        .post(`/api/organizer/events/${publicEvent._id}/notifications`)
        .set('Authorization', orgTokenA)
        .send({
          title: 'External Phishing Link',
          body: 'Tap here',
          link: { type: 'custom', url: 'https://malicious-site.com' },
        });
      expect(res.status).toBe(400);
      expect(res.body.message).toContain('Links must be relative internal application routes');
    });

    it('requires 2-step confirmation token and records audit entry on emergency broadcast', async () => {
      // Step 1: Request token
      const step1Res = await request(app)
        .post(`/api/organizer/events/${publicEvent._id}/notifications/emergency`)
        .set('Authorization', orgTokenA)
        .send({
          title: 'Severe Weather Warning',
          body: 'Evacuate courtyard immediately',
        });
      expect(step1Res.status).toBe(200);
      expect(step1Res.body.data.confirmToken).toBeDefined();

      const { confirmToken } = step1Res.body.data;

      // Step 2: Confirm with valid token
      const step2Res = await request(app)
        .post(`/api/organizer/events/${publicEvent._id}/notifications/emergency`)
        .set('Authorization', orgTokenA)
        .send({ confirmToken });
      expect(step2Res.status).toBe(201);
      expect(step2Res.body.data.priority).toBe('urgent');

      // Verify audit entry
      const audit = await AuditLog.findOne({
        event: publicEvent._id,
        action: 'notify:emergency',
      });
      expect(audit).not.toBeNull();
      expect(audit.summary).toContain('Severe Weather Warning');
    });
  });
});
