import mongoose from 'mongoose';
import crypto from 'crypto';

const registrationSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['registered', 'cancelled', 'waitlisted', 'pending_approval', 'rejected'],
      default: 'registered',
      index: true,
    },
    ticketId: {
      type: String,
      required: true,
      default: () => crypto.randomBytes(16).toString('hex'),
      unique: true,
    },
    answers: [
      {
        questionId: { type: String, required: true },
        questionLabel: { type: String, default: '' },
        answer: { type: mongoose.Schema.Types.Mixed },
      },
    ],
    checkedInAt: {
      type: Date,
      default: null,
    },
    statusChangedAt: {
      type: Date,
      default: null,
    },
    statusChangedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    cancellationReason: {
      type: String,
      default: '',
    },
    paymentStatus: {
      type: String,
      enum: ['free', 'pending', 'completed', 'refunded', 'failed'],
      default: 'free',
      index: true,
    },
    paymentId: {
      type: String,
      default: null,
      index: true,
    },
    amountPaid: {
      type: Number,
      default: 0,
    },
    currency: {
      type: String,
      default: 'USD',
    },
    paymentMethod: {
      type: String,
      default: '',
    },
    paidAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// Unique compound index: one registration per user per event
registrationSchema.index({ event: 1, user: 1 }, { unique: true });
registrationSchema.index({ event: 1, status: 1 });

const Registration = mongoose.model('Registration', registrationSchema);
export default Registration;

