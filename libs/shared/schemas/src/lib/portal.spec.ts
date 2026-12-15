import {
  portalAccessSchema,
  portalConsultationSchema,
  portalMeSchema,
  portalProgressSchema,
} from './portal.js';

const ID = '00000000-0000-4000-8000-000000000001';
const OTHER_ID = '00000000-0000-4000-8000-000000000002';

// Fields that must never reach a patient or guardian, whatever a service
// passes by mistake. The schemas are what `@ZodSerializerDto` serializes with.
const NON_SHAREABLE = {
  notes: 'Internal note about the patient',
  diagnoses: 'Hypothyroidism',
  nutritionHistory: { habits: 'Skips breakfast' },
  antecedents: { diabetes: true },
  phone: '0414-555-0000',
  address: 'Somewhere 123',
  clinicId: OTHER_ID,
  deletedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const consultation = {
  id: ID,
  date: '2026-06-02',
  weightKg: 66.9,
  heightM: 1.62,
  armCm: 28,
  waistCm: 80,
  legCm: null,
  hipCm: 98,
};

describe('portal schemas', () => {
  it('keeps only the shareable fields of a consultation', () => {
    const output = portalConsultationSchema.parse({
      ...consultation,
      patientId: ID,
      ...NON_SHAREABLE,
    });

    expect(output).toEqual(consultation);
  });

  it('strips non-shareable fields from every consultation of the progress', () => {
    const output = portalProgressSchema.parse({
      patientId: ID,
      consultations: [{ ...consultation, ...NON_SHAREABLE }],
      ...NON_SHAREABLE,
    });

    expect(output).toEqual({ patientId: ID, consultations: [consultation] });
  });

  it('keeps only the shareable fields of a profile', () => {
    const profile = {
      patientId: ID,
      firstName: 'Laura',
      lastName: 'Méndez',
      birthDate: '1992-03-10',
      relationship: 'self',
      clinicName: 'Nutrición Rojas',
      timeZone: 'America/Caracas',
      invitedByName: 'Carmen Rojas',
    };

    const output = portalMeSchema.parse({
      profiles: [{ ...profile, ...NON_SHAREABLE, sex: 'female' }],
      userId: OTHER_ID,
    });

    expect(output).toEqual({ profiles: [profile] });
  });

  it('keeps only the declared fields of a clinic-side access', () => {
    const access = {
      id: ID,
      name: 'Andrea Herrera',
      email: 'andrea@example.com',
      relationship: 'guardian',
      activeSince: '2026-09-14T10:00:00.000Z',
      lastAccessedAt: null,
    };

    const output = portalAccessSchema.parse({
      ...access,
      ...NON_SHAREABLE,
      userId: OTHER_ID,
      passwordHash: 'hash',
    });

    expect(output).toEqual(access);
  });
});
