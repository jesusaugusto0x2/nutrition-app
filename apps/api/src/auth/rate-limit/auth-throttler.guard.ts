import {
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import {
  ThrottlerGuard,
  type ThrottlerLimitDetail,
  type ThrottlerRequest,
} from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { recordCounter } from './rate-limit-counters';

/**
 * `ThrottlerGuard` for authentication routes (see `RateLimit`). Not global:
 * clinic routes are not throttled.
 *
 * On a 429 it sets a single standard `Retry-After` header (the library
 * would name it `Retry-After-<throttler>`) and throws an `HttpException`
 * that `AllExceptionsFilter` turns into a `TOO_MANY_REQUESTS` error.
 */
@Injectable()
export class AuthThrottlerGuard extends ThrottlerGuard {
  /**
   * The library's version without the options this app does not use
   * (`X-RateLimit-*` headers, ignored user agents). It also keeps each count
   * with the request, which the library does not expose.
   */
  protected override async handleRequest({
    context,
    limit,
    ttl,
    blockDuration,
    throttler,
    getTracker,
    generateKey,
  }: ThrottlerRequest): Promise<boolean> {
    const name = throttler.name ?? 'default';
    const request = context.switchToHttp().getRequest<Request>();
    const tracker = await getTracker(request, context);
    const key = generateKey(context, tracker, name);
    const record = await this.storageService.increment(
      key,
      ttl,
      limit,
      blockDuration,
      name,
    );
    if (record.isBlocked) {
      await this.throwThrottlingException(context, {
        limit,
        ttl,
        key,
        tracker,
        ...record,
      });
    }
    recordCounter(request, {
      name,
      key,
      limit,
      ttl,
      blockDuration,
      totalHits: record.totalHits,
    });
    return true;
  }

  protected override throwThrottlingException(
    context: ExecutionContext,
    { timeToBlockExpire }: ThrottlerLimitDetail,
  ): Promise<void> {
    const response = context.switchToHttp().getResponse<Response>();
    response.setHeader('Retry-After', String(Math.max(1, timeToBlockExpire)));
    throw new HttpException(
      { code: 'TOO_MANY_REQUESTS', message: 'Too many requests' },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
