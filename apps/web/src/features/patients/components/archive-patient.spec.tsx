import type {
  AuthMe,
  Consultation,
  Home,
  MembershipRole,
  NutritionHistory,
  Patient,
  PatientListItem,
  PortalAccess,
} from '@nutri/schemas';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { json, openApp, serverError } from '@/features/auth/testing';
import { homeQueryOptions } from '@/features/home/api';
import { t } from '@/i18n';
import { patientFullName } from '../patient-name';

const ARCHIVED_AT = '2026-12-10T15:00:00.000Z';

function item(
  id: string,
  firstName: string,
  lastName: string,
  overrides: Partial<PatientListItem> = {},
): PatientListItem {
  return {
    id: `00000000-0000-4000-8000-0000000000${id}`,
    firstName,
    lastName,
    birthDate: '1990-05-10',
    sex: 'female',
    phone: null,
    address: null,
    archivedAt: null,
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    lastConsultation: null,
    currentWeight: null,
    trendWeightKg: null,
    ...overrides,
  };
}

const laura = item('11', 'Laura', 'Méndez');
const ana = item('12', 'Ana', 'Pérez');
const pedro = item('13', 'Pedro', 'Salas', {
  sex: 'male',
  archivedAt: '2026-08-15T15:00:00.000Z',
});

const consultation: Consultation = {
  id: '00000000-0000-4000-8000-000000000021',
  patientId: laura.id,
  date: '2026-06-02',
  time: null,
  type: 'first',
  weightKg: 66.9,
  heightM: 1.62,
  armCm: 29,
  waistCm: 85,
  legCm: 56,
  hipCm: 100,
  notes: 'Camina tres veces por semana.',
  createdAt: '2026-06-02T15:00:00.000Z',
  updatedAt: '2026-06-02T15:00:00.000Z',
};

const history: NutritionHistory = {
  id: '00000000-0000-4000-8000-000000000031',
  patientId: laura.id,
  historyDate: '2026-03-10',
  weightKg: 72.4,
  heightM: 1.62,
  guide: null,
  clinicalDiagnosis: 'Estreñimiento',
  nutritionalDiagnosis: 'Sobrepeso',
  antecedents: { hypertension: 'yes', diabetes: 'no', stress: 'unanswered' },
  otherPathologies: ['Migraña'],
  observations: 'Duerme poco.',
  createdAt: '2026-03-10T15:00:00.000Z',
  updatedAt: '2026-03-10T15:00:00.000Z',
};

const access: PortalAccess = {
  id: '00000000-0000-4000-8000-000000000041',
  name: 'Laura Méndez',
  email: 'laura.mendez@example.com',
  relationship: 'self',
  activeSince: '2026-10-20T15:00:00.000Z',
  lastAccessedAt: null,
};

const home: Home = {
  date: '2026-12-10',
  todayConsultations: [],
  todayCount: 0,
  recentPatients: [],
  patientCount: 2,
};

function me(role: MembershipRole): AuthMe {
  return {
    user: {
      id: '00000000-0000-4000-8000-000000000001',
      email: 'carmen@example.com',
      name: 'Carmen',
      emailVerified: true,
    },
    memberships: [
      {
        clinicId: '00000000-0000-4000-8000-000000000002',
        clinicName: 'Consultorio',
        role,
        timeZone: 'America/Caracas',
      },
    ],
    signInMethods: ['password'],
    portalAccessEnded: false,
    patientAccess: [],
  };
}

interface ServerOptions {
  role?: MembershipRole;
  patients?: PatientListItem[];
  consultations?: Consultation[];
  accesses?: PortalAccess[];
  /** Answers archive and restore instead of changing the patient. */
  failWrites?: () => Response;
}

