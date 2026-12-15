import type { PortalProfile } from '@nutri/schemas';
import {
  forgetRememberedProfile,
  LAST_PROFILE_KEY,
  readRememberedProfile,
  rememberProfile,
  selectProfile,
} from './profile-selection';

const profile = (patientId: string): PortalProfile => ({
  patientId,
  firstName: 'Laura',
  lastName: 'Méndez',
  birthDate: '1990-05-10',
  relationship: 'self',
  clinicName: 'Nutrición Rojas',
  timeZone: 'America/Caracas',
  invitedByName: null,
});

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const STRANGER = '00000000-0000-4000-8000-000000000099';

describe('selectProfile', () => {
  it('is none without profiles', () => {
    expect(selectProfile([], A, A)).toEqual({ kind: 'none' });
  });

  it('opens the requested profile when it is the caller’s', () => {
    expect(selectProfile([profile(A), profile(B)], B, A)).toEqual({
      kind: 'profile',
      patientId: B,
    });
  });

  it('opens the only profile, even for a tampered id', () => {
    expect(selectProfile([profile(A)], STRANGER, null)).toEqual({
      kind: 'profile',
      patientId: A,
    });
    expect(selectProfile([profile(A)], undefined, null)).toEqual({
      kind: 'profile',
      patientId: A,
    });
  });

  it('opens the remembered profile when nothing is requested', () => {
    expect(selectProfile([profile(A), profile(B)], undefined, B)).toEqual({
      kind: 'profile',
      patientId: B,
    });
  });

  it('asks to choose the first time there are several', () => {
    expect(selectProfile([profile(A), profile(B)], undefined, null)).toEqual({
      kind: 'choose',
    });
  });

  it('asks to choose for a remembered id that is no longer granted', () => {
    expect(
      selectProfile([profile(A), profile(B)], undefined, STRANGER),
    ).toEqual({ kind: 'choose' });
  });

  it('asks to choose for a tampered id, never another record', () => {
    expect(selectProfile([profile(A), profile(B)], STRANGER, A)).toEqual({
      kind: 'choose',
    });
  });
});

describe('remembered profile', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('stores only the patient id', () => {
    rememberProfile(A);

    expect(window.localStorage.getItem(LAST_PROFILE_KEY)).toBe(A);
    expect(readRememberedProfile()).toBe(A);
  });

  it('is forgotten on sign-out', () => {
    rememberProfile(A);
    forgetRememberedProfile();

    expect(readRememberedProfile()).toBeNull();
  });
});
