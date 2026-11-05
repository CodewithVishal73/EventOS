import Incident from '../models/Incident.model.js';
import Registration from '../models/Registration.model.js';
import Volunteer from '../models/Volunteer.model.js';

/**
 * GET /api/me/incidents
 * Returns incidents reported by the logged-in user with sanitized public status view.
 * Excludes volunteer phone numbers unless shareVolunteerPhone is explicitly enabled.
 */
export const getMyIncidents = async (req, res) => {
  try {
    const { eventId, status } = req.query;
    const filter = { reportedBy: req.user._id };
    if (eventId) filter.event = eventId;
    if (status) filter.status = status;

    const incidents = await Incident.find(filter)
      .populate('event', 'name venue startDate endDate bannerUrl')
      .populate('zone', 'name status')
      .populate('assignedTo', 'name role phone')
      .sort({ createdAt: -1 });

    const sanitized = incidents.map((inc) => {
      const obj = inc.toObject();
      if (obj.assignedTo && !obj.shareVolunteerPhone) {
        if (typeof obj.assignedTo === 'object') {
          delete obj.assignedTo.phone;
          delete obj.assignedTo.email;
        }
      }
      return obj;
    });

    res.json({ success: true, data: sanitized });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/me/assignments
 * Returns incidents assigned to the logged-in volunteer/staff member.
 */
export const getMyAssignments = async (req, res) => {
  try {
    const { eventId, status, includeCompleted } = req.query;
    const volunteerDocs = await Volunteer.find({ user: req.user._id }).select('_id');
    const volIds = volunteerDocs.map((v) => v._id);

    const filter = {
      $or: [{ assignedTo: req.user._id }, { assignedTo: { $in: volIds } }],
    };
    if (eventId) filter.event = eventId;

    if (status) {
      filter.status = status;
    } else if (!includeCompleted || includeCompleted === 'false') {
      filter.status = { $nin: ['resolved', 'cancelled'] };
    }

    const assignments = await Incident.find(filter)
      .populate('event', 'name venue startDate endDate bannerUrl')
      .populate('reportedBy', 'name phone')
      .populate('zone', 'name status')
      .sort({ createdAt: -1 });

    res.json({ success: true, data: assignments });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/me/registrations
 * Returns user registrations for events.
 */
export const getMyRegistrations = async (req, res) => {
  try {
    const { status } = req.query;
    const filter = { user: req.user._id };
    if (status) {
      filter.status = status;
    } else {
      filter.status = { $in: ['registered', 'waitlisted', 'pending_approval'] };
    }

    const registrations = await Registration.find(filter)
      .populate({
        path: 'event',
        select: 'name tagline venue startDate endDate bannerUrl visibility college status packVersion',
        populate: { path: 'college', select: 'name slug' },
      })
      .sort({ createdAt: -1 });

    res.json({ success: true, data: registrations });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/me/events/:id/registration
 * Check user's registration status for a specific event.
 */
export const getMyEventRegistration = async (req, res) => {
  try {
    const registration = await Registration.findOne({
      event: req.params.id,
      user: req.user._id,
      status: { $in: ['registered', 'waitlisted', 'pending_approval'] },
    });

    res.json({ success: true, registration: registration || null });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

