import type { Request } from 'express';

/** One rate-limit counter after `AuthThrottlerGuard` counted a request. */
export interface RateLimitCounter {
  name: string;
  /** Key of the counter in the throttler storage. */
  key: string;
  limit: number;
  /** Milliseconds, like `blockDuration`. */
  ttl: number;
  blockDuration: number;
  totalHits: number;
}

// Not a property of the request, so nothing that prints one can show it.
const countersByRequest = new WeakMap<Request, RateLimitCounter[]>();

export function recordCounter(
  request: Request,
  counter: RateLimitCounter,
): void {
  countersByRequest.set(request, [...countersOf(request), counter]);
}

/** Empty for a route without `AuthThrottlerGuard`. */
export function countersOf(request: Request): RateLimitCounter[] {
  return countersByRequest.get(request) ?? [];
}
