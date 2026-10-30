import { z } from 'zod';

// Helper middleware to validate req.body with a Zod schema
export const validateBody = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    const issues = result.error?.issues || result.error?.errors || [];
    const errorDetails = issues.map((e) => ({
      path: Array.isArray(e.path) ? e.path.join('.') : String(e.path || ''),
      message: e.message,
    }));
    return res.status(400).json({
      success: false,
      message: errorDetails[0]?.message || 'Validation error',
      errors: errorDetails,
    });
  }
  // Replace req.body with the stripped/parsed clean object
  req.body = result.data;
  next();
};

export const registerSchema = z
  .object({
    name: z.string({ required_error: 'Name is required' }).trim().min(1, 'Name cannot be empty').max(100),
    email: z.string({ required_error: 'Email is required' }).trim().toLowerCase().email('Invalid email address'),
    password: z.string({ required_error: 'Password is required' }).min(8, 'Password must be at least 8 characters'),
    phone: z.string().trim().optional(),
    role: z.any().optional(),
    college: z.any().optional(),
  })
  .strip()
  .transform(({ role, college, ...rest }) => rest);

export const loginSchema = z
  .object({
    email: z.string({ required_error: 'Email is required' }).trim().toLowerCase().email('Invalid email address'),
    password: z.string({ required_error: 'Password is required' }).min(1, 'Password cannot be empty'),
  })
  .strict('Unexpected fields in request body');

export const verifyEmailSchema = z
  .object({
    token: z.string({ required_error: 'Verification token is required' }).min(1, 'Token cannot be empty'),
  })
  .strict('Unexpected fields in request body');

export const resendVerificationSchema = z
  .object({
    email: z.string({ required_error: 'Email is required' }).trim().toLowerCase().email('Invalid email address'),
  })
  .strict('Unexpected fields in request body');

export const updateMeSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    phone: z.string().trim().optional(),
  })
  .strict('Unexpected fields in request body');

export const acceptInviteSchema = z
  .object({
    token: z.string({ required_error: 'Invite token is required' }).min(1, 'Token cannot be empty'),
    name: z.string({ required_error: 'Name is required' }).trim().min(1).max(100),
    password: z.string({ required_error: 'Password is required' }).min(8, 'Password must be at least 8 characters'),
  })
  .strict('Unexpected fields in request body');

export const createCollegeSchema = z
  .object({
    name: z.string({ required_error: 'College name is required' }).trim().min(1),
    slug: z.string({ required_error: 'College slug is required' }).trim().toLowerCase().min(1),
    emailDomains: z.array(z.string().trim().toLowerCase()).min(1, 'At least one email domain is required'),
    allowSubdomains: z.boolean().optional(),
    status: z.enum(['active', 'disabled']).optional(),
  })
  .strict('Unexpected fields in request body');

export const updateCollegeSchema = z
  .object({
    name: z.string().trim().min(1).optional(),
    emailDomains: z.array(z.string().trim().toLowerCase()).min(1).optional(),
    allowSubdomains: z.boolean().optional(),
    status: z.enum(['active', 'disabled']).optional(),
  })
  .strict('Unexpected fields in request body');

export const createOrganizerInviteSchema = z
  .object({
    email: z.string({ required_error: 'Email is required' }).trim().toLowerCase().email(),
    college: z.string({ required_error: 'College ID is required' }).regex(/^[a-f\d]{24}$/i, 'Invalid college ID'),
    event: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid event ID').nullable().optional(),
    eventRole: z.enum(['owner', 'editor', 'ops', 'viewer']).optional(),
  })
  .strict('Unexpected fields in request body');

