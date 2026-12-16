import { homeSchema } from './home.js';

const patient = {
  id: '00000000-0000-4000-8000-000000000001',
  firstName: 'Laura',
  lastName: 'Méndez',
  birthDate: '1992-03-14',
  sex: 'female',
};

describe('homeSchema', () => {
  it('keeps only the declared patient fields', () => {
    const parsed = homeSchema.parse({
      date: '2026-12-04',
      todayConsultations: [
        {
          id: '00000000-0000-4000-8000-000000000002',
          time: '09:15',
          type: 'first',
          patient: {
            ...patient,
            clinicId: 'x',
            phone: '0414',
            deletedAt: null,
          },
          weightKg: 70.5,
          weightChangeKg: null,
        },
      ],
      todayCount: 1,
      recentPatients: [
        { ...patient, clinicId: 'x', lastConsultationDate: '2026-12-04' },
      ],
      patientCount: 1,
    });

    expect(parsed.todayConsultations[0].patient).toEqual(patient);
    expect(parsed.recentPatients[0]).toEqual({
      ...patient,
      lastConsultationDate: '2026-12-04',
    });
  });

  it('rejects a negative count', () => {
    expect(
      homeSchema.safeParse({
        date: '2026-12-04',
        todayConsultations: [],
        todayCount: -1,
        recentPatients: [],
        patientCount: 0,
      }).success,
    ).toBe(false);
  });
});
