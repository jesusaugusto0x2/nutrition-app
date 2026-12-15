import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AuthMembership,
  ClinicSettings,
  MembershipRole,
  UpdateClinicSettingsInput,
} from '@nutri/schemas';
import type { Transaction } from '../../database/transaction-runner';
import { ClinicsRepository } from './clinics.repository';
import {
  MembershipsRepository,
  type UserClinic,
} from './memberships.repository';

export type { UserClinic } from './memberships.repository';

export interface NewClinic {
  name: string;
  ownerId: string;
  /** IANA zone (already validated); omitted, the default zone. */
  timeZone?: string;
}

@Injectable()
export class ClinicsService {
  constructor(
    private readonly clinicsRepository: ClinicsRepository,
    private readonly membershipsRepository: MembershipsRepository,
  ) {}

  /**
   * Creates a clinic and its `owner` membership. Two writes, so `tx` is
   * required: a clinic must never exist without its owner.
   */
  async createWithOwner(
    { name, ownerId, timeZone }: NewClinic,
    tx: Transaction,
  ): Promise<void> {
    const clinicId = await this.clinicsRepository.create(
      { name, timeZone },
      tx,
    );
    await this.membershipsRepository.create(
      { userId: ownerId, clinicId, role: 'owner' },
      tx,
    );
  }

  /**
   * The clinic the user works in, with its time zone, or `null` without a
   * membership.
   *
   * TODO(auth): the MVP has one membership per user, so the oldest one wins.
   * Letting a user with several clinics pick one is out of scope for #12; it
   * needs a clinic selector in the web app and the choice on each request.
   */
  findClinicForUser(userId: string): Promise<UserClinic | null> {
    return this.membershipsRepository.findFirstClinicByUser(userId);
  }

  /** The user's role in the clinic, or `null` without a membership there. */
  findRoleInClinic(
    userId: string,
    clinicId: string,
  ): Promise<MembershipRole | null> {
    return this.membershipsRepository.findRole(userId, clinicId);
  }

  /** The clinics the user works in; empty for anyone else. */
  listMembershipsForUser(
    userId: string,
    tx?: Transaction,
  ): Promise<AuthMembership[]> {
    return this.membershipsRepository.findAllByUser(userId, tx);
  }

  /**
   * Changes the clinic's settings (only its time zone for now). Only the
   * owner may: the zone decides every «today» of the clinic.
   */
  async updateSettings(
    userId: string,
    clinicId: string,
    input: UpdateClinicSettingsInput,
  ): Promise<ClinicSettings> {
    const role = await this.findRoleInClinic(userId, clinicId);
    if (role !== 'owner') {
      throw new ForbiddenException();
    }
    const updated = await this.clinicsRepository.updateTimeZone(
      clinicId,
      input.timeZone,
    );
    if (!updated) {
      // Only reachable if the clinic disappeared after the guard ran.
      throw new NotFoundException('Clinic not found');
    }
    return updated;
  }
}