/** A small clinic API: archive and restore move patients between lists. */
function stubClinic({
  role = 'owner',
  patients = [laura, ana, pedro],
  consultations = [consultation],
  accesses = [],
  failWrites,
}: ServerOptions = {}) {
  const records = new Map(patients.map((patient) => [patient.id, patient]));
  const withStatus = (archived: boolean) =>
    [...records.values()].filter(
      (patient) => (patient.archivedAt !== null) === archived,
    );
  // The profile answer has no weight summary, like the API's.
  const detail = (patient: PatientListItem): Patient => ({
    id: patient.id,
    firstName: patient.firstName,
    lastName: patient.lastName,
    birthDate: patient.birthDate,
    sex: patient.sex,
    phone: patient.phone,
    address: patient.address,
    archivedAt: patient.archivedAt,
    createdAt: patient.createdAt,
    updatedAt: patient.updatedAt,
  });

  function answer(method: string, path: string): Response | null {
    switch (`${method} ${path}`) {
      case 'GET /api/auth/me':
        return json(200, me(role));
      case 'GET /api/auth/config':
        return json(200, { emailAuthEnabled: true });
      case 'GET /api/clinic/home':
        return json(200, home);
      case 'GET /api/clinic/patients':
        return json(200, withStatus(false));
      case 'GET /api/clinic/patients?status=archived':
        return json(200, withStatus(true));
    }
    const [, id, rest] =
      /^\/api\/clinic\/patients\/([^/]+)(?:\/(.+))?$/.exec(path) ?? [];
    const patient = records.get(id);
    if (!patient) {
      return null;
    }
    switch (`${method} ${rest ?? ''}`.trim()) {
      case 'GET':
        return json(200, detail(patient));
      case 'GET consultations':
        return json(200, consultations);
      case 'GET history':
        return json(200, { history });
      case 'GET notes':
        return json(200, [
          {
            id: '00000000-0000-4000-8000-000000000051',
            patientId: id,
            body: 'Prefiere las mañanas.',
            createdAt: '2026-06-02T15:00:00.000Z',
            updatedAt: '2026-06-02T15:00:00.000Z',
          },
        ]);
      case 'GET portal-access':
        return json(200, accesses);
      case 'GET portal-invitations':
        return json(200, { invitation: null });
      case 'POST views':
        return new Response(null, { status: 204 });
      case 'POST archive':
      case 'POST restore': {
        if (failWrites) {
          return failWrites();
        }
        const next = {
          ...patient,
          archivedAt: rest === 'archive' ? ARCHIVED_AT : null,
        };
        records.set(id, next);
        return json(200, detail(next));
      }
      default:
        return null;
    }
  }

  const unexpected: string[] = [];
  const fetchMock = vi.fn((path: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const response = answer(method, path);
    if (!response) {
      unexpected.push(`${method} ${path}`);
      return Promise.reject(new Error(`Unexpected ${method} ${path}`));
    }
    return Promise.resolve(response);
  });
  vi.stubGlobal('fetch', fetchMock);
  return {
    unexpected,
    sent: (method: string) =>
      fetchMock.mock.calls
        .filter(([, init]) => (init?.method ?? 'GET') === method)
        .map(([path]) => path),
  };
}

const archiveTexts = t.patients.archive;
const restoreTexts = t.patients.restore;
const archivedTexts = t.patients.archived;

const lauraName = patientFullName(laura);
const archivedLaura = { ...laura, archivedAt: ARCHIVED_AT };

/** Opens «Más acciones» (the desktop menu) and returns it. */
async function openMenu() {
  const [trigger] = await screen.findAllByRole('button', {
    name: t.patients.moreActions,
  });
  fireEvent.click(trigger);
  return within(await screen.findByRole('menu'));
}

async function openArchiveDialog() {
  const menu = await openMenu();
  fireEvent.click(menu.getByRole('menuitem', { name: archiveTexts.action }));
  return within(
    await screen.findByRole('dialog', {
      name: archiveTexts.confirmTitle(lauraName),
    }),
  );
}

const namesInTable = () =>
  within(screen.getByRole('table'))
    .getAllByRole('rowheader')
    .map((cell) => within(cell).getByRole('link').textContent);

