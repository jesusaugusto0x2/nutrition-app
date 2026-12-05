import { Module } from '@nestjs/common';
import { CLOCK, systemClock } from '../../common/clock/clock';
import { MailModule } from '../../mail/mail.module';
import { ClinicsModule } from '../clinics/clinics.module';
import { PatientsModule } from '../patients/patients.module';
import { PatientAccessRepository } from './patient-access.repository';
import { PatientAccessService } from './patient-access.service';
import { PortalInvitationsController } from './portal-invitations.controller';
import { PortalInvitationsRepository } from './portal-invitations.repository';
import { PortalInvitationsService } from './portal-invitations.service';

// TODO(portal): Read-only portal for patients and guardians: only the access
// check exists so far (see `@PortalAccess()`). Routes go under /api/portal,
// are read-only and must expose only shareable fields, through the exported
// services of the clinical modules. Pending the Portal epic.
//
// Portal invitations (clinic side, #91) live here: an accepted invitation
// becomes a `patient_access` grant (#132). See docs/portal.md.
@Module({
  imports: [ClinicsModule, MailModule, PatientsModule],
  controllers: [PortalInvitationsController],
  providers: [
    PatientAccessRepository,
    PatientAccessService,
    PortalInvitationsRepository,
    PortalInvitationsService,
    { provide: CLOCK, useValue: systemClock },
  ],
  exports: [PatientAccessService],
})
export class PortalModule {}
