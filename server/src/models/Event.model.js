import mongoose from 'mongoose';

const scheduleItemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    speaker: { type: String, default: '' },
    zone: { type: String, default: '' },
    venue: { type: String, default: '' },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    type: {
      type: String,
      enum: ['session', 'workshop', 'break', 'ceremony', 'other'],
      default: 'session',
    },
    version: { type: Number, default: 1 },
  },
  { _id: true }
);

const contactSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    role: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
  },
  { _id: false }
);

const venueSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    address: { type: String, default: '' },
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
    mapUrl: { type: String, default: '' },
  },
  { _id: false }
);

const eventSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    tagline: { type: String, default: '' },
    description: { type: String, default: '' },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    venue: {
      type: venueSchema,
      required: true,
      set: function (val) {
        if (typeof val === 'string') {
          return { name: val, address: '', lat: null, lng: null, mapUrl: '' };
        }
        return val;
      },
    },
    bannerUrl: { type: String, default: '' },
    college: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'College',
      default: null,
      index: true,
    },
    visibility: {
      type: String,
      enum: ['public', 'college', 'private'],
      default: 'public',
      index: true,
    },
    status: {
      type: String,
      enum: ['draft', 'published', 'live', 'completed', 'cancelled'],
      default: 'draft',
      index: true,
    },
    eventType: {
      type: String,
      enum: ['fest', 'concert', 'hackathon', 'workshop', 'conference', 'exhibition', 'sports', 'meetup', 'webinar', 'other'],
      default: 'fest',
    },
    tags: [{ type: String, trim: true }],
    isPaid: { type: Boolean, default: false },
    price: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: 'USD', uppercase: true, trim: true },
    organizer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    registration: {
      mode: {
        type: String,
        enum: ['internal', 'external', 'none'],
        default: 'internal',
      },
      isPaid: { type: Boolean, default: false },
      price: { type: Number, default: 0, min: 0 },
      currency: { type: String, default: 'USD', uppercase: true, trim: true },
      externalUrl: { type: String, default: '' },
      opensAt: { type: Date, default: null },
      closesAt: { type: Date, default: null },
      eligibility: { type: String, default: '' },
      maxAttendees: { type: Number, default: 1000 },
      waitlistEnabled: { type: Boolean, default: false },
      maxWaitlist: { type: Number, default: 100 },
      approvalRequired: { type: Boolean, default: false },
      cancellationAllowedUntil: { type: Date, default: null },
      questions: [
        {
          id: { type: String, required: true },
          label: { type: String, required: true },
          type: {
            type: String,
            enum: ['text', 'select', 'checkbox', 'textarea'],
            default: 'text',
          },
          required: { type: Boolean, default: false },
          options: [{ type: String }],
          maxLength: { type: Number, default: 500 },
        },
      ],
    },
    enabledSections: {
      schedule: { type: Boolean, default: true },
      map: { type: Boolean, default: true },
      rules: { type: Boolean, default: true },
      faqs: { type: Boolean, default: false },
      documents: { type: Boolean, default: false },
      contacts: { type: Boolean, default: true },
      announcements: { type: Boolean, default: true },
      incidents: { type: Boolean, default: true },
      volunteers: { type: Boolean, default: true },
    },
    schedule: [scheduleItemSchema],
    contacts: [contactSchema],
    rules: [{ type: String, trim: true }],
    map: {
      center: {
        lat: { type: Number, default: 28.545 },
        lng: { type: Number, default: 77.192 },
      },
      zoom: { type: Number, default: 17 },
      bounds: {
        north: { type: Number, default: null },
        south: { type: Number, default: null },
        east: { type: Number, default: null },
        west: { type: Number, default: null },
      },
      levels: [
        {
          key: { type: String, required: true },
          label: { type: String, required: true },
          order: { type: Number, default: 0 },
        },
      ],
      defaultLevel: { type: String, default: '0' },
    },
    maxAttendees: { type: Number, default: 1000 }, // legacy compatibility
    isPublic: { type: Boolean, default: true }, // legacy compatibility
    packVersion: { type: Number, default: 1 },
    // Deprecated embedded array; retained only for migration
    registrations: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual for backward-compatibility with string venue reading
eventSchema.virtual('venueName').get(function () {
  return this.venue?.name || '';
});

// Compound indexes
eventSchema.index({ visibility: 1, college: 1, status: 1, startDate: 1 });
eventSchema.index({ name: 'text', description: 'text', tags: 'text' });

const Event = mongoose.model('Event', eventSchema);
export default Event;
