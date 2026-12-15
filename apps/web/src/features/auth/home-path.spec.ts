import type { AuthMe } from '@nutri/schemas';
import { homePath } from './home-path';

const user = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'ana@example.com',
  name: 'Ana',
  emailVerified: true,
};
const membership = {
  clinicId: '00000000-0000-4000-8000-000000000002',
  clinicName: 'Consultorio',
  timeZone: 'America/Caracas',
  role: 'owner' as const,
};
const access = {
  patientId: '00000000-0000-4000-8000-000000000003',
  firstName: 'Ana',
  lastName: 'Pérez',
  relationship: 'self' as const,
};

function me(
  memberships: AuthMe['memberships'],
  patientAccess: AuthMe['patientAccess'],
  portalAccessEnded = false,
): AuthMe {
  return {
    user,
    signInMethods: ['password'],
    memberships,
    patientAccess,
    portalAccessEnded,
  };
}

describe('homePath', () => {
  it('sends staff to the home screen', () => {
    expect(homePath(me([membership], []))).toBe('/inicio');
  });

  it('prefers the home screen for staff who also have portal access', () => {
    expect(homePath(me([membership], [access]))).toBe('/inicio');
  });

  it('sends patients and guardians to the portal', () => {
    expect(homePath(me([], [access]))).toBe('/portal');
  });

  it('sends a user with neither to onboarding', () => {
    expect(homePath(me([], []))).toBe('/onboarding');
  });

  it('sends someone whose portal access ended to «Sin acceso», not onboarding', () => {
    expect(homePath(me([], [], true))).toBe('/sin-acceso');
  });

  it('keeps staff whose portal access ended on the home screen', () => {
    expect(homePath(me([membership], [], true))).toBe('/inicio');
  });
});
