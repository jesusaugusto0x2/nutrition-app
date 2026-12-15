import type { AuthMe, Consultation, Patient } from '@nutri/schemas';
import { screen, within } from '@testing-library/react';
import { t } from '@/i18n';
import { json, openApp, stubApi } from '@/features/auth/testing';

const user = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'ana@example.com',
  name: 'Ana',
  emailVerified: true,
};
const staff: AuthMe = {
  user,
  memberships: [
    {
      clinicId: '00000000-0000-4000-8000-000000000002',
      clinicName: 'Consultorio',
      timeZone: 'America/Caracas',
      role: 'owner',
    },
  ],
  signInMethods: ['password'],
  portalAccessEnded: false,
  patientAccess: [],
};

const patient: Patient = {
  id: '00000000-0000-4000-8000-000000000003',
  firstName: 'María',
  lastName: 'López',
  birthDate: '1990-05-10',
  sex: 'female',
  phone: null,
  address: null,
  archivedAt: null,
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-01T10:00:00.000Z',
};

function makeConsultation(
  id: string,
  date: string,
  weightKg: number,
  heightM: number | null = null,
  notes: string | null = null,
): Consultation {
  return {
    id,
    patientId: patient.id,
    date,
    time: null,
    type: 'follow_up',
    weightKg,
    heightM,
    armCm: null,
    waistCm: null,
    legCm: null,
    hipCm: null,
    notes,
    createdAt: `${date}T15:00:00.000Z`,
    updatedAt: `${date}T15:00:00.000Z`,
  };
}

function stubSummaryApi(
  consultations: Consultation[],
  diagnoses: {
    clinicalDiagnosis: string | null;
    nutritionalDiagnosis: string | null;
  } | null = null,
) {
  stubApi({
    '/api/auth/me': () => json(200, staff),
    [`/api/clinic/patients/${patient.id}`]: () => json(200, patient),
    [`/api/clinic/patients/${patient.id}/history`]: () =>
      json(200, {
        history: diagnoses && {
          id: '00000000-0000-4000-8000-000000000009',
          patientId: patient.id,
          historyDate: '2026-03-10',
          weightKg: null,
          heightM: null,
          guide: null,
          antecedents: {},
          otherPathologies: [],
          observations: null,
          createdAt: '2026-03-10T15:00:00.000Z',
          updatedAt: '2026-03-10T15:00:00.000Z',
          ...diagnoses,
        },
      }),
    [`/api/clinic/patients/${patient.id}/consultations`]: () =>
      json(200, consultations),
    [`/api/clinic/patients/${patient.id}/portal-access`]: () => json(200, []),
    [`/api/clinic/patients/${patient.id}/portal-invitations`]: () =>
      json(200, { invitation: null }),
  });
}

