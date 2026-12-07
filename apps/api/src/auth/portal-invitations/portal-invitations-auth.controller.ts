import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import type {
  AcceptedPortalInvitation,
  AuthUser,
  PortalInvitationLookup,
} from '@nutri/schemas';
import { ZodSerializerDto } from 'nestjs-zod';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import {
  AcceptedPortalInvitationDto,
  AcceptPortalInvitationWithPasswordDto,
  PortalInvitationLookupDto,
} from '../dto/portal-invitation.dto';
import { EmailAuthEnabledGuard } from '../email-auth-enabled.guard';
import { AuthThrottlerGuard } from '../rate-limit/auth-throttler.guard';
import {
  PORTAL_INVITATION_ACCEPT_RATE_LIMITS,
  PORTAL_INVITATION_LOOKUP_RATE_LIMITS,
  RateLimit,
} from '../rate-limit/rate-limit';
import { PortalInvitationAcceptanceService } from './portal-invitation-acceptance.service';

/**
 * The invitee's side of a portal invitation (#132). Under /api/auth, not
 * /api/portal: like signing in, it comes before any portal access, and the
 * invitee may have no account yet. The link's token is the credential; a
 * closed link answers with its state only (404 invalid, 410 expired, 409
 * used), never with anything about the invited email's account.
 */
@Controller('auth/portal-invitations')
export class PortalInvitationsAuthController {
  constructor(private readonly acceptance: PortalInvitationAcceptanceService) {}

  /**
   * What the invitation page shows. Public: the invitee opens the link before
   * signing in, often before having an account. Read-only, so link previews
   * (WhatsApp, email clients) that fetch it change nothing.
   */
  @Public()
  @Get(':token')
  @RateLimit(PORTAL_INVITATION_LOOKUP_RATE_LIMITS)
  @UseGuards(AuthThrottlerGuard)
  @ZodSerializerDto(PortalInvitationLookupDto)
  lookup(@Param('token') token: string): Promise<PortalInvitationLookup> {
    return this.acceptance.lookup(token);
  }

  /**
   * Always 202 with no body for a pending link, whether or not the invited
   * email has an account; the verification email (or the existing-account
   * notice) goes out in the background. No session: the user signs in when
   * they verify the email. Public because the invitee has no account yet;
   * gated by `EMAIL_AUTH_ENABLED` like every email-auth write.
   */
  @Public()
  @Post(':token/accept-with-password')
  @HttpCode(HttpStatus.ACCEPTED)
  @RateLimit(PORTAL_INVITATION_ACCEPT_RATE_LIMITS)
  @UseGuards(EmailAuthEnabledGuard, AuthThrottlerGuard)
  acceptWithPassword(
    @Param('token') token: string,
    @Body() body: AcceptPortalInvitationWithPasswordDto,
  ): Promise<void> {
    return this.acceptance.requestAcceptWithPassword(token, body);
  }

  /**
   * Adds the invitation's profile to the signed-in account. Needs a session
   * (not public) whose email is the invited one: 403
   * `INVITATION_EMAIL_MISMATCH` otherwise, and nothing changes.
   */
  @Post(':token/accept')
  @HttpCode(HttpStatus.OK)
  @RateLimit(PORTAL_INVITATION_ACCEPT_RATE_LIMITS)
  @UseGuards(AuthThrottlerGuard)
  @ZodSerializerDto(AcceptedPortalInvitationDto)
  accept(
    @Param('token') token: string,
    @CurrentUser() user: AuthUser,
  ): Promise<AcceptedPortalInvitation> {
    return this.acceptance.acceptSignedIn(token, user);
  }
}
