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
export const registerSchema = credentialsSchema.extend({ name: z.string().trim().min(2).max(60) });
