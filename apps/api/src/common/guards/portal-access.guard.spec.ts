import {
  type ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthUser } from '@nutri/schemas';
import type { PortalGrant } from '../../modules/portal/patient-access.repository';
import type { PatientAccessService } from '../../modules/portal/patient-access.service';
import type { AuthenticatedRequest } from '../http/authenticated-request';
import { PortalAccessGuard } from './portal-access.guard';

const GRANT: PortalGrant = {
  accessId: '00000000-0000-4000-8000-000000000020',
  patientId: '00000000-0000-4000-8000-000000000010',
  clinicId: '00000000-0000-4000-8000-000000000001',
};
const USER = { id: '00000000-0000-4000-8000-000000000003' } as AuthUser;

function setup({
  requiresPortal = true,
  user = USER as AuthUser | null,
  grants = [GRANT],
} = {}) {
  const reflector = new Reflector();
  vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(requiresPortal);
  const patientAccessService = {
    listGrants: vi.fn().mockResolvedValue(grants),
  };
  const guard = new PortalAccessGuard(
    reflector,
    patientAccessService as unknown as PatientAccessService,
  );
  const request = { user: user ?? undefined } as AuthenticatedRequest;
  const context = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;

  return { guard, context, request, patientAccessService };
}

describe('PortalAccessGuard', () => {
  it('lets routes without @PortalAccess() through untouched', async () => {
    const { guard, context, request, patientAccessService } = setup({
      requiresPortal: false,
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(patientAccessService.listGrants).not.toHaveBeenCalled();
    expect(request.portalPatientIds).toBeUndefined();
    expect(request.portalGrants).toBeUndefined();
  });

  it('exposes the active grants of the user and their patients', async () => {
    const { guard, context, request, patientAccessService } = setup();

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(patientAccessService.listGrants).toHaveBeenCalledWith(USER.id);
    expect(request.portalGrants).toEqual([GRANT]);
    expect(request.portalPatientIds).toEqual([GRANT.patientId]);
  });

  it('rejects a user without active grants, e.g. after a revocation', async () => {
    const { guard, context, request } = setup({ grants: [] });

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(request.portalPatientIds).toBeUndefined();
    expect(request.portalGrants).toBeUndefined();
  });

  it('fails closed on a route that skipped the session check', async () => {
    const { guard, context, request } = setup({ user: null });

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(request.portalPatientIds).toBeUndefined();
  });
});
