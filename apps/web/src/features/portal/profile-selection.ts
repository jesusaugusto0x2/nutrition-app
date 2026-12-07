import type { PortalProfile } from '@nutri/schemas';

/**
 * Key of the last profile the account opened on this device. Only the
 * patient id is stored, never a name or any clinical data; an id that is
 * not among the caller's profiles is ignored.
 */
export const LAST_PROFILE_KEY = 'nutri.portal.lastProfile';

/** What the portal opens for a request. */
export type ProfileSelection =
  | { kind: 'profile'; patientId: string }
  | { kind: 'choose' }
  | { kind: 'none' };

/**
 * Which profile a portal URL shows:
 * - the requested one, when it is the caller's;
 * - with a single profile, that one (a tampered id included);
 * - with several and no request, the last one used on this device;
 * - otherwise the chooser («¿A quién quieres ver?»), so a tampered or
 *   revoked id never lands silently on another record.
 */
export function selectProfile(
  profiles: readonly PortalProfile[],
  requestedId: string | undefined,
  rememberedId: string | null,
): ProfileSelection {
  const has = (id: string | null | undefined): id is string =>
    id != null && profiles.some((profile) => profile.patientId === id);

  if (profiles.length === 0) {
    return { kind: 'none' };
  }
  if (has(requestedId)) {
    return { kind: 'profile', patientId: requestedId };
  }
  if (profiles.length === 1) {
    return { kind: 'profile', patientId: profiles[0].patientId };
  }
  if (requestedId === undefined && has(rememberedId)) {
    return { kind: 'profile', patientId: rememberedId };
  }
  return { kind: 'choose' };
}

/** The last profile opened here, or `null` (also when storage is off). */
export function readRememberedProfile(): string | null {
  try {
    return window.localStorage.getItem(LAST_PROFILE_KEY);
  } catch {
    return null;
  }
}

export function rememberProfile(patientId: string): void {
  try {
    window.localStorage.setItem(LAST_PROFILE_KEY, patientId);
  } catch {
    // Storage off (private mode): the chooser simply shows up next time.
  }
}

/** On sign-out, so the next account on this device starts clean. */
export function forgetRememberedProfile(): void {
  try {
    window.localStorage.removeItem(LAST_PROFILE_KEY);
  } catch {
    // Nothing stored.
  }
}
