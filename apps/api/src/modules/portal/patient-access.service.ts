import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AuthPatientAccess,
  MembershipRole,
  PortalAccess,
  PortalProfile,
} from '@nutri/schemas';
import { CLOCK, type Clock } from '../../common/clock/clock';
import type { Transaction } from '../../database/transaction-runner';
import { ClinicsService } from '../clinics/clinics.service';
import { PatientsService } from '../patients/patients.service';
import { toPortalAccess } from './portal.mapper';
import {
  type NewGrant,
  PatientAccessRepository,
  type PortalGrant,
} from './patient-access.repository';

/** How often a profile's «último ingreso» is refreshed at most. */
export const LAST_ACCESS_REFRESH_MS = 60 * 60 * 1000;

/** Roles that may manage portal access (D9: not assistants). */
const PORTAL_MANAGER_ROLES: readonly MembershipRole[] = [
  'owner',
  'nutritionist',
];

/**
 * Portal grants: who can see which patient in the portal. A grant counts only
 * while it is not revoked and its patient is not soft-deleted.
 */
@Injectable()
export class PatientAccessService {
  constructor(
    private readonly patientAccessRepository: PatientAccessRepository,
    // Cross-module access goes through exported services only.
    private readonly patientsService: PatientsService,
    private readonly clinicsService: ClinicsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** The user's active grants with their clinic; empty for anyone else. */
  listGrants(userId: string): Promise<PortalGrant[]> {
    return this.patientAccessRepository.findGrantsByUser(userId);
  }

  /** The patients the user can see, with the names the web app shows. */
  listForUser(userId: string, tx?: Transaction): Promise<AuthPatientAccess[]> {
    return this.patientAccessRepository.findAllByUser(userId, tx);
  }

  /** Whether the user ever had a grant, even one revoked since. */
  hadAnyGrant(userId: string): Promise<boolean> {
    return this.patientAccessRepository.hasAnyGrant(userId);
  }

  /** The user's portal profiles: one per active grant, oldest first. */
  listProfiles(userId: string): Promise<PortalProfile[]> {
    return this.patientAccessRepository.findProfilesByUser(userId);
  }

  /**
   * Grants access from an accepted invitation, inside the acceptance
   * transaction. Reactivates a revoked grant; leaves an active one as is.
   */
  grant(grant: NewGrant, now: Date, tx: Transaction): Promise<void> {
    return this.patientAccessRepository.grant(grant, now, tx);
  }

  /** Records that the grantee opened the profile («último ingreso»). */
  recordAccess(accessId: string): Promise<void> {
    const now = this.clock.now();
    return this.patientAccessRepository.touchLastAccessed(
      accessId,
      now,
      new Date(now.getTime() - LAST_ACCESS_REFRESH_MS),
    );
  }

  /** The patient's active grants as the clinic sees them. */
  async listForPatient(
    clinicId: string,
    patientId: string,
  ): Promise<PortalAccess[]> {
    await this.patientsService.assertExists(clinicId, patientId);
    const rows = await this.patientAccessRepository.findActiveByPatient(
      clinicId,
      patientId,
    );
    return rows.map(toPortalAccess);
  }

  /**
   * Revokes a grant of the clinic's patient: from now on the grantee no
   * longer sees that patient. Owners and nutritionists only.
   */
  async revoke(
    clinicId: string,
    userId: string,
    patientId: string,
    accessId: string,
  ): Promise<void> {
    const role = await this.clinicsService.findRoleInClinic(userId, clinicId);
    if (!role || !PORTAL_MANAGER_ROLES.includes(role)) {
      throw new ForbiddenException();
    }
    await this.patientsService.assertExists(clinicId, patientId);
    const revoked = await this.patientAccessRepository.revoke(
      clinicId,
      patientId,
      accessId,
      this.clock.now(),
    );
    if (!revoked) {
      throw accessNotFound();
    }
  }
}

// Same response whether the grant does not exist, is already revoked or
// belongs to another clinic or patient, so ids cannot be probed.
function accessNotFound(): NotFoundException {
  return new NotFoundException('Portal access not found');
}
