import { Controller, Get, Param } from '@nestjs/common';
import type { AuthUser } from '@nutri/schemas';
import { ZodSerializerDto } from 'nestjs-zod';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PortalAccess } from '../../common/decorators/portal-access.decorator';
import { PortalGrants } from '../../common/decorators/portal-grants.decorator';
import type { PortalGrant } from './patient-access.repository';
import {
  PortalMeDto,
  PortalPatientParamsDto,
  PortalProgressDto,
} from './dto/portal.dto';
import { PortalService } from './portal.service';

/**
 * The read-only portal for patients and guardians. GET only: the portal never
 * changes clinical data. Responses are serialized with allowlist schemas.
 */
@PortalAccess()
@Controller('portal')
export class PortalController {
  constructor(private readonly portalService: PortalService) {}

  @Get('me')
  @ZodSerializerDto(PortalMeDto)
  me(@CurrentUser() user: AuthUser) {
    return this.portalService.getMe(user.id);
  }

  @Get('patients/:patientId/progress')
  @ZodSerializerDto(PortalProgressDto)
  progress(
    @PortalGrants() grants: PortalGrant[],
    @Param() { patientId }: PortalPatientParamsDto,
  ) {
    return this.portalService.getProgress(grants, patientId);
  }
}
