import mongoose from 'mongoose';

const contactSchema = new mongoose.Schema(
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
      maxlength: 100,
    },
    role: {
      type: String,
      default: '',
      trim: true,
      maxlength: 100,
    },
    committee: {
      type: String,
      default: '',
      trim: true,
      maxlength: 100,
    },
    phone: {
      type: String,
      default: '',
      trim: true,
      maxlength: 50,
    },
    email: {
      type: String,
      default: '',
      trim: true,
      lowercase: true,
      maxlength: 150,
    },
    visibility: {
      type: String,
      enum: ['public', 'registered-only'],
      default: 'public',
      index: true,
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

contactSchema.index({ event: 1, order: 1 });

const Contact = mongoose.model('Contact', contactSchema);
export default Contact;

