import type { AuthMe, Note, Patient } from '@nutri/schemas';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { t } from '@/i18n';
import { json, openApp } from '@/features/auth/testing';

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

const notesPath = `/api/clinic/patients/${patient.id}/notes`;

function makeNote(id: string, body: string): Note {
  return {
    id,
    patientId: patient.id,
    body,
    createdAt: '2026-11-10T15:00:00.000Z',
    updatedAt: '2026-11-10T15:00:00.000Z',
  };
}

/**
 * Notes share one path across GET/POST/DELETE, so the mock discriminates
 * by method and keeps a mutable list, like the database would.
 */
function stubNotesApi(initialNotes: Note[] = []) {
  let notes = initialNotes;
  let nextId = 100;
  const fetchMock = vi.fn((path: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (path === '/api/auth/me') {
      return Promise.resolve(json(200, staff));
    }
    if (path === '/api/auth/config') {
      return Promise.resolve(json(200, { emailAuthEnabled: true }));
    }
    if (path === `/api/clinic/patients/${patient.id}`) {
      return Promise.resolve(json(200, patient));
    }
    if (path === notesPath && method === 'GET') {
      return Promise.resolve(json(200, notes));
    }
    if (path === notesPath && method === 'POST') {
      const body = (JSON.parse(String(init?.body)) as { body: string }).body;
      const note = makeNote(
        `00000000-0000-4000-8000-${String(nextId).padStart(12, '0')}`,
        body,
      );
      nextId += 1;
      notes = [note, ...notes];
      return Promise.resolve(json(201, note));
    }
    if (path.startsWith(`${notesPath}/`) && method === 'DELETE') {
      const id = path.slice(notesPath.length + 1);
      notes = notes.filter((note) => note.id !== id);
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return Promise.reject(new Error(`Unexpected request ${method} ${path}`));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function writeNote(text: string) {
  fireEvent.change(screen.getByLabelText(t.notes.newNote), {
    target: { value: text },
  });
}

function saveNote() {
  fireEvent.click(screen.getByRole('button', { name: t.notes.save }));
}

/** The notes section; scopes `listitem` away from the navigation lists. */
function notesRegion() {
  return within(screen.getByRole('region', { name: t.profileTabs.notes }));
}

async function openNotesTab(fetchMock: ReturnType<typeof stubNotesApi>) {
  openApp(`/patients/${patient.id}/notas`);
  await screen.findByLabelText(t.notes.newNote);
  return fetchMock;
}

describe('NotesTab', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists the notes most recent first', async () => {
    const fetchMock = stubNotesApi([
      makeNote('00000000-0000-4000-8000-000000000002', 'Nota más reciente'),
      makeNote('00000000-0000-4000-8000-000000000001', 'Nota más antigua'),
    ]);
    await openNotesTab(fetchMock);

    const items = notesRegion().getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Nota más reciente');
    expect(items[1]).toHaveTextContent('Nota más antigua');
    expect(items[0]).toHaveTextContent('10/11/2026');
  });

  it('creates a note and shows it on top of the list', async () => {
    const fetchMock = stubNotesApi([
      makeNote('00000000-0000-4000-8000-000000000001', 'Nota existente'),
    ]);
    await openNotesTab(fetchMock);

    writeNote('Lleva plan 2026 · fase 2');
    saveNote();

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([path, init]) => path === notesPath && init?.method === 'POST',
        ),
      ).toBe(true);
    });
    await waitFor(() => {
      const items = notesRegion().getAllByRole('listitem');
      expect(items[0]).toHaveTextContent('Lleva plan 2026 · fase 2');
    });
    expect(screen.getByText(t.notes.saved)).toBeInTheDocument();
  });

  it('requires a body before saving', async () => {
    const fetchMock = stubNotesApi();
    await openNotesTab(fetchMock);

    saveNote();

    expect(await screen.findByText(t.notes.bodyRequired)).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([path, init]) => path === notesPath && init?.method === 'POST',
      ),
    ).toBe(false);
  });

  it('asks for confirmation and removes the note on confirm', async () => {
    const note = makeNote(
      '00000000-0000-4000-8000-000000000001',
      'Nota a eliminar',
    );
    const fetchMock = stubNotesApi([note]);
    await openNotesTab(fetchMock);

    fireEvent.click(
      screen.getByRole('button', { name: t.notes.deleteOf('10/11/2026') }),
    );
    expect(await screen.findByText(t.notes.deleteTitle)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: t.notes.delete }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([path, init]) =>
            path === `${notesPath}/${note.id}` && init?.method === 'DELETE',
        ),
      ).toBe(true);
    });
    await waitFor(() => {
      expect(screen.queryByText('Nota a eliminar')).not.toBeInTheDocument();
    });
  });

  it('keeps the note when the delete is cancelled', async () => {
    const fetchMock = stubNotesApi([
      makeNote('00000000-0000-4000-8000-000000000001', 'Nota que se queda'),
    ]);
    await openNotesTab(fetchMock);

    fireEvent.click(
      screen.getByRole('button', { name: t.notes.deleteOf('10/11/2026') }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: t.consultations.cancel }),
    );

    expect(
      fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE'),
    ).toBe(false);
    expect(screen.getByText('Nota que se queda')).toBeInTheDocument();
  });

  it('shows an error notice when saving fails', async () => {
    const notes: Note[] = [];
    const fetchMock = vi.fn((path: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (path === '/api/auth/me') {
        return Promise.resolve(json(200, staff));
      }
      if (path === '/api/auth/config') {
        return Promise.resolve(json(200, { emailAuthEnabled: true }));
      }
      if (path === `/api/clinic/patients/${patient.id}`) {
        return Promise.resolve(json(200, patient));
      }
      if (path === notesPath && method === 'POST') {
        return Promise.resolve(
          json(500, { statusCode: 500, message: 'INTERNAL_ERROR' }),
        );
      }
      if (path === notesPath && method === 'GET') {
        return Promise.resolve(json(200, notes));
      }
      return Promise.reject(new Error(`Unexpected request ${method} ${path}`));
    });
    vi.stubGlobal('fetch', fetchMock);
    await openNotesTab(fetchMock);

    writeNote('No se va a guardar');
    saveNote();

    expect(await screen.findByText(t.notes.createFailed)).toBeInTheDocument();
    expect(notes).toHaveLength(0);
  });

  it('shows the internal empty state without notes', async () => {
    const fetchMock = stubNotesApi();
    await openNotesTab(fetchMock);

    expect(await screen.findByText(t.notes.empty)).toBeInTheDocument();
  });
});
