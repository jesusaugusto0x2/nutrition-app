import { Module } from '@nestjs/common';
import { CLOCK, systemClock } from '../../common/clock/clock';
import { PatientsController } from './patients.controller';
import { PatientsRepository } from './patients.repository';
import { PatientsService } from './patients.service';

@Module({
  controllers: [PatientsController],
  providers: [
    PatientsRepository,
    PatientsService,
    { provide: CLOCK, useValue: systemClock },
  ],
  exports: [PatientsService],
})
export class PatientsModule {}
