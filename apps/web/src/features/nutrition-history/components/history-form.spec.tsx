import type { AuthMe, NutritionHistory, Patient } from '@nutri/schemas';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { t } from '@/i18n';
import { json, openApp, serverError } from '@/features/auth/testing';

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

const laura: Patient = {
  id: '00000000-0000-4000-8000-000000000003',
  firstName: 'Laura',
  lastName: 'Méndez',
  birthDate: '1992-08-18',
  sex: 'female',
  phone: null,
  address: null,
  archivedAt: null,
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-01T10:00:00.000Z',
};

const saved: NutritionHistory = {
  id: '00000000-0000-4000-8000-000000000004',
  patientId: laura.id,
  historyDate: '2026-03-10',
  weightKg: 72.4,
  heightM: 1.62,
  guide: null,
  clinicalDiagnosis: 'Estreñimiento y ansiedad.',
  nutritionalDiagnosis: 'Sobrepeso (IMC 27,6).',
  antecedents: { stress: 'yes', constipation: 'yes', diabetes: 'no' },
  otherPathologies: ['Asma'],
  observations: 'Toma poca agua.',
  createdAt: '2026-03-10T15:00:00.000Z',
  updatedAt: '2026-03-10T15:00:00.000Z',
};

const historyPath = `/api/clinic/patients/${laura.id}/history`;

/** Fetch mock of the profile with a history; records every PUT body. */
function stubHistoryApi(
  history: NutritionHistory | null,
  put: (body: unknown) => Response = (body) =>
    json(200, { ...saved, ...(body as object) }),
) {
  const puts: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((path: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const respond = (() => {
        if (path === '/api/auth/me') return json(200, staff);
        if (path === '/api/auth/config')
          return json(200, { emailAuthEnabled: true });
        if (path === `/api/clinic/patients/${laura.id}`)
          return json(200, laura);
        if (path === `/api/clinic/patients/${laura.id}/views`)
          return new Response(null, { status: 204 });
        if (path === historyPath && method === 'GET')
          return json(200, { history });
        if (path === historyPath && method === 'PUT') {
          const body = JSON.parse(init?.body as string) as unknown;
          puts.push(body);
          return put(body);
        }
        return null;
      })();
      return respond
        ? Promise.resolve(respond)
        : Promise.reject(new Error(`Unexpected request to ${method} ${path}`));
    }),
  );
  return puts;
}

async function openHistory() {
  openApp(`/patients/${laura.id}/historia`);
  return within(
    await screen.findByRole('region', {
      name: t.nutritionHistory.antecedents.title,
    }),
  );
}

function save() {
  fireEvent.click(
    screen.getAllByRole('button', { name: t.nutritionHistory.save })[0],
  );
}

