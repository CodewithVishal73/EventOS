import { z } from 'zod';

export const askAssistantSchema = z
  .object({
    question: z
      .string({ required_error: 'Question is required' })
      .trim()
      .min(3, 'Question must be at least 3 characters')
      .max(250, 'Question cannot exceed 250 characters'),
  })
  .strict('Unexpected fields in request body');

export const assistantFeedbackSchema = z
  .object({
    helpful: z.boolean({ required_error: 'helpful boolean is required' }),
  })
  .strict('Unexpected fields in request body');

