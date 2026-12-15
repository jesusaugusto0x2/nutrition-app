import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ZodSerializerDto } from 'nestjs-zod';
import { ClinicAccess } from '../../common/decorators/clinic-access.decorator';
import { ClinicTimeZone } from '../../common/decorators/clinic-time-zone.decorator';
import { CurrentClinic } from '../../common/decorators/current-clinic.decorator';
import {
  CreatePatientDto,
  PatientDto,
  PatientListItemDto,
  PatientListQueryDto,
  PatientParamsDto,
  UpdatePatientDto,
} from './dto/patient.dto';
import { PatientsService } from './patients.service';

@ClinicAccess()
@Controller('clinic/patients')
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  @Get()
  @ZodSerializerDto([PatientListItemDto])
  list(@CurrentClinic() clinicId: string, @Query() query: PatientListQueryDto) {
    return this.patientsService.list(clinicId, query);
  }

  @Get(':patientId')
  @ZodSerializerDto(PatientDto)
  getById(
    @CurrentClinic() clinicId: string,
    @Param() { patientId }: PatientParamsDto,
  ) {
    return this.patientsService.getById(clinicId, patientId);
  }

  /**
   * The web calls this when a profile opens. A POST, not a side effect of
   * the GET above: safe methods never change state (CsrfGuard), and the
   * router prefetches the GET on hover, which is not a visit.
   */
  @Post(':patientId/views')
  @HttpCode(HttpStatus.NO_CONTENT)
  async recordView(
    @CurrentClinic() clinicId: string,
    @Param() { patientId }: PatientParamsDto,
  ) {
    await this.patientsService.recordView(clinicId, patientId);
  }

  @Post()
  @ZodSerializerDto(PatientDto)
  create(
    @CurrentClinic() clinicId: string,
    @ClinicTimeZone() timeZone: string,
    @Body() body: CreatePatientDto,
  ) {
    return this.patientsService.create(clinicId, body, timeZone);
  }

  @Patch(':patientId')
  @ZodSerializerDto(PatientDto)
  update(
    @CurrentClinic() clinicId: string,
    @ClinicTimeZone() timeZone: string,
    @Param() { patientId }: PatientParamsDto,
    @Body() body: UpdatePatientDto,
  ) {
    return this.patientsService.update(clinicId, patientId, body, timeZone);
  }
}
