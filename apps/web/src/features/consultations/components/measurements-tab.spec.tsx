import type { AuthMe, Consultation, Patient } from '@nutri/schemas';
import { fireEvent, screen, within } from '@testing-library/react';
import { t } from '@/i18n';
import { json, openApp, stubApi } from '@/features/auth/testing';

const staff: AuthMe = {
  user: {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'ana@example.com',
    name: 'Ana',
    emailVerified: true,
  },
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
  firstName: 'Laura',
  lastName: 'Méndez',
  birthDate: '1992-04-10',
  sex: 'female',
  phone: null,
  address: null,
  archivedAt: null,
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-01T10:00:00.000Z',
};

function consultation(
  index: number,
  date: string,
  values: Partial<Consultation>,
): Consultation {
  return {
    id: `00000000-0000-4000-8000-00000000010${index}`,
    patientId: patient.id,
    date,
    time: null,
    type: 'follow_up',
    weightKg: 70,
    heightM: 1.62,
    armCm: null,
    waistCm: null,
    legCm: null,
    hipCm: null,
    notes: null,
    createdAt: `${date}T15:00:00.000Z`,
    updatedAt: `${date}T15:00:00.000Z`,
    ...values,
  };
}

/** The design's four consultations, most recent first like the API. */
const consultations = [
  consultation(4, '2026-06-02', { weightKg: 66.9, waistCm: 85, hipCm: 100 }),
  consultation(3, '2026-05-05', { weightKg: 68.6, waistCm: 87, hipCm: 101 }),
  consultation(2, '2026-04-07', { weightKg: 70.1, waistCm: 89, hipCm: 103 }),
  consultation(1, '2026-03-10', { weightKg: 72.4, waistCm: 92, hipCm: 104 }),
];

function openMeasurements(list: Consultation[] = consultations) {
  stubApi({
    '/api/auth/me': () => json(200, staff),
    [`/api/clinic/patients/${patient.id}`]: () => json(200, patient),
    [`/api/clinic/patients/${patient.id}/consultations`]: () => json(200, list),
  });
  return openApp(`/patients/${patient.id}/control-medidas`);
}

/** The phone layout: one chart chosen with chips. */
async function phoneEvolution() {
  return within(
    await screen.findByRole('region', { name: t.measurementsTab.evolution }),
  );
}

/** The desktop records table. */
function recordsTable() {
  return within(screen.getByRole('table'));
}

describe('MeasurementsTab', () => {
  it('shows the empty state with the new consultation action without consultations', async () => {
    openMeasurements([]);

    expect(
      await screen.findByText(t.measurementsTab.empty),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: t.consultations.newConsultation }),
    ).toHaveAttribute('href', `/patients/${patient.id}/nueva-consulta`);
  });

  it('charts the weight first on phones and switches the metric with the chips', async () => {
    openMeasurements();
    const evolution = await phoneEvolution();

    expect(
      evolution.getByRole('heading', { name: 'Peso (kg)' }),
    ).toBeInTheDocument();
    expect(evolution.getByText('De 72,4 a 66,9 kg')).toBeInTheDocument();
    // The design's chart order, not the records table's column order.
    expect(
      within(
        evolution.getByRole('group', { name: t.measurementsTab.metricPicker }),
      )
        .getAllByRole('button')
        .map((chip) => chip.textContent),
    ).toEqual(['Peso', 'Cintura', 'Cadera', 'Brazo', 'Pierna']);

    fireEvent.click(evolution.getByRole('button', { name: 'Cintura' }));

    expect(
      evolution.getByRole('heading', { name: 'Cintura (cm)' }),
    ).toBeInTheDocument();
    expect(evolution.getByText('De 92 a 85 cm')).toBeInTheDocument();
    expect(evolution.getByRole('button', { name: 'Cintura' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('shows a designed empty state for a metric no consultation recorded', async () => {
    openMeasurements();
    const evolution = await phoneEvolution();

    fireEvent.click(evolution.getByRole('button', { name: 'Brazo' }));

    expect(
      evolution.getByText(t.measurementsTab.noMetricRecords('Brazo')),
    ).toBeInTheDocument();
  });

  it('charts weight and the four measurements at once on wider screens', async () => {
    openMeasurements();
    await phoneEvolution();

    for (const name of [
      t.patients.summary.weightEvolution,
      'Cintura (cm)',
      'Cadera (cm)',
    ]) {
      expect(screen.getAllByRole('heading', { name }).length).toBeGreaterThan(
        0,
      );
    }
    // Arm and leg were never recorded.
    expect(
      screen.getAllByText(t.measurementsTab.noMetricRecords('Pierna')).length,
    ).toBeGreaterThan(0);
  });

  it('pages the records three at a time, most recent first, each with its change', async () => {
    openMeasurements();
    await phoneEvolution();

    const firstPage = recordsTable();
    expect(firstPage.getByText('02/06/2026')).toBeInTheDocument();
    expect(firstPage.getByText('07/04/2026')).toBeInTheDocument();
    expect(firstPage.queryByText('10/03/2026')).not.toBeInTheDocument();
    // 66,9 kg after 68,6 kg.
    expect(firstPage.getByText('−1,7')).toBeInTheDocument();
    expect(
      screen.getAllByText(t.pagination.showing(1, 3, 4, t.consultations.items))
        .length,
    ).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: t.pagination.page(2) }));

    const secondPage = recordsTable();
    expect(secondPage.getByText('10/03/2026')).toBeInTheDocument();
    expect(secondPage.queryByText('02/06/2026')).not.toBeInTheDocument();
  });

  it('keeps the total change over every consultation, not just the page', async () => {
    openMeasurements();
    await phoneEvolution();

    const footer = within(
      recordsTable()
        .getByText(t.consultations.totalChange)
        .closest('tr') as HTMLElement,
    );
    // Weight 72,4 → 66,9 and waist 92 → 85, over the four consultations.
    expect(footer.getByText('−5,5')).toBeInTheDocument();
    expect(footer.getByText('−7')).toBeInTheDocument();
  });

  it('links «Editar» to the consultation form', async () => {
    openMeasurements();
    await phoneEvolution();

    const editLinks = recordsTable().getAllByRole('link', {
      name: t.consultations.editOf('02/06/2026'),
    });
    expect(editLinks[0]).toHaveAttribute(
      'href',
      `/patients/${patient.id}/consultas/${consultations[0].id}/editar`,
    );
  });

  it('links «Nueva consulta» to the new consultation form', async () => {
    openMeasurements();
    await phoneEvolution();

    for (const link of screen.getAllByRole('link', {
      name: t.consultations.newConsultation,
    })) {
      expect(link).toHaveAttribute(
        'href',
        `/patients/${patient.id}/nueva-consulta`,
      );
    }
  });
});
