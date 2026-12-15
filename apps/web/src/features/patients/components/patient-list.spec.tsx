import type { PatientListItem } from '@nutri/schemas';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { t } from '@/i18n';
import { patientListQueryOptions } from '../api';
import { PatientList } from './patient-list';

function item(
  id: string,
  firstName: string,
  lastName: string,
  summary: Partial<PatientListItem> = {},
): PatientListItem {
  return {
    id: `00000000-0000-4000-8000-00000000000${id}`,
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
    ...summary,
  };
}

// Most recent consultation first, as the API orders them (#77).
const ana = item('1', 'Ana', 'Pérez', {
  lastConsultation: { date: '2026-10-04', weightKg: 58.4 },
  currentWeight: 58.4,
  trendWeightKg: 1.3,
});
const jose = item('2', 'José', 'Blanco', {
  lastConsultation: { date: '2026-09-28', weightKg: 81 },
  currentWeight: 81,
  trendWeightKg: -1.6,
});
const laura = item('3', 'Laura', 'Méndez', {
  lastConsultation: { date: '2026-06-02', weightKg: 66.9 },
  currentWeight: 66.9,
  trendWeightKg: null,
});
const nuevo = item('4', 'Mateo', 'Herrera');

/** Answers the list endpoint: the whole list, or `searches[q]` for `?q=`. */
function stubPatients(searches: Record<string, PatientListItem[]> = {}) {
  const fetchMock = vi.fn((path: string) => {
    const url = new URL(path, 'http://localhost');
    if (url.searchParams.get('status') === 'archived') {
      return Promise.resolve(new Response('[]'));
    }
    const q = url.searchParams.get('q');
    const body = q === null ? [ana, jose, laura, nuevo] : (searches[q] ?? []);
    return Promise.resolve(new Response(JSON.stringify(body)));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function searchesSent(fetchMock: ReturnType<typeof stubPatients>) {
  return fetchMock.mock.calls
    .map(([path]) => new URL(path, 'http://localhost').searchParams.get('q'))
    .filter((q) => q !== null);
}

function renderPatientList(patients: PatientListItem[]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  // The route loader fills the unfiltered list before the page renders.
  queryClient.setQueryData(patientListQueryOptions().queryKey, patients);

  const rootRoute = createRootRoute();
  const listRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: PatientList,
  });
  const detailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/patients/$patientId',
  });
  const newRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/patients/new',
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([listRoute, detailRoute, newRoute]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

const cards = () => screen.getByRole('list');
const table = () => screen.getByRole('table');

describe('PatientList', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('counts the patients and says how they are ordered', async () => {
    stubPatients();
    renderPatientList([ana, jose, laura, nuevo]);

    expect(
      await screen.findByText(t.patients.listCount(4)),
    ).toBeInTheDocument();
  });

  it('keeps the API order: most recent consultation first', async () => {
    stubPatients();
    renderPatientList([ana, jose, laura, nuevo]);

    await screen.findByText(t.patients.listCount(4));
    const names = within(table())
      .getAllByRole('rowheader')
      .map((cell) => cell.textContent);
    expect(names).toEqual([
      'APAna Pérez',
      'JBJosé Blanco',
      'LMLaura Méndez',
      'MHMateo Herrera',
    ]);
  });

  it('shows weight and trend on each phone card, linked to the profile', async () => {
    stubPatients();
    renderPatientList([ana, jose, laura, nuevo]);

    const card = await within(await screen.findByRole('list')).findByRole(
      'link',
      { name: /Ana Pérez/ },
    );
    expect(card).toHaveAttribute('href', `/patients/${ana.id}`);
    expect(card).toHaveTextContent('58,4 kg');
    expect(card).toHaveTextContent(t.trend.up('1,3 kg'));
    expect(
      within(cards()).getByRole('link', { name: /José/ }),
    ).toHaveTextContent(t.trend.down('1,6 kg'));
  });

  it('shows no trend chip without two consultations', async () => {
    stubPatients();
    renderPatientList([laura, nuevo]);

    const lauraCard = await within(await screen.findByRole('list')).findByRole(
      'link',
      { name: /Laura/ },
    );
    expect(lauraCard).toHaveTextContent('66,9 kg');
    expect(lauraCard).not.toHaveTextContent(/Subió|Bajó|Sin cambio/);
    expect(
      within(cards()).getByRole('link', { name: /Mateo/ }),
    ).toHaveTextContent(t.patients.noConsultations);

    const lauraRow = within(table()).getByRole('row', { name: /Laura/ });
    expect(lauraRow).toHaveTextContent(t.common.notAvailable);
  });

  it('switches cards for a table at the desktop breakpoint', async () => {
    stubPatients();
    renderPatientList([ana]);

    await screen.findByText(t.patients.listCount(1));
    expect(cards()).toHaveClass('md:hidden');
    expect(table().closest('div')).toHaveClass('hidden', 'md:block');
    expect(
      within(table())
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual([
      t.patients.columns.patient,
      t.patients.columns.age,
      t.patients.columns.lastConsultation,
      t.patients.columns.currentWeight,
      t.patients.columns.trend,
    ]);
  });

  it('reaches every profile from the table with focusable links', async () => {
    stubPatients();
    renderPatientList([ana]);

    const row = await within(await screen.findByRole('table')).findByRole(
      'row',
      { name: /Ana Pérez/ },
    );
    const links = within(row).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      `/patients/${ana.id}`,
      `/patients/${ana.id}`,
    ]);
    expect(
      within(row).getByRole('link', {
        name: t.patients.viewProfileOf('Ana Pérez'),
      }),
    ).toBeInTheDocument();
  });

  it('searches on the server once typing pauses', async () => {
    const fetchMock = stubPatients({ ana: [ana] });
    renderPatientList([ana, jose, laura, nuevo]);

    const search = await screen.findByRole('searchbox', {
      name: t.patients.search,
    });
    fireEvent.change(search, { target: { value: 'a' } });
    fireEvent.change(search, { target: { value: 'an' } });
    fireEvent.change(search, { target: { value: 'ana ' } });

    expect(
      await screen.findByText(t.patients.searchCount(1, 'ana')),
    ).toBeInTheDocument();
    expect(searchesSent(fetchMock)).toEqual(['ana']);
    expect(within(table()).getAllByRole('rowheader')).toHaveLength(1);
  });

  it('shows the designed empty state when nothing matches', async () => {
    stubPatients();
    renderPatientList([ana]);

    fireEvent.change(
      await screen.findByRole('searchbox', { name: t.patients.search }),
      { target: { value: 'zz' } },
    );

    expect(
      await screen.findByText(t.patients.noMatches('zz')),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('goes back to the whole list when the search is cleared', async () => {
    stubPatients({ ana: [ana] });
    renderPatientList([ana, jose, laura, nuevo]);

    const search = await screen.findByRole('searchbox', {
      name: t.patients.search,
    });
    fireEvent.change(search, { target: { value: 'ana' } });
    await screen.findByText(t.patients.searchCount(1, 'ana'));
    fireEvent.change(search, { target: { value: '' } });

    expect(
      await screen.findByText(t.patients.listCount(4)),
    ).toBeInTheDocument();
  });

  it('links to the new patient page', async () => {
    stubPatients();
    renderPatientList([ana]);

    const links = await screen.findAllByRole('link', {
      name: t.patients.newPatient,
    });
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link).toHaveAttribute('href', '/patients/new');
    }
  });

  it('shows the empty state when the clinic has no patients', async () => {
    stubPatients();
    renderPatientList([]);

    expect(await screen.findByText(t.patients.empty)).toBeInTheDocument();
    expect(screen.getByText(t.patients.listCount(0))).toBeInTheDocument();
  });
});