describe('SummaryTab', () => {
  it('shows the empty state with the new consultation action without consultations', async () => {
    stubSummaryApi([]);
    openApp(`/patients/${patient.id}`);

    expect(
      await screen.findByText(t.patients.summary.empty),
    ).toBeInTheDocument();
    const newLinks = screen.getAllByRole('link', {
      name: t.consultations.newConsultation,
    });
    expect(
      newLinks.some((link) =>
        link.getAttribute('href')?.includes('/nueva-consulta'),
      ),
    ).toBe(true);
  });

  it('shows the portal access card even without consultations', async () => {
    stubSummaryApi([]);
    openApp(`/patients/${patient.id}`);

    expect(
      await screen.findByRole('region', { name: t.portalAccess.title }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(t.portalAccess.nobodyYet(patient.firstName)),
    ).toBeInTheDocument();
  });

  it('shows the initial and current weight cards with their BMI', async () => {
    stubSummaryApi([
      makeConsultation(
        '00000000-0000-4000-8000-000000000002',
        '2026-11-10',
        64.2,
        1.65,
      ),
      makeConsultation(
        '00000000-0000-4000-8000-000000000001',
        '2026-09-01',
        70,
        1.65,
      ),
    ]);
    openApp(`/patients/${patient.id}`);

    expect(
      await screen.findByText(t.patients.summary.initialWeight),
    ).toBeInTheDocument();
    expect(screen.getByText('01/09/2026 · IMC 25,7')).toBeInTheDocument();
    expect(
      screen.getByText(t.patients.summary.currentWeight),
    ).toBeInTheDocument();
    expect(screen.getByText('10/11/2026 · IMC 23,6')).toBeInTheDocument();
  });

  it('shows the total change with the percentage against the initial weight', async () => {
    stubSummaryApi([
      makeConsultation(
        '00000000-0000-4000-8000-000000000002',
        '2026-11-10',
        64.2,
      ),
      makeConsultation(
        '00000000-0000-4000-8000-000000000001',
        '2026-09-01',
        70,
      ),
    ]);
    openApp(`/patients/${patient.id}`);

    expect(
      await screen.findByText(t.consultations.totalChange),
    ).toBeInTheDocument();
    // formatQuantityChange: −5,8 kg; formatPercentChange: −8,3 % vs peso inicial.
    expect(screen.getAllByText('−5,8 kg').length).toBeGreaterThan(0);
    expect(screen.getByText(/−8,3 %/)).toHaveTextContent(
      `−8,3 % ${t.patients.summary.vsInitial}`,
    );
  });

  it('renders the weight chart with a link to control de medidas', async () => {
    stubSummaryApi([
      makeConsultation(
        '00000000-0000-4000-8000-000000000002',
        '2026-11-10',
        64.2,
      ),
      makeConsultation(
        '00000000-0000-4000-8000-000000000001',
        '2026-09-01',
        70,
      ),
    ]);
    openApp(`/patients/${patient.id}`);

    expect(
      await screen.findByRole('heading', {
        name: t.patients.summary.weightEvolution,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: t.consultations.viewMeasurements }),
    ).toHaveAttribute('href', `/patients/${patient.id}/control-medidas`);
  });

  it('summarizes the latest consultation with its note', async () => {
    stubSummaryApi([
      makeConsultation(
        '00000000-0000-4000-8000-000000000002',
        '2026-11-10',
        64.2,
        null,
        'Toleró bien el plan',
      ),
      makeConsultation(
        '00000000-0000-4000-8000-000000000001',
        '2026-09-01',
        70,
      ),
    ]);
    openApp(`/patients/${patient.id}`);

    const latestCard = within(
      (
        await screen.findByRole('heading', { name: t.consultations.latest })
      ).closest('[data-slot="card"]') as HTMLElement,
    );
    expect(latestCard.getByText('10/11/2026')).toBeInTheDocument();
    expect(
      latestCard.getByText(t.patients.summary.consultationsTotal(2)),
    ).toBeInTheDocument();
    expect(latestCard.getByText('Toleró bien el plan')).toBeInTheDocument();
  });

  it('shows the diagnoses written in the nutrition history', async () => {
    stubSummaryApi(
      [
        makeConsultation(
          '00000000-0000-4000-8000-000000000001',
          '2026-09-01',
          70,
        ),
      ],
      {
        clinicalDiagnosis: 'Estreñimiento y ansiedad.',
        nutritionalDiagnosis: null,
      },
    );
    openApp(`/patients/${patient.id}`);

    const card = within(
      await screen.findByRole('region', { name: t.patients.summary.diagnoses }),
    );
    expect(
      card.getByText(t.patients.summary.clinicalDiagnosis),
    ).toBeInTheDocument();
    expect(card.getByText('Estreñimiento y ansiedad.')).toBeInTheDocument();
    expect(
      card.queryByText(t.patients.summary.nutritionalDiagnosis),
    ).not.toBeInTheDocument();
  });

  it('renders no diagnoses while the history has none', async () => {
    stubSummaryApi([
      makeConsultation(
        '00000000-0000-4000-8000-000000000001',
        '2026-09-01',
        70,
      ),
    ]);
    openApp(`/patients/${patient.id}`);

    await screen.findByText(t.patients.summary.initialWeight);
    expect(
      screen.queryByText(t.patients.summary.diagnoses),
    ).not.toBeInTheDocument();
  });

  describe('measurements card', () => {
    function measured(
      id: string,
      date: string,
      measures: Partial<Consultation>,
    ): Consultation {
      return {
        ...makeConsultation(
          `00000000-0000-4000-8000-00000000000${id}`,
          date,
          70,
        ),
        ...measures,
      };
    }

    async function measuresCard() {
      return within(
        await screen.findByRole('region', {
          name: /^Medidas/,
        }),
      );
    }

    it('shows the total change of each measurement since the first consultation', async () => {
      stubSummaryApi([
        measured('2', '2026-06-02', {
          waistCm: 85,
          hipCm: 100,
          armCm: 29,
          legCm: 56,
        }),
        measured('1', '2026-03-10', {
          waistCm: 92,
          hipCm: 104,
          armCm: 31,
          legCm: 58,
        }),
      ]);
      openApp(`/patients/${patient.id}`);

      const card = await measuresCard();
      expect(
        card.getByText(t.patients.summary.measures.since('10/03/2026')),
      ).toBeInTheDocument();
      // Phone rows and desktop cells render the same values.
      expect(card.getAllByText('−7 cm')).toHaveLength(2);
      expect(card.getAllByText('de 92 a 85 cm')).toHaveLength(2);
      expect(card.getAllByText('de 104 a 100 cm')).toHaveLength(2);
    });

    it('handles measurements recorded in only some consultations', async () => {
      stubSummaryApi([
        measured('3', '2026-06-02', { waistCm: 85, armCm: 29, legCm: 56 }),
        measured('2', '2026-04-07', { legCm: 58 }),
        measured('1', '2026-03-10', { waistCm: 92 }),
      ]);
      openApp(`/patients/${patient.id}`);

      const card = await measuresCard();
      expect(
        card.getAllByText('de 58 a 56 cm · desde el 07/04/2026'),
      ).toHaveLength(2);
      expect(
        card.getAllByText(
          t.patients.summary.measures.onlyOne('29 cm', '02/06/2026'),
        ),
      ).toHaveLength(2);
      expect(
        card.getByText(t.patients.summary.measures.needsAnother),
      ).toBeInTheDocument();
      // Hip was never recorded.
      expect(card.queryByText(t.consultations.hip)).not.toBeInTheDocument();
    });

    it('does not render without any measurement', async () => {
      stubSummaryApi([
        makeConsultation(
          '00000000-0000-4000-8000-000000000001',
          '2026-09-01',
          70,
        ),
      ]);
      openApp(`/patients/${patient.id}`);

      await screen.findByText(t.patients.summary.initialWeight);
      expect(
        screen.queryByRole('region', { name: /^Medidas/ }),
      ).not.toBeInTheDocument();
    });
  });
});
