import type { AuthMe, Consultation, Patient } from '@nutri/schemas';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { t } from '@/i18n';
import { formatDate, formatSignedQuantity } from '@/lib/format';
import { todayIn } from '@/lib/time-zone';
import { apiError, json, openApp } from '../../auth/testing';

const staff: AuthMe = {
  user: {
    id: '00000000-0000-4000-8000-0000000000aa',
    name: 'Carmen Rojas',
    email: 'carmen@example.com',
    emailVerified: true,
  },
  memberships: [
    {
      clinicId: '00000000-0000-4000-8000-000000000002',
      clinicName: 'Nutrición Rojas',
      timeZone: 'America/Caracas',
      role: 'owner',
    },
  ],
  signInMethods: ['password'],
  portalAccessEnded: false,
  patientAccess: [],
};

const patient: Patient = {
  id: '00000000-0000-4000-8000-000000000001',
  firstName: 'María',
  lastName: 'Gómez',
  birthDate: '1988-03-14',
  sex: 'female',
  phone: null,
  address: null,
  archivedAt: null,
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-01T10:00:00.000Z',
};

const base = {
  patientId: patient.id,
  heightM: 1.62,
  armCm: null,
  legCm: null,
  hipCm: null,
  createdAt: '2026-10-25T10:00:00.000Z',
  updatedAt: '2026-10-25T10:00:00.000Z',
};

const older: Consultation = {
  ...base,
  id: '00000000-0000-4000-8000-0000000000c1',
  date: '2026-10-25',
  time: null,
  type: 'first',
  weightKg: 70.5,
  waistCm: 85,
  notes: null,
};

const newer: Consultation = {
  ...base,
  id: '00000000-0000-4000-8000-0000000000c2',
  date: '2026-11-10',
  time: '10:30',
  type: 'follow_up',
  weightKg: 69,
  waistCm: 83,
  notes: 'Nota',
  createdAt: '2026-11-10T10:00:00.000Z',
  updatedAt: '2026-11-10T10:00:00.000Z',
};

const createdId = '00000000-0000-4000-8000-0000000000c9';

/**
 * Method-aware stub with a mutable list: the refetch after a save (query
 * invalidation) answers with the record the POST/PATCH just wrote.
 */
