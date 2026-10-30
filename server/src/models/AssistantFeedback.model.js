import mongoose from 'mongoose';

const assistantFeedbackSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    helpful: {
      type: Boolean,
      required: true,
    },
    at: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

assistantFeedbackSchema.index({ event: 1, at: -1 });

export default mongoose.models.AssistantFeedback || mongoose.model('AssistantFeedback', assistantFeedbackSchema);

