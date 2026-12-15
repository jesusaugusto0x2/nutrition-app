import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthenticatedRequest } from '../http/authenticated-request';

/**
 * The IANA time zone of the clinic the current request operates on: the
 * zone of its «today» (docs/architecture.md, «Time zones and calendar
 * dates»).
 */
export const ClinicTimeZone = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.clinicTimeZone) {
      // Programming error: the route is missing @ClinicAccess().
      throw new Error(
        '@ClinicTimeZone() requires @ClinicAccess() on the route',
      );
    }
    return request.clinicTimeZone;
  },
);
