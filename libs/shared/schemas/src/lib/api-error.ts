import { z } from 'zod';

export const apiErrorCodeSchema = z.enum([
  'BAD_REQUEST',
  'VALIDATION_ERROR',
  'UNAUTHORIZED',
  /** Sign-in failed. Deliberately says nothing about which part was wrong. */
  'INVALID_CREDENTIALS',
  /** An emailed one-time token is unknown, expired or already used. */
  'INVALID_TOKEN',
  /** The password was correct but the email is not verified yet. */
  'EMAIL_NOT_VERIFIED',
  /** The new password is in the bundled list of compromised passwords. */
  'COMPROMISED_PASSWORD',
  /** Email sign-up, verification and password reset are turned off. */
  'EMAIL_AUTH_DISABLED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  /** The invited email already has access to this patient in the portal. */
  'ALREADY_HAS_ACCESS',
  /** The patient already has a pending portal invitation. */
  'INVITATION_PENDING',
  /** Rate limited; the `Retry-After` header says when to try again. */
  'TOO_MANY_REQUESTS',
  'INTERNAL_ERROR',
  'SERVICE_UNAVAILABLE',
  'HTTP_ERROR',
]);

export const apiErrorDetailSchema = z.object({
  /** Dot-separated path of the invalid field, e.g. `weightKg`. */
  path: z.string(),
  message: z.string(),
  code: z.string(),
});

/** Body of every error response returned by the API. */
export const apiErrorSchema = z.object({
  statusCode: z.number().int(),
  code: apiErrorCodeSchema,
  message: z.string(),
  details: z.array(apiErrorDetailSchema).optional(),
  path: z.string(),
  timestamp: z.iso.datetime(),
});

export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;
export type ApiErrorDetail = z.infer<typeof apiErrorDetailSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;
