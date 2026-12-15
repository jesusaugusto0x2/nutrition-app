import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ZodSerializerDto } from 'nestjs-zod';
import { ClinicAccess } from '../../common/decorators/clinic-access.decorator';
import { ClinicTimeZone } from '../../common/decorators/clinic-time-zone.decorator';
import { CurrentClinic } from '../../common/decorators/current-clinic.decorator';
import {
  NutritionHistoryDto,
  NutritionHistoryParamsDto,
  PatientNutritionHistoryDto,
  UpsertNutritionHistoryDto,
} from './dto/nutrition-history.dto';
import { NutritionHistoryService } from './nutrition-history.service';

@ClinicAccess()
@Controller('clinic/patients/:patientId/history')
export class NutritionHistoryController {
  constructor(private readonly service: NutritionHistoryService) {}

  /** The patient's history, or `{ history: null }` before the first save. */
  @Get()
  @ZodSerializerDto(PatientNutritionHistoryDto)
  get(
    @CurrentClinic() clinicId: string,
    @Param() { patientId }: NutritionHistoryParamsDto,
  ) {
    return this.service.getByPatient(clinicId, patientId);
  }

  /** Creates or replaces the whole history (200 either way). */
  @Put()
  @ZodSerializerDto(NutritionHistoryDto)
  upsert(
    @CurrentClinic() clinicId: string,
    @Param() { patientId }: NutritionHistoryParamsDto,
    @ClinicTimeZone() timeZone: string,
    @Body() body: UpsertNutritionHistoryDto,
  ) {
    return this.service.upsert(clinicId, patientId, body, timeZone);
  }
}
