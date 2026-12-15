import type { PortalConsultation, PortalProfile } from '@nutri/schemas';
import { sampleConsultations } from './sample-records';

/** Fictional portal profiles for the dev-only catalog (#95). */

export const samplePortalSelf: PortalProfile = {
  patientId: '00000000-0000-4000-8000-0000000000b1',
  firstName: 'Laura',
  lastName: 'Méndez',
  birthDate: '1992-04-18',
  relationship: 'self',
  clinicName: 'Nutrición Rojas',
  timeZone: 'America/Caracas',
  invitedByName: 'Carmen Rojas',
};

/** The same person, seen by a second clinic: another record (#96). */
export const samplePortalOtherClinic: PortalProfile = {
  ...samplePortalSelf,
  patientId: '00000000-0000-4000-8000-0000000000b3',
  clinicName: 'Centro Equilibrio',
  timeZone: 'America/Caracas',
  invitedByName: 'Daniel Suárez',
};

/** A guardian's profile whose inviter's account no longer exists. */
export const samplePortalGuardian: PortalProfile = {
  patientId: '00000000-0000-4000-8000-0000000000b2',
  firstName: 'Sofía',
  lastName: 'Herrera',
  birthDate: '2017-02-03',
  relationship: 'guardian',
  clinicName: 'Centro Pediátrico Sur',
  timeZone: 'America/Caracas',
  invitedByName: null,
};

/** The staff samples as the portal receives them: no notes, no ids. */
export const samplePortalConsultations: PortalConsultation[] =
  sampleConsultations.map(
    ({ id, date, weightKg, heightM, armCm, waistCm, legCm, hipCm }) => ({
      id,
      date,
      weightKg,
      heightM,
      armCm,
      waistCm,
      legCm,
      hipCm,
    }),
  );

/** A growing child: height recorded at every consultation. */
export const samplePortalMinorConsultations: PortalConsultation[] = [
  {
    id: '00000000-0000-4000-8000-0000000000d3',
    date: '2026-09-21',
    weightKg: 31.4,
    heightM: 1.36,
    armCm: 20,
    waistCm: 58,
    legCm: 36,
    hipCm: 68,
  },
  {
    id: '00000000-0000-4000-8000-0000000000d2',
    date: '2026-06-15',
    weightKg: 30.6,
    heightM: 1.34,
    armCm: 20,
    waistCm: 57,
    legCm: 35,
    hipCm: 67,
  },
  {
    id: '00000000-0000-4000-8000-0000000000d1',
    date: '2026-03-10',
    weightKg: 30,
    heightM: 1.31,
    armCm: 19,
    waistCm: 57,
    legCm: 35,
    hipCm: 66,
  },
];
