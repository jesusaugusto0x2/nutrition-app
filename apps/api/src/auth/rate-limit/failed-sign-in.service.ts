import { Injectable } from '@nestjs/common';
import {
  InjectThrottlerStorage,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import type { SignInAttempts } from '@nutri/schemas';
import type { Request } from 'express';
import { countersOf, type RateLimitCounter } from './rate-limit-counters';

/** Tells a failed sign-in how close it is to the rate limit. */
@Injectable()
export class FailedSignInService {
  constructor(
    @InjectThrottlerStorage() private readonly storage: ThrottlerStorage,
  ) {}

  /**
   * The attempts left in the counter closest to its limit, or `undefined`
   * when the request was not counted.
   *
   * A failure that used the last attempt starts the pause right away. The
   * library only starts it on the next request, and for its full length, so
   * until then no wait it reports would be true.
   */
  async attemptsLeft(request: Request): Promise<SignInAttempts | undefined> {
    const counters = countersOf(request);
    if (counters.length === 0) {
      return undefined;
    }

    const remaining = Math.min(...counters.map(left));
    const closest = counters.filter((counter) => left(counter) === remaining);
    const pauses = await Promise.all(
      closest.map((counter) =>
        remaining === 0
          ? this.startPause(counter)
          : Math.ceil(counter.blockDuration / 1000),
      ),
    );
    return { remaining, pauseSeconds: Math.max(1, ...pauses) };
  }

  /** One more hit goes over the limit. A pause already running is kept. */
  private async startPause(counter: RateLimitCounter): Promise<number> {
    const { key, ttl, limit, blockDuration, name } = counter;
    const { timeToBlockExpire } = await this.storage.increment(
      key,
      ttl,
      limit,
      blockDuration,
      name,
    );
    return timeToBlockExpire;
  }
}

function left({ limit, totalHits }: RateLimitCounter): number {
  return Math.max(0, limit - totalHits);
}
