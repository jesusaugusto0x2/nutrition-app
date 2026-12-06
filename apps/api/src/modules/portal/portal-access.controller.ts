import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import type { AuthUser } from '@nutri/schemas';
import { ZodSerializerDto } from 'nestjs-zod';
import { ClinicAccess } from '../../common/decorators/clinic-access.decorator';
import { CurrentClinic } from '../../common/decorators/current-clinic.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  PortalAccessDto,
  PortalAccessParamsDto,
  PortalPatientParamsDto,
} from './dto/portal.dto';
import { PatientAccessService } from './patient-access.service';

/** Who can see a patient in the portal, from the patient's profile. */
@ClinicAccess()
@Controller('clinic/patients/:patientId/portal-access')
export class PortalAccessController {
  constructor(private readonly patientAccessService: PatientAccessService) {}

  @Get()
  @ZodSerializerDto([PortalAccessDto])
  list(
    @CurrentClinic() clinicId: string,
    @Param() { patientId }: PortalPatientParamsDto,
  ) {
    return this.patientAccessService.listForPatient(clinicId, patientId);
  }

  @Post(':accessId/revoke')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revoke(
    @CurrentClinic() clinicId: string,
    @CurrentUser() user: AuthUser,
    @Param() { patientId, accessId }: PortalAccessParamsDto,
  ) {
    await this.patientAccessService.revoke(
      clinicId,
      user.id,
      patientId,
      accessId,
    );
  }
}
