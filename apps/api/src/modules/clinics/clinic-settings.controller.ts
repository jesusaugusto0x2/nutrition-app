import { Body, Controller, Patch } from '@nestjs/common';
import type { AuthUser } from '@nutri/schemas';
import { ZodSerializerDto } from 'nestjs-zod';
import { ClinicAccess } from '../../common/decorators/clinic-access.decorator';
import { CurrentClinic } from '../../common/decorators/current-clinic.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ClinicsService } from './clinics.service';
import {
  ClinicSettingsDto,
  UpdateClinicSettingsDto,
} from './dto/clinic-settings.dto';

/**
 * Settings of the clinic the request runs in. Only the time zone for now;
 * the web reads the current value from `GET /api/auth/me` memberships, and
 * the screen to change it is #142.
 */
@ClinicAccess()
@Controller('clinic/settings')
export class ClinicSettingsController {
  constructor(private readonly clinicsService: ClinicsService) {}

  /** Owner only (403 for nutritionists and assistants). */
  @Patch()
  @ZodSerializerDto(ClinicSettingsDto)
  update(
    @CurrentUser() user: AuthUser,
    @CurrentClinic() clinicId: string,
    @Body() body: UpdateClinicSettingsDto,
  ) {
    return this.clinicsService.updateSettings(user.id, clinicId, body);
  }
}