describe('archiving a patient', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks first, then lands on the list without the patient', async () => {
    const server = stubClinic();
    const { router } = openApp(`/patients/${laura.id}`);

    const dialog = await openArchiveDialog();
    expect(server.sent('POST')).not.toContain(
      `/api/clinic/patients/${laura.id}/archive`,
    );
    fireEvent.click(dialog.getByRole('button', { name: archiveTexts.confirm }));

    expect(
      await screen.findByText(archiveTexts.done(lauraName)),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/patients');
    expect(namesInTable()).toEqual([patientFullName(ana)]);
    expect(
      await screen.findByRole('link', {
        name: archivedTexts.linkWithCount(2),
      }),
    ).toHaveAttribute('href', '/patients/archivados');
    // The history entry outlives sign-out: an id, never a name.
    expect(JSON.stringify(router.state.location.state)).not.toContain('Laura');
    expect(server.unexpected).toEqual([]);
  });

  it('changes nothing when cancelled', async () => {
    const server = stubClinic();
    const { router } = openApp(`/patients/${laura.id}`);

    const dialog = await openArchiveDialog();
    fireEvent.click(dialog.getByRole('button', { name: archiveTexts.cancel }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(router.state.location.pathname).toBe(`/patients/${laura.id}`);
    expect(server.sent('POST')).not.toContain(
      `/api/clinic/patients/${laura.id}/archive`,
    );
  });

  it('stays on the profile and says so when the API fails', async () => {
    stubClinic({ failWrites: serverError });
    const { router } = openApp(`/patients/${laura.id}`);

    const dialog = await openArchiveDialog();
    fireEvent.click(dialog.getByRole('button', { name: archiveTexts.confirm }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      archiveTexts.failed,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/patients/${laura.id}`);
  });

  it('mentions the portal only when somebody has access', async () => {
    stubClinic({ accesses: [access] });
    openApp(`/patients/${laura.id}`);

    const dialog = await openArchiveDialog();
    expect(
      await dialog.findByText(archiveTexts.confirmPortal('female')),
    ).toBeInTheDocument();
  });

  it('says nothing about the portal when nobody has access', async () => {
    stubClinic();
    openApp(`/patients/${laura.id}`);
    // The card has loaded the (empty) accesses the dialog reads.
    await screen.findByText(t.portalAccess.nobodyYet(laura.firstName));

    const dialog = await openArchiveDialog();
    expect(
      dialog.queryByText(archiveTexts.confirmPortal('female')),
    ).not.toBeInTheDocument();
  });

  it('undoes it from the notice, without asking again', async () => {
    const server = stubClinic();
    openApp(`/patients/${laura.id}`);
    const dialog = await openArchiveDialog();
    fireEvent.click(dialog.getByRole('button', { name: archiveTexts.confirm }));
    await screen.findByText(archiveTexts.done(lauraName));

    fireEvent.click(screen.getByRole('button', { name: restoreTexts.action }));

    expect(
      await screen.findByText(restoreTexts.done(lauraName)),
    ).toBeInTheDocument();
    await waitFor(() => expect(namesInTable()).toContain(lauraName));
    expect(server.unexpected).toEqual([]);
  });

  it('refreshes Inicio', async () => {
    stubClinic();
    const { queryClient } = openApp(`/patients/${laura.id}`);
    const dialog = await openArchiveDialog();
    const { queryKey } = homeQueryOptions();
    queryClient.setQueryData(queryKey, home);

    fireEvent.click(dialog.getByRole('button', { name: archiveTexts.confirm }));
    await screen.findByText(archiveTexts.done(lauraName));

    expect(queryClient.getQueryState(queryKey)?.isInvalidated).toBe(true);
  });

  it('offers assistants only to edit', async () => {
    stubClinic({ role: 'assistant' });
    openApp(`/patients/${laura.id}`);

    const menu = await openMenu();
    expect(
      menu.getByRole('menuitem', { name: t.patients.editPatient }),
    ).toHaveAttribute('href', `/patients/${laura.id}/edit`);
    expect(
      menu.queryByRole('menuitem', { name: archiveTexts.action }),
    ).not.toBeInTheDocument();
  });

  it('opens the same actions in the phone sheet', async () => {
    stubClinic();
    openApp(`/patients/${laura.id}`);
    const triggers = await screen.findAllByRole('button', {
      name: t.patients.moreActions,
    });
    fireEvent.click(triggers[1]);

    const sheet = within(
      await screen.findByRole('dialog', { name: lauraName }),
    );
    expect(
      sheet.getByRole('link', { name: t.patients.editPatient }),
    ).toBeInTheDocument();
    fireEvent.click(sheet.getByRole('button', { name: archiveTexts.action }));

    expect(
      await screen.findByRole('dialog', {
        name: archiveTexts.confirmTitle(lauraName),
      }),
    ).toBeInTheDocument();
  });
});

describe('archived profile', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const banner = () =>
    screen.findByRole('region', { name: archivedTexts.banner });

  it('says so and shows the records without any way to edit them', async () => {
    stubClinic({ patients: [archivedLaura], accesses: [access] });
    openApp(`/patients/${laura.id}`);

    expect(await banner()).toHaveTextContent('10/12/2026');
    expect(
      await screen.findByText(
        t.portalAccess.pausedAccess(laura.firstName, 'female'),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(t.portalAccess.paused)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: archivedTexts.backToArchived }),
    ).toHaveAttribute('href', '/patients/archivados');
    for (const name of [
      t.patients.moreActions,
      t.portalAccess.inviteAnother,
      t.portalAccess.revokeOf(access.name),
    ]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    for (const name of [
      t.consultations.newConsultation,
      t.consultations.editOf('02/06/2026'),
    ]) {
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
    }
  });

  it('keeps the same for a patient without consultations', async () => {
    stubClinic({ patients: [archivedLaura], consultations: [] });
    openApp(`/patients/${laura.id}`);

    await banner();
    expect(screen.getAllByText(t.consultations.empty)).not.toHaveLength(0);
    expect(
      screen.queryByRole('link', { name: t.consultations.newConsultation }),
    ).not.toBeInTheDocument();
  });

  it('shows Control de medidas only to read', async () => {
    stubClinic({ patients: [archivedLaura] });
    openApp(`/patients/${laura.id}/control-medidas`);

    await screen.findByRole('heading', { name: t.consultations.records });
    for (const name of [
      t.consultations.newConsultation,
      t.consultations.editOf('02/06/2026'),
    ]) {
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
    }
  });

  it('shows the notes only to read', async () => {
    stubClinic({ patients: [archivedLaura] });
    openApp(`/patients/${laura.id}/notas`);

    expect(
      await screen.findByText('Prefiere las mañanas.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: t.notes.deleteOf('02/06/2026') }),
    ).not.toBeInTheDocument();
  });

  it('shows the nutrition history as text', async () => {
    stubClinic({ patients: [archivedLaura] });
    openApp(`/patients/${laura.id}/historia`);

    expect(await screen.findByText('Estreñimiento')).toBeInTheDocument();
    const { labels } = t.nutritionHistory.antecedents;
    expect(
      screen.getByText(labels.hypertension).parentElement,
    ).toHaveTextContent(t.common.yes);
    expect(screen.getByText(labels.diabetes).parentElement).toHaveTextContent(
      t.common.no,
    );
    expect(screen.queryByText(labels.stress)).not.toBeInTheDocument();
    expect(screen.getByText('Migraña')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: t.nutritionHistory.save }),
    ).not.toBeInTheDocument();
  });

  it.each(['edit', 'nueva-consulta', `consultas/${consultation.id}/editar`])(
    'sends a deep link to /%s to the profile',
    async (form) => {
      stubClinic({ patients: [archivedLaura] });
      const { router } = openApp(`/patients/${laura.id}/${form}`);

      await banner();
      expect(router.state.location.pathname).toBe(`/patients/${laura.id}`);
    },
  );

  it('restores the patient and stays on the profile', async () => {
    const server = stubClinic({ patients: [archivedLaura] });
    const { router } = openApp(`/patients/${laura.id}`);

    fireEvent.click(
      within(await banner()).getByRole('button', {
        name: restoreTexts.action,
      }),
    );
    const dialog = within(
      await screen.findByRole('dialog', {
        name: restoreTexts.confirmTitle(lauraName),
      }),
    );
    fireEvent.click(dialog.getByRole('button', { name: restoreTexts.action }));

    expect(
      await screen.findByText(restoreTexts.done(lauraName)),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: archivedTexts.banner }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: t.consultations.newConsultation }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/patients/${laura.id}`);
    expect(server.unexpected).toEqual([]);
  });

  it('keeps the archived state when restoring fails', async () => {
    stubClinic({ patients: [archivedLaura], failWrites: serverError });
    openApp(`/patients/${laura.id}`);

    fireEvent.click(
      within(await banner()).getByRole('button', {
        name: restoreTexts.action,
      }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.click(dialog.getByRole('button', { name: restoreTexts.action }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      restoreTexts.failed,
    );
    expect(await banner()).toBeInTheDocument();
  });

  it('tells assistants who can restore, without the button', async () => {
    stubClinic({ role: 'assistant', patients: [archivedLaura] });
    openApp(`/patients/${laura.id}`);

    const region = within(await banner());
    expect(
      region.getByText(archivedTexts.bannerReadOnly('female')),
    ).toBeInTheDocument();
    expect(region.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('ArchivedPatients', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const restoreButtons = (name: string) =>
    screen.findAllByRole('button', { name: restoreTexts.actionOf(name) });

  it('lists the archived patients with the day they were archived', async () => {
    stubClinic({ patients: [archivedLaura, pedro, ana] });
    openApp('/patients/archivados');

    await screen.findByRole('heading', { name: archivedTexts.title });
    expect(namesInTable()).toEqual([lauraName, patientFullName(pedro)]);
    expect(
      screen.getByText(`${archivedTexts.count(2)} · ${archivedTexts.hint}`),
    ).toBeInTheDocument();
    // The cards agree with the patient: «Archivada» and «Archivado».
    expect(screen.getByText(/Archivada el 10\/12\/2026/)).toBeInTheDocument();
    expect(screen.getByText(/Archivado el 15\/08\/2026/)).toBeInTheDocument();
  });

  it('restores one after asking and stays on the list', async () => {
    const server = stubClinic({ patients: [archivedLaura, pedro] });
    const { router } = openApp('/patients/archivados');

    fireEvent.click((await restoreButtons(lauraName))[0]);
    const dialog = within(
      await screen.findByRole('dialog', {
        name: restoreTexts.confirmTitle(lauraName),
      }),
    );
    expect(server.sent('POST')).toEqual([]);
    fireEvent.click(dialog.getByRole('button', { name: restoreTexts.action }));

    expect(
      await screen.findByText(restoreTexts.done(lauraName)),
    ).toBeInTheDocument();
    expect(namesInTable()).toEqual([patientFullName(pedro)]);
    expect(router.state.location.pathname).toBe('/patients/archivados');
    expect(server.unexpected).toEqual([]);
  });

  it('keeps the patient listed when restoring fails', async () => {
    stubClinic({ patients: [archivedLaura], failWrites: serverError });
    openApp('/patients/archivados');

    fireEvent.click((await restoreButtons(lauraName))[0]);
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.click(dialog.getByRole('button', { name: restoreTexts.action }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      restoreTexts.failed,
    );
    expect(namesInTable()).toEqual([lauraName]);
  });

  it('shows the designed empty state', async () => {
    stubClinic({ patients: [ana] });
    openApp('/patients/archivados');

    expect(
      await screen.findByRole('heading', { name: archivedTexts.emptyTitle }),
    ).toBeInTheDocument();
    expect(screen.getByText(archivedTexts.none)).toBeInTheDocument();
  });

  it('is only to read for assistants', async () => {
    stubClinic({ role: 'assistant', patients: [archivedLaura] });
    openApp('/patients/archivados');

    expect(
      await screen.findByText(
        `${archivedTexts.count(1)} · ${archivedTexts.hintReadOnly}`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: restoreTexts.actionOf(lauraName) }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: t.patients.viewProfileOf(lauraName) }),
    ).toHaveAttribute('href', `/patients/${laura.id}`);
  });
});
