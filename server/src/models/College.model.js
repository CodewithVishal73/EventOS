import mongoose from 'mongoose';

const collegeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    emailDomains: {
      type: [String],
      required: true,
      set: (domains) => (Array.isArray(domains) ? domains.map((d) => d.toLowerCase().trim()) : []),
      validate: {
        validator: async function (domains) {
          if (!domains || domains.length === 0) return false;
          // Ensure no duplicates within array
          const uniqueDomains = new Set(domains);
          if (uniqueDomains.size !== domains.length) return false;
          // Ensure a domain may belong to only one college
          const existing = await mongoose.models.College.findOne({
            _id: { $ne: this._id },
            emailDomains: { $in: domains },
          });
          return !existing;
        },
        message: 'One or more email domains already belong to another college or are duplicated.',
      },
    },
    allowSubdomains: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ['active', 'disabled', 'pending'],
      default: 'active',
    },
    isVerified: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

collegeSchema.index({ emailDomains: 1 });

const College = mongoose.model('College', collegeSchema);
export default College;

