import { Module } from '@nestjs/common';
import { CLOCK, systemClock } from '../../common/clock/clock';
import { ConsultationsModule } from '../consultations/consultations.module';
import { PatientsModule } from '../patients/patients.module';
import { HomeController } from './home.controller';
import { HomeService } from './home.service';

@Module({
  imports: [PatientsModule, ConsultationsModule],
  controllers: [HomeController],
  providers: [HomeService, { provide: CLOCK, useValue: systemClock }],
})
export class HomeModule {}
