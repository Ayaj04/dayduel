import { z } from 'zod';
import { GOAL_CATEGORIES } from '../config';
export const emailSchema = z.string().trim().email('Enter a valid email address.');
export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.'),
});
export const authSchema = signInSchema.extend({
  password: z.string().min(8, 'Use at least 8 characters.'),
});
export const profileSchema = z.object({
  username: z
    .string()
    .regex(/^[a-z0-9_]{3,20}$/, 'Use 3–20 lowercase letters, numbers or underscores.'),
  display_name: z.string().trim().min(1, 'Add your name.').max(40),
});
export const activitySchema = z
  .object({
    name: z.string().trim().min(1, 'Name your goal.').max(60),
    category: z.enum(GOAL_CATEGORIES),
    unit: z.enum(['minutes', 'count', 'boolean']),
    direction: z.enum(['at_least', 'at_most']),
    daily_target: z.coerce.number().min(0).max(100000),
    points_weight: z.coerce.number().int().min(1).max(80),
  })
  .refine((a) => a.unit !== 'boolean' || a.daily_target === 1, {
    message: 'A yes/no goal must have a target of 1.',
    path: ['daily_target'],
  })
  .refine((a) => a.direction !== 'at_least' || a.daily_target > 0, {
    message: 'Set a target greater than zero for this goal.',
    path: ['daily_target'],
  });
export const logValueSchema = z.coerce
  .number()
  .finite()
  .positive('Enter a value greater than zero.')
  .max(100000, 'That value is too large.');
export function messageOf(error: unknown): string {
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? 'Check your input.';
  if (error && typeof error === 'object' && 'message' in error) return String(error.message);
  return 'Something went wrong. Please try again.';
}
