import { z } from 'zod';

const subEventBase = z.object({
  title: z.string({ required_error: 'Title is required' }).trim().min(1).max(200),
  description: z.string().trim().max(4000).optional(),
  type: z.enum(['session', 'workshop', 'competition', 'talk', 'break', 'ceremony', 'other']).optional(),
  startTime: z.string({ required_error: 'Start time is required' }).min(1),
  endTime: z.string({ required_error: 'End time is required' }).min(1),
  venueName: z.string().trim().max(200).optional(),
  zone: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid zone ID').nullable().optional(),
  place: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid place ID').nullable().optional(),
  coordinates: z
    .object({
      lat: z.number().nullable().optional(),
      lng: z.number().nullable().optional(),
    })
    .optional(),
  capacity: z.number().int().positive().nullable().optional(),
  registrationRequired: z.boolean().optional(),
  registrationUrl: z.string().trim().optional(),
  rules: z.array(z.string().trim().max(1000)).optional(),
  contactIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).optional(),
  status: z.enum(['scheduled', 'rescheduled', 'cancelled', 'completed']).optional(),
  order: z.number().int().optional(),
  allowOutOfRange: z.boolean().optional(),
});

export const subEventSchema = subEventBase;
export const subEventUpdateSchema = subEventBase.partial();

export const subEventReorderSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid sub-event ID'),
      order: z.number().int(),
    })
  ).min(1, 'At least one item required'),
});

const faqBase = z.object({
  question: z.string({ required_error: 'Question is required' }).trim().min(1).max(500),
  answer: z.string({ required_error: 'Answer is required' }).trim().min(1).max(4000),
  category: z.string().trim().max(100).optional(),
  order: z.number().int().optional(),
  published: z.boolean().optional(),
});

export const faqSchema = faqBase;
export const faqUpdateSchema = faqBase.partial();

const announcementBase = z.object({
  title: z.string({ required_error: 'Title is required' }).trim().min(1).max(200),
  body: z.string({ required_error: 'Body is required' }).trim().min(1).max(4000),
  kind: z.enum(['info', 'schedule-change', 'venue-change', 'cancellation', 'urgent']).optional(),
  relatedSubEvent: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
  expiresAt: z.string().nullable().optional(),
  pinned: z.boolean().optional(),
  published: z.boolean().optional(),
});

export const announcementSchema = announcementBase;
export const announcementUpdateSchema = announcementBase.partial();

const contactBase = z.object({
  name: z.string({ required_error: 'Name is required' }).trim().min(1).max(100),
  role: z.string().trim().max(100).optional(),
  committee: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(50).optional(),
  email: z.string().trim().email('Invalid email address').max(150).optional().or(z.literal('')),
  visibility: z.enum(['public', 'registered-only']).optional(),
  order: z.number().int().optional(),
});

export const contactSchema = contactBase;
export const contactUpdateSchema = contactBase.partial();

export const documentMetaSchema = z.object({
  title: z.string({ required_error: 'Title is required' }).trim().min(1).max(200),
  kind: z.enum(['brochure', 'rulebook', 'map', 'permission', 'other']).optional(),
  visibility: z.enum(['public', 'registered-only']).optional(),
});
