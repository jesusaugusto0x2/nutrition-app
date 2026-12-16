import {
  type ExecutionContext,
  HttpException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { signInSchema } from '@nutri/schemas';
import type { Request } from 'express';
import { ZodValidationException } from 'nestjs-zod';
import { FailedSignInService } from './rate-limit/failed-sign-in.service';

/**
 * Runs the Passport local strategy on `POST /api/auth/sign-in`.
 *
 * Guards run before pipes, so the body is validated here: a malformed body
 * gets the usual 400 `VALIDATION_ERROR`, and a password over the maximum
 * length is rejected before it is ever hashed.
 *
 * A failed sign-in also says how many attempts are left.
 */
@Injectable()
export class LocalAuthGuard extends AuthGuard('local') {
  constructor(private readonly failedSignIn: FailedSignInService) {
    super();
  }

  override async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const result = signInSchema.safeParse(request.body);
    if (!result.success) {
      throw new ZodValidationException(result.error);
    }
    // The strategy reads the normalized email from here.
    request.body = result.data;
    try {
      return (await super.canActivate(context)) as boolean;
    } catch (error) {
      if (!isInvalidCredentials(error)) {
        throw error;
      }
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: error.message,
        signInAttempts: await this.failedSignIn.attemptsLeft(request),
      });
    }
  }
}

function isInvalidCredentials(error: unknown): error is HttpException {
  if (!(error instanceof HttpException)) {
    return false;
  }
  const response = error.getResponse();
  return (
    typeof response === 'object' &&
    'code' in response &&
    response.code === 'INVALID_CREDENTIALS'
  );
}
