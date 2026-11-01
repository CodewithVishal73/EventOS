import mongoose from 'mongoose';

export const PLACE_CATEGORIES = [
  'building',
  'venue',
  'washroom',
  'food',
  'first-aid',
  'help-desk',
  'registration-desk',
  'parking',
  'gate',
  'atm',
  'charging',
  'prayer-quiet-room',
  'accessible-entrance',
  'lift',
  'stairs',
  'other',
];

const placeSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    aliases: [{ type: String, trim: true }],
    category: {
      type: String,
      enum: PLACE_CATEGORIES,
      default: 'other',
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 2000,
    },
    location: {
      lat: {
        type: Number,
        required: true,
        min: -90,
        max: 90,
      },
      lng: {
        type: Number,
        required: true,
        min: -180,
        max: 180,
      },
    },
    level: {
      type: String,
      default: '0',
      trim: true,
    },
    parentPlace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Place',
      default: null,
    },
    nodeId: {
      type: String,
      default: null,
    },
    openingHours: {
      from: { type: String, default: '' },
      to: { type: String, default: '' },
      notes: { type: String, default: '' },
    },
    accessibility: {
      stepFree: { type: Boolean, default: false },
      accessibleWashroom: { type: Boolean, default: false },
      lift: { type: Boolean, default: false },
      ramp: { type: Boolean, default: false },
      notes: { type: String, default: '' },
    },
    status: {
      type: String,
      enum: ['open', 'closed', 'temporarily-closed'],
      default: 'open',
    },
    statusReason: {
      type: String,
      default: '',
      trim: true,
    },
    visibility: {
      type: String,
      enum: ['public', 'registered-only', 'staff-only'],
      default: 'public',
    },
    linkedZone: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Zone',
      default: null,
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

placeSchema.index({ event: 1, category: 1 });
placeSchema.index({ event: 1, level: 1 });
placeSchema.index({ name: 'text', aliases: 'text', description: 'text' });

const Place = mongoose.model('Place', placeSchema);
export default Place;

