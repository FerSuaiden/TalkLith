import { z } from 'zod';
export const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z
    .string()
    .min(10)
    .max(72)
    .refine(
      (v) => new TextEncoder().encode(v).length <= 72,
      'Password must be at most 72 UTF-8 bytes.',
    ),
});
export const passwordSchema = z
  .string()
  .min(10)
  .max(72)
  .refine((v) => new TextEncoder().encode(v).length <= 72, 'Password must be at most 72 UTF-8 bytes.');
export const registerSchema = credentialsSchema.extend({
  name: z.string().trim().min(2).max(60),
  acceptTerms: z.literal(true, { message: 'Please accept the Terms and Privacy Notice to continue.' }),
  /** first-touch traffic source from the landing page (normalized again on the server) */
  source: z.string().max(200).optional(),
});
