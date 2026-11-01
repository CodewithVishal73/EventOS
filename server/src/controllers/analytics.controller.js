import mongoose from 'mongoose';
import Event from '../models/Event.model.js';
import Registration from '../models/Registration.model.js';
import Incident from '../models/Incident.model.js';
import Zone from '../models/Zone.model.js';
import Announcement from '../models/Announcement.model.js';
import PackDownload from '../models/PackDownload.model.js';
import Notification from '../models/Notification.model.js';
import { canManageEvent, canViewEvent } from '../services/eventAccess.service.js';

function median(values) {
  if (!values || values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function average(values) {
  if (!values || values.length === 0) return 0;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Math.round((sum / values.length) * 10) / 10;
}

/**
 * GET /api/organizer/events/:id/analytics
 * Computes event analytics over indexed collections using server-side aggregation.
 * Protected by analytics:view permission.
 */
export async function getEventAnalytics(req, res) {
  try {
    const { id: eventId } = req.params;

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    // Permission check: requires analytics:view
    const allowed = await canManageEvent(req.user, event, 'analytics:view');
    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to view analytics for this event',
      });
    }

    const eventObjectId = new mongoose.Types.ObjectId(eventId);

    // 1. Registrations & Capacity Aggregation
    const capacity = event.registration?.maxAttendees || event.maxAttendees || 1000;

    const [regStats, regOverTime, checkinStats, checkinTimeline] = await Promise.all([
      Registration.aggregate([
        { $match: { event: eventObjectId, status: { $ne: 'cancelled' } } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            checkedInCount: {
              $sum: { $cond: [{ $ne: ['$checkedInAt', null] }, 1, 0] },
            },
          },
        },
      ]),
      Registration.aggregate([
        { $match: { event: eventObjectId, status: { $ne: 'cancelled' } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Registration.aggregate([
        { $match: { event: eventObjectId, checkedInAt: { $ne: null } } },
        { $count: 'total' },
      ]),
      Registration.aggregate([
        { $match: { event: eventObjectId, checkedInAt: { $ne: null } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d %H:00', date: '$checkedInAt' } },
            hour: { $first: { $dateToString: { format: '%H:00', date: '$checkedInAt' } } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const totalRegistrations = regStats[0]?.total || 0;
    const totalCheckins = checkinStats[0]?.total || 0;
    const checkInRate =
      totalRegistrations > 0 ? Math.round((totalCheckins / totalRegistrations) * 100) : 0;
    const capacityUtilization =
      capacity > 0 ? Math.round((totalRegistrations / capacity) * 100) : 0;

    // 2. Incident Aggregations & Detailed Timing
    const incidents = await Incident.find({ event: eventObjectId })
      .select('type priority status source location zone zoneName timeline createdAt resolvedAt assignedTo')
      .populate('zone', 'name')
      .populate('assignedTo', 'name role')
      .lean();

    const totalIncidents = incidents.length;

    const incidentsByType = {};
    const incidentsByPriority = {};
    const incidentsByStatus = {};
    let unresolvedCount = 0;
    let offlineSyncCount = 0;

    const timeToAssignMinutes = [];
    const timeToArriveMinutes = [];
    const timeToResolveMinutes = [];

    const volunteerStatsMap = new Map();
    const zoneIncidentsMap = new Map();

    for (const inc of incidents) {
      // Type breakdown
      const t = inc.type || 'other';
      incidentsByType[t] = (incidentsByType[t] || 0) + 1;

      // Priority breakdown
      const p = inc.priority || 'medium';
      incidentsByPriority[p] = (incidentsByPriority[p] || 0) + 1;

      // Status breakdown
      const s = inc.status || 'reported';
      incidentsByStatus[s] = (incidentsByStatus[s] || 0) + 1;

      if (!['resolved', 'cancelled'].includes(s)) {
        unresolvedCount += 1;
      }

      if (inc.source === 'offline-sync') {
        offlineSyncCount += 1;
      }

      // Zone incident tally
      const zName = inc.zone?.name || inc.zoneName || 'General Venue';
      zoneIncidentsMap.set(zName, (zoneIncidentsMap.get(zName) || 0) + 1);

      // Timing calculations from timeline
      const timeline = inc.timeline || [];
      const reportedEntry = timeline.find((e) => e.status === 'reported') || { at: inc.createdAt };
      const assignedEntry = timeline.find((e) => e.status === 'assigned');
      const arrivedEntry = timeline.find((e) => e.status === 'arrived');
      const resolvedEntry = timeline.find((e) => e.status === 'resolved') || (inc.resolvedAt ? { at: inc.resolvedAt } : null);

      if (reportedEntry && assignedEntry) {
        const diffMs = new Date(assignedEntry.at || assignedEntry.timestamp) - new Date(reportedEntry.at || reportedEntry.timestamp);
        if (diffMs >= 0) timeToAssignMinutes.push(diffMs / 60000);
      }

      if (assignedEntry && arrivedEntry) {
        const diffMs = new Date(arrivedEntry.at || arrivedEntry.timestamp) - new Date(assignedEntry.at || assignedEntry.timestamp);
        if (diffMs >= 0) timeToArriveMinutes.push(diffMs / 60000);
      }

      if (reportedEntry && resolvedEntry) {
        const diffMs = new Date(resolvedEntry.at || resolvedEntry.timestamp) - new Date(reportedEntry.at || reportedEntry.timestamp);
        if (diffMs >= 0) {
          const minutes = diffMs / 60000;
          timeToResolveMinutes.push(minutes);

          // Volunteer resolution metric
          if (inc.assignedTo) {
            const vId = String(inc.assignedTo._id || inc.assignedTo);
            const vName = inc.assignedTo.name || 'Volunteer';
            if (!volunteerStatsMap.has(vId)) {
              volunteerStatsMap.set(vId, {
                volunteerId: vId,
                name: vName,
                handled: 0,
                resolutionTimes: [],
              });
            }
            const record = volunteerStatsMap.get(vId);
            record.handled += 1;
            record.resolutionTimes.push(minutes);
          }
        }
      } else if (inc.assignedTo) {
        const vId = String(inc.assignedTo._id || inc.assignedTo);
        const vName = inc.assignedTo.name || 'Volunteer';
        if (!volunteerStatsMap.has(vId)) {
          volunteerStatsMap.set(vId, {
            volunteerId: vId,
            name: vName,
            handled: 0,
            resolutionTimes: [],
          });
        }
        volunteerStatsMap.get(vId).handled += 1;
      }
    }

    const offlineSyncShare =
      totalIncidents > 0 ? Math.round((offlineSyncCount / totalIncidents) * 100) : 0;

    // Busiest zones
    const busiestZones = Array.from(zoneIncidentsMap.entries())
      .map(([zoneName, incidentCount]) => ({ zoneName, incidentCount }))
      .sort((a, b) => b.incidentCount - a.incidentCount);

    // Volunteer workload
    const volunteerWorkload = Array.from(volunteerStatsMap.values()).map((v) => ({
      volunteerId: v.volunteerId,
      name: v.name,
      incidentsHandled: v.handled,
      avgResolutionMinutes: average(v.resolutionTimes),
    }));

    // 3. Announcements & Content count
    const [announcementsCount, scheduleChangesCount, packDownloadsCount, zones] =
      await Promise.all([
        Announcement.countDocuments({ event: eventObjectId }),
        Announcement.countDocuments({
          event: eventObjectId,
          kind: { $in: ['schedule-change', 'venue-change'] },
        }),
        PackDownload.countDocuments({ event: eventObjectId }),
        Zone.find({ event: eventObjectId })
          .select('name status statusHistory')
          .populate('statusHistory.changedBy', 'name role')
          .lean(),
      ]);

    // Format zone status history
    const zoneStatusHistory = [];
    for (const z of zones) {
      if (z.statusHistory && z.statusHistory.length > 0) {
        for (const h of z.statusHistory) {
          zoneStatusHistory.push({
            zoneId: z._id,
            zoneName: z.name,
            status: h.status,
            changedBy: h.changedBy?.name || 'Staff',
            reason: h.reason || '',
            timestamp: h.timestamp,
          });
        }
      }
    }
    zoneStatusHistory.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    // Notification Stats (Prompt 16)
    const notifAggregation = await Notification.aggregate([
      { $match: { event: eventObjectId, status: 'sent' } },
      {
        $group: {
          _id: null,
          totalSent: { $sum: 1 },
          totalRecipients: { $sum: '$stats.recipients' },
          totalRead: { $sum: '$stats.read' },
        },
      },
    ]);

    const notifStats = notifAggregation[0] || { totalSent: 0, totalRecipients: 0, totalRead: 0 };
    const notificationsCount = notifStats.totalSent;
    const notificationsReadRate = notifStats.totalRecipients > 0
      ? Math.round((notifStats.totalRead / notifStats.totalRecipients) * 1000) / 10
      : 0;

    res.json({
      success: true,
      data: {
        eventId,
        eventName: event.name,
        status: event.status,
        isCompleted: event.status === 'completed',
        registrations: {
          total: totalRegistrations,
          capacity,
          capacityUtilization,
          overTime: regOverTime.map((r) => ({ date: r._id, count: r.count })),
        },
        checkins: {
          total: totalCheckins,
          checkInRate,
          timeline: checkinTimeline.map((c) => ({
            hour: c.hour || c._id,
            count: c.count,
          })),
        },
        incidents: {
          total: totalIncidents,
          unresolvedCount,
          byType: incidentsByType,
          byPriority: incidentsByPriority,
          byStatus: incidentsByStatus,
          offlineSyncCount,
          offlineSyncShare,
          timing: {
            avgTimeToAssignMinutes: average(timeToAssignMinutes),
            medianTimeToAssignMinutes: Math.round(median(timeToAssignMinutes) * 10) / 10,
            avgTimeToArriveMinutes: average(timeToArriveMinutes),
            medianTimeToArriveMinutes: Math.round(median(timeToArriveMinutes) * 10) / 10,
            avgTimeToResolveMinutes: average(timeToResolveMinutes),
            medianTimeToResolveMinutes: Math.round(median(timeToResolveMinutes) * 10) / 10,
          },
        },
        busiestZones,
        volunteerWorkload,
        content: {
          announcementsCount,
          scheduleChangesCount,
        },
        packDownloads: {
          total: packDownloadsCount,
        },
        notifications: {
          sent: notificationsCount,
          totalRecipients: notifStats.totalRecipients,
          readCount: notifStats.totalRead,
          readRate: notificationsReadRate,
        },
        zoneStatusHistory,
      },
    });
  } catch (err) {
    console.error('Analytics aggregation error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
}
