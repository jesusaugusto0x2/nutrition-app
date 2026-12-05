import { Module } from '@nestjs/common';
import { CLOCK, systemClock } from '../../common/clock/clock';
import { ClinicsModule } from '../clinics/clinics.module';
import { ConsultationsModule } from '../consultations/consultations.module';
import { PatientsModule } from '../patients/patients.module';
import { PatientAccessRepository } from './patient-access.repository';
import { PatientAccessService } from './patient-access.service';
import { PortalAccessController } from './portal-access.controller';
import { PortalController } from './portal.controller';
import { PortalService } from './portal.service';

/**
 * Read-only portal for patients and guardians (routes under /api/portal) and
 * the clinic side of portal grants (/api/clinic/patients/:id/portal-access).
 * Clinical data is read only through the clinical modules' exported services
 * and leaves through allowlist schemas. See docs/portal.md.
 */
@Module({
  imports: [ClinicsModule, PatientsModule, ConsultationsModule],
  controllers: [PortalController, PortalAccessController],
  providers: [
    PatientAccessRepository,
    PatientAccessService,
    PortalService,
    { provide: CLOCK, useValue: systemClock },
  ],
  exports: [PatientAccessService],
})
export class PortalModule {}
