import {
  Body,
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
  CreatePortalInvitationDto,
  PendingPortalInvitationDto,
  PortalInvitationParamsDto,
  PortalInvitationsParamsDto,
  PortalInvitationWithLinkDto,
} from './dto/portal-invitation.dto';
import { PortalInvitationsService } from './portal-invitations.service';

/**
 * Portal invitations from the patient's profile (docs/portal.md). Any staff
 * member reads; owners and nutritionists create, resend and cancel (the
 * service checks the role).
 */
@ClinicAccess()
@Controller('clinic/patients/:patientId/portal-invitations')
export class PortalInvitationsController {
  constructor(private readonly invitations: PortalInvitationsService) {}

  @Get()
  @ZodSerializerDto(PendingPortalInvitationDto)
  getPending(
    @CurrentClinic() clinicId: string,
    @Param() { patientId }: PortalInvitationsParamsDto,
  ) {
    return this.invitations.getPending(clinicId, patientId);
  }

  @Post()
  @ZodSerializerDto(PortalInvitationWithLinkDto)
  create(
    @CurrentClinic() clinicId: string,
    @CurrentUser() user: AuthUser,
    @Param() { patientId }: PortalInvitationsParamsDto,
    @Body() body: CreatePortalInvitationDto,
  ) {
    return this.invitations.create(clinicId, patientId, user, body);
  }

  @Post(':invitationId/resend')
  @HttpCode(HttpStatus.OK)
  @ZodSerializerDto(PortalInvitationWithLinkDto)
  resend(
    @CurrentClinic() clinicId: string,
    @CurrentUser() user: AuthUser,
    @Param() { patientId, invitationId }: PortalInvitationParamsDto,
  ) {
    return this.invitations.resend(clinicId, patientId, invitationId, user);
  }

  @Post(':invitationId/cancel')
  @HttpCode(HttpStatus.NO_CONTENT)
  async cancel(
    @CurrentClinic() clinicId: string,
    @CurrentUser() user: AuthUser,
    @Param() { patientId, invitationId }: PortalInvitationParamsDto,
  ) {
    await this.invitations.cancel(clinicId, patientId, invitationId, user);
  }
}
