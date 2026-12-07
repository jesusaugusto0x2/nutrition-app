import {
  acceptedPortalInvitationSchema,
  acceptPortalInvitationWithPasswordSchema,
  portalInvitationLookupSchema,
} from '@nutri/schemas';
import { createZodDto } from 'nestjs-zod';

export class PortalInvitationLookupDto extends createZodDto(
  portalInvitationLookupSchema,
) {}

export class AcceptPortalInvitationWithPasswordDto extends createZodDto(
  acceptPortalInvitationWithPasswordSchema,
) {}

export class AcceptedPortalInvitationDto extends createZodDto(
  acceptedPortalInvitationSchema,
) {}
