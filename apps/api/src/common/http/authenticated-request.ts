import type { AuthUser } from '@nutri/schemas';
import type { Request } from 'express';
import type { PortalGrant } from '../../modules/portal/patient-access.repository';

/** Request after the guards resolved who is calling and what they can reach. */
export interface AuthenticatedRequest extends Request {
  /** Set by `SessionAuthGuard`; absent only on `@Public()` routes. */
  user?: AuthUser;
  /** Set by `ClinicAccessGuard` on `@ClinicAccess()` routes. */
  clinicId?: string;
  /** IANA zone of that clinic, set alongside `clinicId`. */
  clinicTimeZone?: string;
  /** Set by `PortalAccessGuard` on `@PortalAccess()` routes. */
  portalPatientIds?: string[];
  /** The same grants with their clinic, set alongside `portalPatientIds`. */
  portalGrants?: PortalGrant[];
}