function stubConsultationsApi({
  list = [older],
  post,
  patch,
  remove,
}: {
  list?: Consultation[];
  post?: () => Response;
  patch?: () => Response;
  remove?: () => Response;
} = {}) {
  const currentList = [...list];
  const fetchMock = vi.fn((path: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(init.body as string) as object) : {};
    const consultationsPath = `/api/clinic/patients/${patient.id}/consultations`;
    const respond = (() => {
      if (path === '/api/auth/me') return json(200, staff);
      if (path === '/api/auth/config')
        return json(200, { emailAuthEnabled: true });
      if (path === `/api/clinic/patients/${patient.id}` && method === 'GET')
        return json(200, patient);
      if (path === consultationsPath && method === 'GET')
        return json(200, currentList);
      if (path === `/api/clinic/patients/${patient.id}/history`)
        return json(200, { history: null });
      if (path === `/api/clinic/patients/${patient.id}/portal-access`)
        return json(200, []);
      if (path === `/api/clinic/patients/${patient.id}/portal-invitations`)
        return json(200, { invitation: null });
      if (path === consultationsPath && method === 'POST') {
        if (post) return post();
        const created = {
          ...older,
          ...body,
          id: createdId,
        } as Consultation;
        currentList.unshift(created);
        return json(201, created);
      }
      if (path.startsWith(consultationsPath) && method === 'PATCH') {
        if (patch) return patch();
        const id = path.slice(`${consultationsPath}/`.length);
        const index = currentList.findIndex((c) => c.id === id);
        if (index === -1) return json(404, apiError(404, 'NOT_FOUND'));
        currentList[index] = { ...currentList[index], ...body };
        return json(200, currentList[index]);
      }
      if (path.startsWith(consultationsPath) && method === 'DELETE') {
        if (remove) return remove();
        const id = path.slice(`${consultationsPath}/`.length);
        const index = currentList.findIndex((c) => c.id === id);
        if (index === -1) return json(404, apiError(404, 'NOT_FOUND'));
        currentList.splice(index, 1);
        return new Response(null, { status: 204 });
      }
      return null;
    })();
    return respond
      ? Promise.resolve(respond)
      : Promise.reject(new Error(`Unexpected request to ${method} ${path}`));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function bodiesOf(fetchMock: ReturnType<typeof stubConsultationsApi>) {
  return fetchMock.mock.calls
    .filter((call) => {
      const [, init] = call as unknown as [string, RequestInit];
      return init?.body !== undefined;
    })
    .map((call) => {
      const init = (call as unknown as [string, RequestInit])[1];
      return JSON.parse(init.body as string) as unknown;
    });
}

const dateField = () => screen.getByLabelText(t.consultations.date);
const timeField = () => screen.getByLabelText(t.consultations.time);
const weightField = () => screen.getByLabelText(t.consultations.weight);
const heightField = () => screen.getByLabelText(t.consultations.height);
const waistField = () => screen.getByLabelText(t.consultations.waist);
const notesField = () => screen.getByLabelText(t.consultations.notes);
const saveButton = () =>
  screen.getByRole('button', { name: t.consultations.saveConsultation });
const deleteButton = () =>
  screen.getByRole('button', { name: t.consultations.delete });

function deleteCalls(fetchMock: ReturnType<typeof stubConsultationsApi>) {
  return fetchMock.mock.calls
    .map((call) => call as unknown as [string, RequestInit | undefined])
    .filter(([, init]) => init?.method === 'DELETE')
    .map(([path]) => path);
}

async function openDeleteDialog() {
  await screen.findByRole('heading', {
    name: t.consultations.editOf(formatDate(newer.date)),
  });
  fireEvent.click(deleteButton());
  return screen.findByRole('dialog', {
    name: t.consultations.deleteTitle(formatDate(newer.date)),
  });
}

/** Fixes «now» (only `Date`, so `findBy*` still runs on real timers). */
function freezeDate(iso: string) {
  vi.useFakeTimers({ now: new Date(iso), toFake: ['Date'] });
}

function type(field: HTMLElement, value: string) {
  fireEvent.change(field, { target: { value } });
}

describe('ConsultationForm', () => {
  beforeEach(() => {
    vi.stubGlobal('scrollTo', vi.fn());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('creates a consultation with live diffs and lands on the profile', async () => {
    // 10:05 in Caracas.
    freezeDate('2026-12-10T14:05:00.000Z');
    const fetchMock = stubConsultationsApi();
    openApp(`/patients/${patient.id}/nueva-consulta`);
    await screen.findByRole('heading', {
      name: t.consultations.newConsultation,
    });

    // Date defaults to today, the previous values are the hints, and saving
    // waits for the weight.
    expect(dateField()).toHaveValue('10/12/2026');
    expect(timeField()).toHaveValue('10:05');
    expect(
      screen.getByText(t.consultations.previous('70,5 kg')),
    ).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
    expect(
      screen.getByText(t.consultations.weightRequired),
    ).toBeInTheDocument();

    // The live diff reads the draft against the latest consultation.
    type(weightField(), '68,5');
    expect(saveButton()).toBeEnabled();
    expect(
      screen.getByText(formatSignedQuantity(-2, 'weight')),
    ).toBeInTheDocument();

    type(heightField(), '162');
    type(waistField(), '80');
    type(notesField(), 'Todo bien');
    fireEvent.click(saveButton());

    expect(await screen.findByText(t.consultations.saved)).toBeInTheDocument();
    expect(bodiesOf(fetchMock)).toEqual([
      {
        date: '2026-12-10',
        time: '10:05',
        weightKg: 68.5,
        heightM: 1.62,
        armCm: null,
        waistCm: 80,
        legCm: null,
        hipCm: null,
        notes: 'Todo bien',
      },
    ]);
    // The profile lists the new consultation first.
    const section = screen
      .getByRole('heading', { name: t.consultations.listTitle })
      .closest('section') as HTMLElement;
    const items = within(section).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('10/12/2026');
    expect(items[0]).toHaveTextContent('10:05');
  });

  it('resets the date to today with the shortcut', async () => {
    stubConsultationsApi();
    openApp(`/patients/${patient.id}/nueva-consulta`);
    await screen.findByRole('heading', {
      name: t.consultations.newConsultation,
    });

    type(dateField(), '01/01/2020');
    fireEvent.click(
      screen.getByRole('button', { name: t.consultations.today }),
    );

    expect(dateField()).toHaveValue(formatDate(todayIn('America/Caracas')));
  });

  it("takes today from the clinic's zone and refuses a later date", async () => {
    // 23:30 on the 10th in Caracas: the 11th is still tomorrow there,
    // although it is already the date in UTC.
    freezeDate('2026-12-11T03:30:00.000Z');
    stubConsultationsApi();
    openApp(`/patients/${patient.id}/nueva-consulta`);
    await screen.findByRole('heading', {
      name: t.consultations.newConsultation,
    });
    expect(dateField()).toHaveValue('10/12/2026');
    expect(timeField()).toHaveValue('23:30');
    type(weightField(), '68,5');
    expect(saveButton()).toBeEnabled();

    type(dateField(), '11/12/2026');

    expect(saveButton()).toBeDisabled();
    expect(dateField()).toHaveAccessibleDescription(t.consultations.dateFuture);
  });

  it('offers the hour only for today, until the user types one', async () => {
    freezeDate('2026-12-10T14:05:00.000Z');
    const fetchMock = stubConsultationsApi();
    openApp(`/patients/${patient.id}/nueva-consulta`);
    await screen.findByRole('heading', {
      name: t.consultations.newConsultation,
    });
    const today = screen.getByRole('button', { name: t.consultations.today });

    // «Now» is not when a past consultation took place.
    type(dateField(), '09/12/2026');
    expect(timeField()).toHaveValue('');
    // «Hoy» offers the hour of the click, not of when the page opened.
    vi.setSystemTime(new Date('2026-12-10T14:20:00.000Z'));
    fireEvent.click(today);
    expect(timeField()).toHaveValue('10:20');

    // A typed hour stays whatever the date, and is shown as it was read.
    type(timeField(), '915');
    fireEvent.blur(timeField());
    expect(timeField()).toHaveValue('09:15');
    type(dateField(), '09/12/2026');
    expect(timeField()).toHaveValue('09:15');
    fireEvent.click(today);
    expect(timeField()).toHaveValue('09:15');

    // Clearing it counts as a choice: it is saved without an hour.
    type(timeField(), '');
    fireEvent.click(today);
    expect(timeField()).toHaveValue('');
    type(weightField(), '68,5');
    fireEvent.click(saveButton());
    await screen.findByText(t.consultations.saved);
    expect(bodiesOf(fetchMock)).toEqual([
      expect.objectContaining({ date: '2026-12-10', time: null }),
    ]);
  });

  it('refuses an unreadable hour, explained once the field is left', async () => {
    stubConsultationsApi();
    openApp(`/patients/${patient.id}/nueva-consulta`);
    await screen.findByRole('heading', {
      name: t.consultations.newConsultation,
    });
    type(weightField(), '68,5');

    type(timeField(), '25:00');
    expect(saveButton()).toBeDisabled();
    expect(timeField()).not.toBeInvalid();
    fireEvent.blur(timeField());
    expect(timeField()).toHaveAccessibleDescription(
      t.consultations.timeInvalid,
    );

    type(timeField(), '23:59');
    expect(timeField()).not.toBeInvalid();
    expect(saveButton()).toBeEnabled();
  });

  it('hides the live diff for an hour before the previous consultation', async () => {
    stubConsultationsApi({ list: [newer, older] });
    openApp(`/patients/${patient.id}/nueva-consulta`);
    await screen.findByRole('heading', {
      name: t.consultations.newConsultation,
    });
    type(dateField(), formatDate(newer.date));
    type(weightField(), '68');

    type(timeField(), '11:00');
    expect(
      screen.getByText(formatSignedQuantity(-1, 'weight')),
    ).toBeInTheDocument();

    type(timeField(), '09:00');
    expect(
      screen.queryByText(formatSignedQuantity(-1, 'weight')),
    ).not.toBeInTheDocument();
  });

  it('keeps the hour empty when editing a consultation without one', async () => {
    const fetchMock = stubConsultationsApi({ list: [newer, older] });
    openApp(`/patients/${patient.id}/consultas/${older.id}/editar`);
    await screen.findByRole('heading', {
      name: t.consultations.editOf(formatDate(older.date)),
    });
    expect(timeField()).toHaveValue('');

    type(weightField(), '70');
    fireEvent.click(saveButton());

    await screen.findByText(t.consultations.saved);
    expect(bodiesOf(fetchMock)).toEqual([
      expect.objectContaining({ date: older.date, time: null, weightKg: 70 }),
    ]);
  });

  it('links cancel back to the profile without writing', async () => {
    const fetchMock = stubConsultationsApi();
    openApp(`/patients/${patient.id}/nueva-consulta`);
    await screen.findByRole('heading', {
      name: t.consultations.newConsultation,
    });

    expect(
      screen.getByRole('link', { name: t.consultations.cancel }),
    ).toHaveAttribute('href', `/patients/${patient.id}`);
    expect(bodiesOf(fetchMock)).toEqual([]);
  });

  it('edits a consultation against the one before it', async () => {
    const fetchMock = stubConsultationsApi({ list: [newer, older] });
    openApp(`/patients/${patient.id}/consultas/${newer.id}/editar`);
    await screen.findByRole('heading', {
      name: t.consultations.editOf(formatDate(newer.date)),
    });

    expect(weightField()).toHaveValue('69,0');
    expect(notesField()).toHaveValue('Nota');
    expect(timeField()).toHaveValue('10:30');
    // The hints come from the older consultation, not from the edited one.
    expect(
      screen.getByText(t.consultations.previous('70,5 kg')),
    ).toBeInTheDocument();

    type(weightField(), '68');
    fireEvent.click(saveButton());

    expect(await screen.findByText(t.consultations.saved)).toBeInTheDocument();
    expect(bodiesOf(fetchMock)).toEqual([
      {
        date: '2026-11-10',
        time: '10:30',
        weightKg: 68,
        heightM: 1.62,
        armCm: null,
        waistCm: 83,
        legCm: null,
        hipCm: null,
        notes: 'Nota',
      },
    ]);
  });

  it('shows an alert when the API rejects the save', async () => {
    stubConsultationsApi({
      post: () => json(500, apiError(500, 'INTERNAL_ERROR')),
    });
    openApp(`/patients/${patient.id}/nueva-consulta`);
    await screen.findByRole('heading', {
      name: t.consultations.newConsultation,
    });

    type(weightField(), '68,5');
    fireEvent.click(saveButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      t.consultations.saveFailed,
    );
  });

  it('offers no delete while creating', async () => {
    stubConsultationsApi();
    openApp(`/patients/${patient.id}/nueva-consulta`);
    await screen.findByRole('heading', {
      name: t.consultations.newConsultation,
    });

    expect(
      screen.queryByRole('button', { name: t.consultations.delete }),
    ).not.toBeInTheDocument();
  });

  it('deletes a consultation after confirming and lands on the profile', async () => {
    const fetchMock = stubConsultationsApi({ list: [newer, older] });
    openApp(`/patients/${patient.id}/consultas/${newer.id}/editar`);

    const dialog = await openDeleteDialog();
    expect(dialog).toHaveTextContent(t.consultations.deleteDescription);
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.consultations.delete }),
    );

    expect(
      await screen.findByText(t.consultations.deleted),
    ).toBeInTheDocument();
    expect(deleteCalls(fetchMock)).toEqual([
      `/api/clinic/patients/${patient.id}/consultations/${newer.id}`,
    ]);
    // The profile refetched: only the older consultation is left.
    const section = screen
      .getByRole('heading', { name: t.consultations.listTitle })
      .closest('section') as HTMLElement;
    const items = within(section).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent(formatDate(older.date));
    expect(section).not.toHaveTextContent(formatDate(newer.date));
  });

  it('closes the confirmation on cancel without deleting', async () => {
    const fetchMock = stubConsultationsApi({ list: [newer, older] });
    openApp(`/patients/${patient.id}/consultas/${newer.id}/editar`);

    const dialog = await openDeleteDialog();
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.consultations.cancel }),
    );

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(deleteCalls(fetchMock)).toEqual([]);
    expect(
      screen.getByRole('heading', {
        name: t.consultations.editOf(formatDate(newer.date)),
      }),
    ).toBeInTheDocument();
  });

  it('stays on the form with an alert when the delete fails', async () => {
    stubConsultationsApi({
      list: [newer, older],
      remove: () => json(500, apiError(500, 'INTERNAL_ERROR')),
    });
    openApp(`/patients/${patient.id}/consultas/${newer.id}/editar`);

    const dialog = await openDeleteDialog();
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.consultations.delete }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      t.consultations.deleteFailed,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: t.consultations.editOf(formatDate(newer.date)),
      }),
    ).toBeInTheDocument();
  });

  it('answers not found for a consultation outside the list', async () => {
    stubConsultationsApi();
    openApp(
      `/patients/${patient.id}/consultas/00000000-0000-4000-8000-0000000000ff/editar`,
    );

    expect(
      await screen.findByText(t.consultations.notFound),
    ).toBeInTheDocument();
  });
});
