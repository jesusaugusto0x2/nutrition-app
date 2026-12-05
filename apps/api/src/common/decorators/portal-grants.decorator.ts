import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { PortalGrant } from '../../modules/portal/patient-access.repository';
import type { AuthenticatedRequest } from '../http/authenticated-request';

/**
 * The current portal user's active grants, each with its patient's clinic, so
 * clinic-scoped services can be reused without trusting the client.
 */
export const PortalGrants = createParamDecorator(
  (_data: unknown, context: ExecutionContext): PortalGrant[] => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.portalGrants) {
      // Programming error: the route is missing @PortalAccess().
      throw new Error('@PortalGrants() requires @PortalAccess() on the route');
    }
    return request.portalGrants;
  },
);
