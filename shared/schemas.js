import { z } from 'zod';

/**
 * Request contracts shared by the Express and Hono routers. Both runtimes accept
 * exactly the same payloads because both validate with these schemas.
 */

/** Accounts may act for themselves, for someone they care for, or as a clinician. */
export const ROLES = ['patient', 'caregiver', 'clinician'];

/** Password policy: length plus at least one letter and one digit. */
export const passwordSchema = z
  .string()
  .min(10, 'Use at least 10 characters.')
  .max(200, 'Password is too long.')
  .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), 'Include at least one letter and one number.');

export const signupSchema = z.object({
  name: z.string().trim().min(2, 'Tell us your name.').max(60),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(200),
  password: passwordSchema,
  role: z.enum(ROLES).default('patient'),
  locale: z.string().trim().max(40).default('English'),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(200),
  password: z.string().min(1, 'Enter your password.').max(200),
});

export const onboardingSchema = z.object({
  role: z.enum(ROLES),
  locale: z.string().trim().min(2).max(40),
});

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordSchema,
});

/**
 * Input contract for POST /api/cases, shared by the Express and Hono routers so
 * the two runtimes cannot drift. Images travel as base64 and are never written
 * to disk or to the database.
 */
export const analyzeSchema = z.object({
  text: z
    .string()
    .trim()
    .min(20, 'Add at least a sentence or two — 20 characters minimum.')
    .max(20_000, 'Keep the note under 20,000 characters.'),
  title: z.string().trim().max(90).optional(),
  channel: z.enum(['text', 'voice', 'photo']).default('text'),
  locale: z.string().trim().max(40).default('English'),
  image: z
    .object({
      mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
      data: z.string().max(4_500_000),
    })
    .optional(),
});
