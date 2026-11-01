import UserAgendaItem from '../models/UserAgendaItem.model.js';
import Event from '../models/Event.model.js';
import SubEvent from '../models/SubEvent.model.js';
import { canViewEvent } from '../services/eventAccess.service.js';

/**
 * GET /api/me/events/:id/agenda
 * Fetches the participant's saved personal agenda items for this event.
 * Visibility-checked via canViewEvent (404 for hidden events).
 */
export async function getAgenda(req, res) {
  try {
    const { id: eventId } = req.params;
    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const isAllowed = await canViewEvent(req.user, event);
    if (!isAllowed) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const items = await UserAgendaItem.find({ user: req.user._id, event: eventId })
      .populate({
        path: 'subEvent',
        populate: { path: 'place' },
      })
      .sort({ 'subEvent.startTime': 1 });

    // Filter out any dangling items where subEvent was deleted
    const validItems = items.filter((item) => item.subEvent != null);

    return res.status(200).json({
      success: true,
      data: validItems,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * POST /api/me/events/:id/agenda
 * Adds a sub-event to the user's personal itinerary (idempotent).
 */
export async function addAgendaItem(req, res) {
  try {
    const { id: eventId } = req.params;
    const { subEventId } = req.body;

    if (!subEventId) {
      return res.status(400).json({ success: false, message: 'subEventId is required' });
    }

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const isAllowed = await canViewEvent(req.user, event);
    if (!isAllowed) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const subEvent = await SubEvent.findOne({ _id: subEventId, event: eventId });
    if (!subEvent) {
      return res.status(404).json({ success: false, message: 'Session not found for this event' });
    }

    const item = await UserAgendaItem.findOneAndUpdate(
      { user: req.user._id, subEvent: subEventId },
      { $setOnInsert: { event: eventId, createdAt: new Date() } },
      { upsert: true, new: true }
    ).populate({
      path: 'subEvent',
      populate: { path: 'place' },
    });

    return res.status(200).json({
      success: true,
      data: item,
      message: 'Saved to personal agenda',
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * DELETE /api/me/events/:id/agenda/:subEventId
 * Removes a session from the user's personal itinerary.
 */
export async function removeAgendaItem(req, res) {
  try {
    const { id: eventId, subEventId } = req.params;

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const isAllowed = await canViewEvent(req.user, event);
    if (!isAllowed) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    await UserAgendaItem.findOneAndDelete({
      user: req.user._id,
      event: eventId,
      subEvent: subEventId,
    });

    return res.status(200).json({
      success: true,
      message: 'Removed from personal agenda',
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

