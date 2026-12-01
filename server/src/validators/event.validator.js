import { z } from 'zod';

export const venueInputSchema = z.union([
  z.string().trim().min(1, 'Venue name is required'),
  z.object({
    name: z.string().trim().min(1, 'Venue name is required'),
    address: z.string().trim().optional(),
    lat: z.number().nullable().optional(),
    lng: z.number().nullable().optional(),
    mapUrl: z.string().trim().optional(),
  }),
]);

export const scheduleItemInputSchema = z.object({
  title: z.string().trim().min(1, 'Schedule item title is required'),
  description: z.string().trim().optional(),
  speaker: z.string().trim().optional(),
  zone: z.string().trim().optional(),
  venue: z.string().trim().optional(),
  startTime: z.string().datetime({ offset: true }).or(z.string().min(1)),
  endTime: z.string().datetime({ offset: true }).or(z.string().min(1)),
  type: z.enum(['session', 'workshop', 'break', 'ceremony', 'other']).optional(),
});

export const contactInputSchema = z.object({
  name: z.string().trim().min(1, 'Contact name is required'),
  role: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  email: z.string().trim().email().optional(),
});

export const createEventSchema = z
  .object({
    name: z.string().trim().min(1, 'Event name is required'),
    tagline: z.string().trim().optional(),
    description: z.string().trim().optional(),
    startDate: z.string().min(1).optional().default(() => new Date(Date.now() + 7 * 86400000).toISOString()),
    endDate: z.string().min(1).optional().default(() => new Date(Date.now() + 7 * 86400000 + 14400000).toISOString()),
    venue: venueInputSchema.optional().default(() => ({ name: 'TBD' })),
    bannerUrl: z.string().trim().optional(),
    visibility: z.enum(['public', 'college', 'private']).optional(),
    eventType: z.enum(['fest', 'concert', 'hackathon', 'workshop', 'conference', 'exhibition', 'sports', 'meetup', 'webinar', 'other']).optional(),
    tags: z.array(z.string().trim()).optional(),
    rules: z.array(z.string().trim()).optional(),
    isPaid: z.boolean().optional(),
    price: z.number().min(0).optional(),
    currency: z.string().trim().optional(),
    status: z.enum(['draft', 'published', 'live', 'completed', 'cancelled']).optional(),
    registration: z
      .object({
        mode: z.enum(['internal', 'external', 'none']).optional(),
        isPaid: z.boolean().optional(),
        price: z.number().min(0).optional(),
        currency: z.string().trim().optional(),
        externalUrl: z.string().trim().optional(),
        opensAt: z.string().nullable().optional(),
        closesAt: z.string().nullable().optional(),
        eligibility: z.string().trim().optional(),
        maxAttendees: z.number().int().positive().optional(),
      })
      .optional(),
    enabledSections: z
      .object({
        schedule: z.boolean().optional(),
        map: z.boolean().optional(),
        rules: z.boolean().optional(),
        faqs: z.boolean().optional(),
        documents: z.boolean().optional(),
        contacts: z.boolean().optional(),
        announcements: z.boolean().optional(),
        incidents: z.boolean().optional(),
        volunteers: z.boolean().optional(),
      })
      .optional(),
    schedule: z.array(scheduleItemInputSchema).optional(),
    contacts: z.array(contactInputSchema).optional(),
    // Unprivileged fields to strip/ignore if client attempts mass assignment
    organizer: z.any().optional(),
    college: z.any().optional(),
    createdBy: z.any().optional(),
    packVersion: z.any().optional(),
    registrations: z.any().optional(),
    maxAttendees: z.number().optional(), // legacy top-level
    isPublic: z.boolean().optional(), // legacy top-level
  })
  .strip()
  .transform(({ organizer, college, createdBy, packVersion, registrations, ...rest }) => rest);

