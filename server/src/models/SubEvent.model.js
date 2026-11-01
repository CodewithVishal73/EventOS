import mongoose from 'mongoose';

const subEventSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      default: '',
      maxlength: 4000,
    },
    type: {
      type: String,
      enum: ['session', 'workshop', 'competition', 'talk', 'break', 'ceremony', 'other'],
      default: 'session',
    },
    startTime: {
      type: Date,
      required: true,
    },
    endTime: {
      type: Date,
      required: true,
    },
    venueName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 200,
    },
    place: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Place',
      default: null,
    },
    zone: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Zone',
      default: null,
    },
    coordinates: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    capacity: {
      type: Number,
      default: null,
    },
    registrationRequired: {
      type: Boolean,
      default: false,
    },
    registrationUrl: {
      type: String,
      default: '',
      trim: true,
    },
    rules: [{ type: String, trim: true, maxlength: 1000 }],
    contactIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Contact',
      },
    ],
    status: {
      type: String,
      enum: ['scheduled', 'rescheduled', 'cancelled', 'completed'],
      default: 'scheduled',
    },
    version: {
      type: Number,
      default: 1,
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

// Indexes
subEventSchema.index({ event: 1, startTime: 1 });
subEventSchema.index({ event: 1, order: 1 });

const SubEvent = mongoose.model('SubEvent', subEventSchema);
export default SubEvent;

