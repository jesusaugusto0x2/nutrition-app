import type {
  AuthMe,
  Home,
  HomeRecentPatient,
  PatientListItem,
} from '@nutri/schemas';
import { fireEvent, screen, within } from '@testing-library/react';
import { json, openApp, stubApi } from '@/features/auth/testing';
import { t } from '@/i18n';
import { greetingFor } from '../greeting';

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

function patient(index: number, firstName: string, lastName: string) {
  return {
    id: `00000000-0000-4000-8000-00000000010${index}`,
    firstName,
    lastName,
    birthDate: '1992-04-10',
    sex: 'female' as const,
  };
}

const ana = patient(1, 'Ana Lucía', 'Pérez');
const jose = patient(2, 'José Gregorio', 'Blanco');
const laura = patient(3, 'Laura', 'Méndez');

const recentLaura: HomeRecentPatient = {
  ...laura,
  lastConsultationDate: '2026-06-02',
};

const home: Home = {
  date: '2026-10-04',
  todayConsultations: [
    {
      id: '00000000-0000-4000-8000-000000000201',
      time: '09:15',
      type: 'follow_up',
      patient: ana,
      weightKg: 58.4,
      weightChangeKg: 1.3,
    },
    {
      id: '00000000-0000-4000-8000-000000000202',
      time: null,
      type: 'first',
      patient: jose,
      weightKg: 81,
      weightChangeKg: null,
    },
  ],
  todayCount: 2,
  recentPatients: [recentLaura],
  patientCount: 7,
};

const emptyHome: Home = {
  date: '2026-10-04',
  todayConsultations: [],
  todayCount: 0,
  recentPatients: [],
  patientCount: 0,
};

function listItem(): PatientListItem {
  return {
    ...laura,
    phone: null,
    address: null,
    archivedAt: null,
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    lastConsultation: { date: '2026-06-02', weightKg: 66.9 },
    currentWeight: 66.9,
    trendWeightKg: -1.7,
  };
}

function openHome(
  data: Home = home,
  searches: Record<string, PatientListItem[]> = {},
) {
  const searchHandlers = Object.fromEntries(
    Object.entries(searches).map(([q, items]) => [
      `/api/clinic/patients?${new URLSearchParams({ q })}`,
      () => json(200, items),
    ]),
  );
  const fetchMock = stubApi({
    '/api/auth/me': () => json(200, staff),
    '/api/clinic/home': () => json(200, data),
    ...searchHandlers,
  });
  openApp('/inicio');
  return fetchMock;
}

function section(name: string) {
  return within(screen.getByRole('region', { name }));
}

/** The search waits for typing to pause, longer than findBy's default. */
const afterDebounce = { timeout: 3000 };

describe('HomeScreen', () => {
  it("greets by the hour and dates the screen with the API's today", async () => {
    openHome();

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: greetingFor(new Date().getHours()),
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(t.home.today('04/10/2026'))).toBeInTheDocument();
  });

  it("lists today's consultations with weight and change, linked to each profile", async () => {
    openHome();
    await screen.findByRole('heading', { name: t.home.todayTitle });

    const today = section(t.home.todayTitle);
    expect(today.getByText(t.home.todayCount(2))).toBeInTheDocument();
    const anaRow = today.getByRole('link', { name: /Ana Lucía Pérez/ });
    expect(anaRow).toHaveTextContent('58,4 kg · subió 1,3 kg');
    expect(anaRow).toHaveAttribute('href', `/patients/${ana.id}`);
    // First consultation: no previous weight to compare with.
    const joseRow = today.getByRole('link', { name: /José Gregorio/ });
    expect(joseRow).toHaveTextContent('81,0 kg');
    expect(joseRow).not.toHaveTextContent('81,0 kg ·');
  });

  it("shows the hour and type of today's consultations, in the API's order", async () => {
    openHome();
    await screen.findByRole('heading', { name: t.home.todayTitle });

    const [first, second] = section(t.home.todayTitle).getAllByRole('listitem');
    expect(first).toHaveTextContent(/^09:15Ana Lucía Pérez34 años · Control/);
    expect(second).toHaveTextContent(
      /^—José Gregorio Blanco34 años · Primera consulta/,
    );
  });

  it('drops the hour column when no consultation of the day has one', async () => {
    openHome({
      ...home,
      todayConsultations: home.todayConsultations.map((consultation) => ({
        ...consultation,
        time: null,
      })),
    });
    await screen.findByRole('heading', { name: t.home.todayTitle });

    const [first] = section(t.home.todayTitle).getAllByRole('listitem');
    expect(first).toHaveTextContent(/^Ana Lucía Pérez34 años · Control/);
  });

  it('lists the recently viewed patients and links to every patient', async () => {
    openHome();
    await screen.findByRole('heading', { name: t.home.recentTitle });

    const recent = section(t.home.recentTitle);
    expect(recent.getByRole('link', { name: /Laura Méndez/ })).toHaveAttribute(
      'href',
      `/patients/${laura.id}`,
    );
    expect(
      recent.getByText(/Última consulta 02\/06\/2026/),
    ).toBeInTheDocument();
    expect(
      recent.getByRole('link', { name: t.home.allPatients(7) }),
    ).toHaveAttribute('href', '/patients');
  });

  it('shows designed empty states without consultations today or recent patients', async () => {
    openHome(emptyHome);

    expect(await screen.findByText(t.home.todayEmpty)).toBeInTheDocument();
    expect(screen.getByText(t.home.recentEmpty)).toBeInTheDocument();
  });

  it('links «Nuevo paciente» to the patient form', async () => {
    openHome();

    expect(
      await screen.findByRole('link', { name: t.patients.newPatient }),
    ).toHaveAttribute('href', '/patients/new');
  });

  it('searches patients on the server and links each result to its profile', async () => {
    openHome(home, { lau: [listItem()] });
    fireEvent.change(
      await screen.findByRole('searchbox', { name: t.home.search }),
      { target: { value: 'lau' } },
    );

    const results = within(
      await screen.findByRole(
        'region',
        { name: t.home.searchResults },
        afterDebounce,
      ),
    );
    expect(results.getByRole('link', { name: /Laura Méndez/ })).toHaveAttribute(
      'href',
      `/patients/${laura.id}`,
    );
  });

  it('shows a designed empty state when the search matches nobody', async () => {
    openHome(home, { zzz: [] });
    fireEvent.change(
      await screen.findByRole('searchbox', { name: t.home.search }),
      { target: { value: 'zzz' } },
    );

    expect(
      await screen.findByText(t.patients.noMatches('zzz'), {}, afterDebounce),
    ).toBeInTheDocument();
  });
});
