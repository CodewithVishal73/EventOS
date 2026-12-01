import mongoose from 'mongoose';

const emailVerificationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    purpose: { type: String, enum: ['verification', 'password_reset'], default: 'verification', required: true },
    tokenHash: {
      type: String,
      required: true,
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
      index: { expires: '7d' }, // clean up old records after 7 days
    },
    usedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

const EmailVerification = mongoose.model('EmailVerification', emailVerificationSchema);
export default EmailVerification;

