import { Injectable, NotFoundException } from '@nestjs/common';
import type { PortalMe, PortalProgress } from '@nutri/schemas';
import { ConsultationsService } from '../consultations/consultations.service';
import { PatientAccessService } from './patient-access.service';
import type { PortalGrant } from './patient-access.repository';
import { toPortalConsultation } from './portal.mapper';

/**
 * The read-only portal for patients and guardians. Clinical data comes only
 * through the clinical modules' exported services, scoped to the clinic of
 * the grant, and is mapped to the portal's allowlisted shapes.
 */
@Injectable()
export class PortalService {
  constructor(
    private readonly patientAccessService: PatientAccessService,
    private readonly consultationsService: ConsultationsService,
  ) {}

  async getMe(userId: string): Promise<PortalMe> {
    return {
      profiles: await this.patientAccessService.listProfiles(userId),
    };
  }

  /**
   * The consultations of one granted patient, newest first. A patient outside
   * the caller's active grants behaves like a missing one.
   */
  async getProgress(
    grants: PortalGrant[],
    patientId: string,
  ): Promise<PortalProgress> {
    const grant = grants.find((candidate) => candidate.patientId === patientId);
    if (!grant) {
      throw new NotFoundException('Patient not found');
    }

    const consultations = await this.consultationsService.listByPatient(
      grant.clinicId,
      patientId,
    );
    await this.patientAccessService.recordAccess(grant.accessId);

    return {
      patientId,
      consultations: consultations.map(toPortalConsultation),
    };
  }
}
