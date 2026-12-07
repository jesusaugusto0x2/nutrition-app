import type { PortalProfile } from '@nutri/schemas';
import {
  ageOfProfile,
  isMinorProfile,
  resolveActiveProfile,
  validatePortalSearch,
} from './profiles';

const profile = (patientId: string, firstName: string): PortalProfile => ({
  patientId,
  firstName,
  lastName: 'Herrera',
  birthDate: '1990-05-10',
  relationship: 'self',
  clinicName: 'Nutrición Rojas',
  invitedByName: 'Laura Rojas',
});

const laura = profile('00000000-0000-4000-8000-000000000001', 'Laura');
const sofia = profile('00000000-0000-4000-8000-000000000002', 'Sofía');

describe('validatePortalSearch', () => {
  it('keeps an id', () => {
    expect(validatePortalSearch({ patient: sofia.patientId })).toEqual({
      patient: sofia.patientId,
    });
  });

  it.each([['abc'], [42], [['x']], [undefined]])(
    'drops a patient that is not an id: %j',
    (patient) => {
      expect(validatePortalSearch({ patient })).toEqual({
        patient: undefined,
      });
    },
  );
});

describe('resolveActiveProfile', () => {
  it('picks the requested profile', () => {
    expect(resolveActiveProfile([laura, sofia], sofia.patientId)).toBe(sofia);
  });

  it('falls back to the first profile without a request', () => {
    expect(resolveActiveProfile([laura, sofia], undefined)).toBe(laura);
  });

  it("falls back to the first profile for an id that is not the caller's", () => {
    expect(
      resolveActiveProfile(
        [laura, sofia],
        '00000000-0000-4000-8000-000000000099',
      ),
    ).toBe(laura);
  });

  it('has no profile when the caller has none', () => {
    expect(resolveActiveProfile([], laura.patientId)).toBeNull();
  });
});

describe('isMinorProfile', () => {
  it('is a minor until the 18th birthday', () => {
    const child = { birthDate: '2008-06-02' };

    expect(isMinorProfile(child, '2026-06-01')).toBe(true);
    expect(isMinorProfile(child, '2026-06-02')).toBe(false);
    expect(ageOfProfile(child, '2026-06-01')).toBe(17);
  });
});
