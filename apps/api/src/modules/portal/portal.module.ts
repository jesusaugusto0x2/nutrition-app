import { Module } from '@nestjs/common';
import { CLOCK, systemClock } from '../../common/clock/clock';
import { MailModule } from '../../mail/mail.module';
import { ClinicsModule } from '../clinics/clinics.module';
import { ConsultationsModule } from '../consultations/consultations.module';
import { PatientsModule } from '../patients/patients.module';
import { PatientAccessRepository } from './patient-access.repository';
import { PatientAccessService } from './patient-access.service';
import { PortalAccessController } from './portal-access.controller';
import { PortalInvitationsController } from './portal-invitations.controller';
import { PortalInvitationsRepository } from './portal-invitations.repository';
import { PortalInvitationsService } from './portal-invitations.service';
import { PortalController } from './portal.controller';
import { PortalService } from './portal.service';

/**
 * Read-only portal for patients and guardians (routes under /api/portal), and
 * the clinic side of portal grants (/api/clinic/patients/:id/portal-access)
 * and invitations (/api/clinic/patients/:id/portal-invitations; an accepted
 * invitation becomes a `patient_access` grant, #132). Clinical data is read
 * only through the clinical modules' exported services and leaves through
 * allowlist schemas. See docs/portal.md.
 */
@Module({
  imports: [ClinicsModule, MailModule, PatientsModule, ConsultationsModule],
  controllers: [
    PortalController,
    PortalAccessController,
    PortalInvitationsController,
  ],
  providers: [
    PatientAccessRepository,
    PatientAccessService,
    PortalService,
    PortalInvitationsRepository,
    PortalInvitationsService,
    { provide: CLOCK, useValue: systemClock },
  ],
  exports: [PatientAccessService, PortalInvitationsService],
})
export class PortalModule {}
