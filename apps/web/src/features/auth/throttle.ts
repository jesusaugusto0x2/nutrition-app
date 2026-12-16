import { ApiClientError } from '@/lib/api-client';

/** When a rate-limited request may be tried again. */
export interface Throttle {
  /** Epoch milliseconds; `null` without a `Retry-After` header. */
  retryAt: number | null;
  /** Whole minutes to wait, rounded up; `null` without the header. */
  minutes: number | null;
}

/** The wait a 429 asks for, or `null` for any other error. */
export function readThrottle(error: unknown): Throttle | null {
  if (!(error instanceof ApiClientError) || error.status !== 429) {
    return null;
  }
  return throttleFor(error.retryAfterSeconds);
}

/**
 * The end of a wait on this device's clock. The API sends how long to wait,
 * never a time, so a device with the wrong time still counts down right.
 */
export function throttleFor(seconds: number | null): Throttle {
  return {
    retryAt: seconds === null ? null : Date.now() + seconds * 1000,
    minutes: seconds === null ? null : toMinutes(seconds),
  };
}

/** Whole minutes, rounded up: never promises a shorter wait. */
export function toMinutes(seconds: number): number {
  return Math.ceil(seconds / 60);
}
