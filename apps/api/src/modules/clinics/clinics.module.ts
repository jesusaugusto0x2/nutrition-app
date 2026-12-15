import { Module } from '@nestjs/common';
import { ClinicSettingsController } from './clinic-settings.controller';
import { ClinicsRepository } from './clinics.repository';
import { ClinicsService } from './clinics.service';
import { MembershipsRepository } from './memberships.repository';

@Module({
  controllers: [ClinicSettingsController],
  providers: [ClinicsRepository, ClinicsService, MembershipsRepository],
  exports: [ClinicsService],
})
export class ClinicsModule {}
