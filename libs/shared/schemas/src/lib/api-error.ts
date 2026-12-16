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
  /** The invitation link is unknown, cancelled or replaced by a resend. */
  'INVITATION_INVALID',
  /** The invitation link is past its seven days. */
  'INVITATION_EXPIRED',
  /** The invitation was already accepted. */
  'INVITATION_USED',
  /** The account accepting the invitation is not the invited email's. */
  'INVITATION_EMAIL_MISMATCH',
  /** The patient is archived: restore them first. */
  'PATIENT_ARCHIVED',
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

/**
 * How close a failed sign-in is to the rate limit. It counts requests, not
 * accounts, so it says nothing about whether the email has one.
 */
export const signInAttemptsSchema = z.object({
  /** Attempts left before sign-in pauses. */
  remaining: z.number().int().nonnegative(),
  /**
   * The pause in seconds: how long it will last while attempts remain, how
   * long is left of it once `remaining` is 0.
   */
  pauseSeconds: z.number().int().positive(),
});

/** Body of every error response returned by the API. */
export const apiErrorSchema = z.object({
  statusCode: z.number().int(),
  code: apiErrorCodeSchema,
  message: z.string(),
  details: z.array(apiErrorDetailSchema).optional(),
  /** Only with `INVALID_CREDENTIALS`. */
  signInAttempts: signInAttemptsSchema.optional(),
  path: z.string(),
  timestamp: z.iso.datetime(),
});

export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;
export type SignInAttempts = z.infer<typeof signInAttemptsSchema>;
export type ApiErrorDetail = z.infer<typeof apiErrorDetailSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;