describe('HistoryForm', () => {
  it('starts an empty history dated today with every applicable antecedent unanswered', async () => {
    stubHistoryApi(null);
    const antecedents = await openHistory();

    expect(screen.getByText(t.nutritionHistory.introEmpty)).toBeInTheDocument();
    expect(
      antecedents.getByText(t.nutritionHistory.antecedents.counter(0, 16)),
    ).toBeInTheDocument();
    expect(
      antecedents.getByText(
        t.nutritionHistory.antecedents.hidden('«Menopausia»'),
      ),
    ).toBeInTheDocument();
    expect(
      antecedents.queryByRole('group', { name: 'Menopausia' }),
    ).not.toBeInTheDocument();
  });

  it('loads the saved history with its BMI and answers', async () => {
    stubHistoryApi(saved);
    const antecedents = await openHistory();

    expect(
      screen.getByLabelText(t.nutritionHistory.personal.historyDate),
    ).toHaveValue('10/03/2026');
    expect(
      screen.getByLabelText(t.nutritionHistory.diagnosis.clinical),
    ).toHaveValue('Estreñimiento y ansiedad.');
    expect(screen.getByText('27,6')).toBeInTheDocument();
    expect(
      antecedents.getByText(t.nutritionHistory.antecedents.counter(3, 13)),
    ).toBeInTheDocument();
    expect(
      within(antecedents.getByRole('group', { name: 'Estrés' })).getByRole(
        'button',
        { name: t.common.yes },
      ),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(antecedents.getByText('Asma')).toBeInTheDocument();
  });

  it('updates the counter as answers change and a second tap clears one', async () => {
    stubHistoryApi(saved);
    const antecedents = await openHistory();
    const insomnia = within(
      antecedents.getByRole('group', { name: 'Insomnio' }),
    );

    fireEvent.click(insomnia.getByRole('button', { name: t.common.no }));
    expect(
      antecedents.getByText(t.nutritionHistory.antecedents.counter(4, 12)),
    ).toBeInTheDocument();

    fireEvent.click(insomnia.getByRole('button', { name: t.common.no }));
    expect(
      antecedents.getByText(t.nutritionHistory.antecedents.counter(3, 13)),
    ).toBeInTheDocument();
  });

  it('adds and removes other pathologies and refuses a repeated one', async () => {
    stubHistoryApi(saved);
    const antecedents = await openHistory();

    fireEvent.click(
      antecedents.getByRole('button', {
        name: t.nutritionHistory.otherPathologies.add,
      }),
    );
    const name = antecedents.getByLabelText(
      t.nutritionHistory.otherPathologies.name,
    );
    fireEvent.change(name, { target: { value: 'asma' } });
    fireEvent.click(
      antecedents.getByRole('button', {
        name: t.nutritionHistory.otherPathologies.confirm,
      }),
    );
    expect(
      antecedents.getByText(t.nutritionHistory.otherPathologies.duplicate),
    ).toBeInTheDocument();

    fireEvent.change(name, { target: { value: 'Gota' } });
    fireEvent.click(
      antecedents.getByRole('button', {
        name: t.nutritionHistory.otherPathologies.confirm,
      }),
    );
    expect(antecedents.getByText('Gota')).toBeInTheDocument();

    fireEvent.click(
      antecedents.getByRole('button', {
        name: t.nutritionHistory.otherPathologies.remove('Asma'),
      }),
    );
    expect(antecedents.queryByText('Asma')).not.toBeInTheDocument();
  });

  it('saves the whole history with parsed values and only applicable answers', async () => {
    const puts = stubHistoryApi(saved);
    const antecedents = await openHistory();

    fireEvent.change(
      screen.getByLabelText(t.nutritionHistory.weightHeight.height),
      {
        target: { value: '160' },
      },
    );
    fireEvent.click(
      within(antecedents.getByRole('group', { name: 'Lumbago' })).getByRole(
        'button',
        { name: t.common.yes },
      ),
    );
    save();

    await screen.findAllByText(t.nutritionHistory.saved);
    expect(puts).toEqual([
      {
        historyDate: '2026-03-10',
        weightKg: 72.4,
        heightM: 1.6,
        guide: null,
        clinicalDiagnosis: 'Estreñimiento y ansiedad.',
        nutritionalDiagnosis: 'Sobrepeso (IMC 27,6).',
        antecedents: {
          stress: 'yes',
          constipation: 'yes',
          diabetes: 'no',
          lowBackPain: 'yes',
        },
        otherPathologies: ['Asma'],
        observations: 'Toma poca agua.',
      },
    ]);
  });

  it('does not save an unreadable date and says why', async () => {
    const puts = stubHistoryApi(saved);
    await openHistory();

    fireEvent.change(
      screen.getByLabelText(t.nutritionHistory.personal.historyDate),
      { target: { value: '31/02/2026' } },
    );
    save();

    expect(
      await screen.findByText(t.nutritionHistory.errors.historyDate),
    ).toBeInTheDocument();
    expect(puts).toEqual([]);
  });

  it('shows the error in Spanish when the server fails', async () => {
    stubHistoryApi(saved, () => serverError());
    await openHistory();

    save();

    expect(
      await screen.findByText(t.nutritionHistory.saveFailed),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByText(t.nutritionHistory.saved),
      ).not.toBeInTheDocument(),
    );
  });
});
