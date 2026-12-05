import {
  createPortalInvitationSchema,
  idSchema,
  pendingPortalInvitationSchema,
  portalInvitationWithLinkSchema,
} from '@nutri/schemas';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export class CreatePortalInvitationDto extends createZodDto(
  createPortalInvitationSchema,
) {}

export class PortalInvitationWithLinkDto extends createZodDto(
  portalInvitationWithLinkSchema,
) {}

export class PendingPortalInvitationDto extends createZodDto(
  pendingPortalInvitationSchema,
) {}

export class PortalInvitationsParamsDto extends createZodDto(
  z.object({ patientId: idSchema }),
) {}

export class PortalInvitationParamsDto extends createZodDto(
  z.object({ patientId: idSchema, invitationId: idSchema }),
) {}
