import { ForbiddenException, HttpException, HttpStatus } from '@nestjs/common';
import type { PortalInvitationClosedState } from '@nutri/schemas';

const CLOSED: Record<
  PortalInvitationClosedState,
  { status: HttpStatus; code: string; message: string }
> = {
  invalid: {
    status: HttpStatus.NOT_FOUND,
    code: 'INVITATION_INVALID',
    message: 'The invitation link is not valid',
  },
  expired: {
    status: HttpStatus.GONE,
    code: 'INVITATION_EXPIRED',
    message: 'The invitation link has expired',
  },
  used: {
    status: HttpStatus.CONFLICT,
    code: 'INVITATION_USED',
    message: 'The invitation has already been accepted',
  },
};

/**
 * The link no longer works. It says only what the public lookup already
 * says (the state), never anything about the invited email or its account.
 */
export class InvitationClosedError extends HttpException {
  constructor(readonly state: PortalInvitationClosedState) {
    const { status, code, message } = CLOSED[state];
    super({ code, message }, status);
    this.name = 'InvitationClosedError';
  }
}

/**
 * The account accepting is not the invited email's. Only reachable with a
 * session or a Google identity for some email, and it names neither.
 */
export class InvitationEmailMismatchError extends ForbiddenException {
  constructor() {
    super({
      code: 'INVITATION_EMAIL_MISMATCH',
      message: 'The invitation is for another email',
    });
    this.name = 'InvitationEmailMismatchError';
  }
}
