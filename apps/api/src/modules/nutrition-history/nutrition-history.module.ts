import { Module } from '@nestjs/common';
import { CLOCK, systemClock } from '../../common/clock/clock';
import { PatientsModule } from '../patients/patients.module';
import { NutritionHistoryController } from './nutrition-history.controller';
import { NutritionHistoryRepository } from './nutrition-history.repository';
import { NutritionHistoryService } from './nutrition-history.service';

/** One editable nutrition history per patient (§9.3, #87). */
@Module({
  imports: [PatientsModule],
  controllers: [NutritionHistoryController],
  providers: [
    NutritionHistoryRepository,
    NutritionHistoryService,
    { provide: CLOCK, useValue: systemClock },
  ],
  exports: [NutritionHistoryService],
})
export class NutritionHistoryModule {}
