import mongoose from 'mongoose';

const packDownloadSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    userHash: {
      type: String,
      required: true,
      index: true,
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

packDownloadSchema.index({ event: 1, at: -1 });

const PackDownload = mongoose.model('PackDownload', packDownloadSchema);
export default PackDownload;