export const updateEventSchema = z
  .object({
    name: z.string().trim().min(1).optional(),
    tagline: z.string().trim().optional(),
    description: z.string().trim().optional(),
    startDate: z.string().min(1).optional(),
    endDate: z.string().min(1).optional(),
    venue: venueInputSchema.optional(),
    bannerUrl: z.string().trim().optional(),
    visibility: z.enum(['public', 'college', 'private']).optional(),
    eventType: z.enum(['fest', 'concert', 'hackathon', 'workshop', 'conference', 'exhibition', 'sports', 'meetup', 'webinar', 'other']).optional(),
    tags: z.array(z.string().trim()).optional(),
    rules: z.array(z.string().trim()).optional(),
    isPaid: z.boolean().optional(),
    price: z.number().min(0).optional(),
    currency: z.string().trim().optional(),
    status: z.enum(['draft', 'published', 'live', 'completed', 'cancelled']).optional(),
    registration: z
      .object({
        mode: z.enum(['internal', 'external', 'none']).optional(),
        isPaid: z.boolean().optional(),
        price: z.number().min(0).optional(),
        currency: z.string().trim().optional(),
        externalUrl: z.string().trim().optional(),
        opensAt: z.string().nullable().optional(),
        closesAt: z.string().nullable().optional(),
        eligibility: z.string().trim().optional(),
        maxAttendees: z.number().int().positive().optional(),
      })
      .optional(),
    enabledSections: z
      .object({
        schedule: z.boolean().optional(),
        map: z.boolean().optional(),
        rules: z.boolean().optional(),
        faqs: z.boolean().optional(),
        documents: z.boolean().optional(),
        contacts: z.boolean().optional(),
        announcements: z.boolean().optional(),
        incidents: z.boolean().optional(),
        volunteers: z.boolean().optional(),
      })
      .optional(),
    contacts: z.array(contactInputSchema).optional(),
    maxAttendees: z.number().optional(),
    map: z
      .object({
        center: z
          .object({
            lat: z.number().min(-90).max(90),
            lng: z.number().min(-180).max(180),
          })
          .optional(),
        zoom: z.number().optional(),
        bounds: z.any().optional(),
        levels: z.any().optional(),
        defaultLevel: z.any().optional(),
      })
      .optional(),
    // Unprivileged fields to strip
    organizer: z.any().optional(),
    college: z.any().optional(),
    createdBy: z.any().optional(),
    status: z.any().optional(),
    packVersion: z.any().optional(),
    registrations: z.any().optional(),
  })
  .strip()
  .transform(({ organizer, college, createdBy, status, packVersion, registrations, ...rest }) => rest);

export const zoneInputSchema = z
  .object({
    name: z.string({ required_error: 'Zone name is required' }).trim().min(1),
    description: z.string().trim().optional(),
    coordinates: z.array(z.any()).optional(),
    status: z.enum(['active', 'closed', 'congested']).optional(),
    event: z.any().optional(), // stripped; derived from route
  })
  .strip()
  .transform(({ event, ...rest }) => rest);

export const incidentCreateSchema = z
  .object({
    event: z.string({ required_error: 'Event ID is required' }).regex(/^[a-f\d]{24}$/i, 'Invalid event ID'),
    type: z.enum(['medical', 'crowd', 'access', 'infrastructure', 'lost-found', 'fire', 'security', 'technical', 'facility', 'other']).optional(),
    priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
    title: z.string({ required_error: 'Title is required' }).trim().min(1),
    description: z.string().trim().optional().nullable().transform((val) => val || ''),
    location: z.string().trim().optional().nullable().transform((val) => val || ''),
    zoneName: z.string().trim().optional().nullable().transform((val) => val || ''),
    zone: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((val) => (val && /^[a-f\d]{24}$/i.test(val) ? val : null)),
    coordinates: z
      .object({
        lat: z.number().nullable().optional(),
        lng: z.number().nullable().optional(),
      })
      .optional(),
    // Stripped fields
    status: z.any().optional(),
    timeline: z.any().optional(),
    reportedBy: z.any().optional(),
    assignedTo: z.any().optional(),
    resolvedAt: z.any().optional(),
    resolutionNote: z.any().optional(),
  })
  .strip()
  .transform(({ status, timeline, reportedBy, assignedTo, resolvedAt, resolutionNote, ...rest }) => rest);

export const incidentStatusSchema = z
  .object({
    status: z.enum(['reported', 'assigned', 'accepted', 'on-the-way', 'arrived', 'resolved', 'cancelled'], {
      required_error: 'Status is required',
    }),
    note: z.string().trim().optional(),
    reason: z.string().trim().optional(),
    overrideReason: z.string().trim().optional(),
  })
  .strip();

export const incidentAssignSchema = z
  .object({
    volunteerId: z
      .string()
      .regex(/^[a-f\d]{24}$/i, 'Invalid volunteer ID')
      .nullable()
      .optional(),
    note: z.string().trim().optional(),
    reason: z.string().trim().optional(),
    override: z.boolean().optional(),
    overrideReason: z.string().trim().optional(),
  })
  .strip();

