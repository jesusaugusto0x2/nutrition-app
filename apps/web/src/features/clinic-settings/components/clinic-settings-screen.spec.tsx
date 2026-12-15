import type { AuthMe, Home, MembershipRole } from '@nutri/schemas';
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { authKeys } from '@/features/auth/api';
import {
  apiError,
  bodiesOf,
  freezeClock,
  json,
  openApp,
  stubApi,
} from '@/features/auth/testing';
import { t } from '@/i18n';

const SETTINGS = '/api/clinic/settings';
const { picker, confirm } = t.clinicSettings;

function me(role: MembershipRole, timeZone: string): AuthMe {
  return {
    user: {
      id: '00000000-0000-4000-8000-000000000001',
      email: 'carmen.rojas@example.com',
      name: 'Carmen Rojas',
      emailVerified: true,
    },
    memberships: [
      {
        clinicId: '00000000-0000-4000-8000-000000000002',
        clinicName: 'Nutrición Rojas',
        role,
        timeZone,
      },
    ],
    signInMethods: ['password'],
    patientAccess: [],
    portalAccessEnded: false,
  };
}

const home = (date: string): Home => ({
  date,
  todayConsultations: [],
  todayCount: 0,
  recentPatients: [],
  patientCount: 0,
});

/** The API with one clinic, whose zone the `PATCH` really changes. */
function openSettings({
  role = 'owner',
  timeZone = 'America/Caracas',
  patch,
  url = '/consultorio',
}: {
  role?: MembershipRole;
  timeZone?: string;
  /** Answers the `PATCH` instead of saving. */
  patch?: () => Response | null;
  url?: string;
} = {}) {
  let saved = timeZone;
  const fetchMock = stubApi({
    '/api/auth/me': () => json(200, me(role, saved)),
    '/api/clinic/home': () =>
      json(200, home(saved === 'Europe/Madrid' ? '2026-12-11' : '2026-12-10')),
    [SETTINGS]: () => {
      const answer = patch?.();
      if (answer) {
        return answer;
      }
      const bodies = bodiesOf(fetchMock, SETTINGS) as { timeZone: string }[];
      saved = bodies[bodies.length - 1].timeZone;
      return json(200, { timeZone: saved });
    },
  });
  return { fetchMock, ...openApp(url) };
}

const changeButton = () =>
  screen.findByRole('button', { name: t.clinicSettings.change });

async function openPicker() {
  fireEvent.click(await changeButton());
  return screen.findByRole('combobox', { name: picker.search });
}

function search(text: string) {
  fireEvent.change(screen.getByRole('combobox'), { target: { value: text } });
}

/*
 * By selector, not by role: the list has hundreds of options, and computing
 * the role and name of each takes seconds in jsdom.
 */
const options = () =>
  Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'));

/** The option of a city, whose text starts with it. */
const option = (city: string) =>
  waitFor(() => {
    const found = options().find((item) => item.textContent.startsWith(city));
    if (!found) {
      throw new Error(`No option for ${city}`);
    }
    return found;
  });

async function choose(query: string, city: string) {
  await openPicker();
  search(query);
  fireEvent.click(await option(city));
  return screen.findByRole('dialog', { name: /^¿Cambiar la zona horaria a/ });
}

describe('ClinicSettingsScreen', () => {
  beforeEach(() => {
    freezeClock();
    // 21:05 on the 10th in Caracas, already the 11th in UTC and in Madrid.
    vi.setSystemTime(new Date('2026-12-11T01:05:30.000Z'));
    vi.stubGlobal('scrollTo', vi.fn());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows the clinic, its zone and the time there', async () => {
    openSettings();

    expect(await screen.findByText('Caracas (UTC−4)')).toBeInTheDocument();
    expect(screen.getByText('21:05').closest('p')).toHaveTextContent(
      'Ahora son las 21:05 del 10/12/2026.',
    );
    expect(
      screen.getByText(t.clinicSettings.subtitle('Nutrición Rojas')),
    ).toBeInTheDocument();
    expect(await changeButton()).toBeInTheDocument();
    expect(
      screen.queryByText(t.clinicSettings.ownerOnly),
    ).not.toBeInTheDocument();
  });

  it('moves the clock when the minute changes', async () => {
    openSettings();
    await screen.findByText('21:05');

    act(() => vi.advanceTimersByTime(29_000));
    expect(screen.getByText('21:05')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1_000));

    expect(screen.getByText('21:06')).toBeInTheDocument();
  });

  it.each(['nutritionist', 'assistant'] as const)(
    'is read-only for a %s',
    async (role) => {
      openSettings({ role });

      expect(
        await screen.findByText(t.clinicSettings.ownerOnly),
      ).toBeInTheDocument();
      expect(screen.getByText('Caracas (UTC−4)')).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: t.clinicSettings.change }),
      ).not.toBeInTheDocument();
    },
  );

  it('names a zone saved under an old alias and marks it in the list', async () => {
    openSettings({ timeZone: 'America/Buenos_Aires' });
    expect(await screen.findByText('Buenos Aires (UTC−3)')).toBeInTheDocument();

    await openPicker();

    expect(await option('Buenos Aires')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(
      options().filter((item) => item.ariaSelected === 'true'),
    ).toHaveLength(1);
  });

  describe('picker', () => {
    it('lists every zone with its time, Latin America and Spain first', async () => {
      openSettings();
      await openPicker();

      expect(options().length).toBeGreaterThan(400);
      const [first] = options();
      expect(first).toHaveTextContent('CaracasVenezuela21:05UTC−4');
      expect(first).toHaveAttribute('aria-selected', 'true');
      expect(first.closest('[role="group"]')).toHaveTextContent(
        new RegExp(`^${picker.groups.nearby}`),
      );
      expect(screen.getByText(picker.groups.world)).toBeInTheDocument();
      // Another day than the clinic's is spelled out.
      expect(await option('Madrid')).toHaveTextContent(
        'MadridEspaña02:05 · 11/12UTC+1',
      );
    });

    it('searches by city or country, ignoring accents', async () => {
      openSettings();
      await openPicker();

      search('bogota');
      expect(await option('Bogotá')).toBeInTheDocument();
      expect(options()).toHaveLength(1);
      expect(screen.getAllByText(picker.results(1))).not.toHaveLength(0);

      search('espana');
      expect(await option('Madrid')).toBeInTheDocument();
      expect(await option('Islas Canarias')).toBeInTheDocument();
    });

    it('offers to clear a search without results', async () => {
      openSettings();
      const field = await openPicker();

      search('Atlantida');
      expect(
        await screen.findByText(picker.noneTitle('Atlantida')),
      ).toBeInTheDocument();
      expect(options()).toEqual([]);
      fireEvent.click(screen.getByRole('button', { name: picker.clear }));

      expect(await option('Caracas')).toBeInTheDocument();
      expect(field).toHaveValue('');
      expect(field).toHaveFocus();
    });

    it('is usable with the keyboard alone', async () => {
      openSettings();
      const field = await openPicker();

      search('lima');
      await option('Lima');
      fireEvent.keyDown(field, { key: 'ArrowDown' });
      await waitFor(() =>
        expect(field).toHaveAttribute('aria-activedescendant'),
      );
      fireEvent.keyDown(field, { key: 'Enter' });

      expect(
        await screen.findByRole('dialog', {
          name: confirm.title('Lima (UTC−5)'),
        }),
      ).toBeInTheDocument();
    });

    it('closes without asking when the current zone is chosen', async () => {
      const { fetchMock } = openSettings();
      await openPicker();

      fireEvent.click(await option('Caracas'));

      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
      expect(bodiesOf(fetchMock, SETTINGS)).toEqual([]);
    });
  });

  it('asks before saving and cancelling goes back to the same search', async () => {
    const { fetchMock } = openSettings();
    const dialog = await choose('espana', 'Madrid');

    expect(dialog).toHaveTextContent(confirm.title('Madrid (UTC+1)'));
    expect(dialog).toHaveTextContent(
      '«Hoy» pasará a ser el día en Madrid para todo el equipo. Allí ahora son las 02:05 del 11/12/2026.',
    );
    fireEvent.click(
      within(dialog).getByRole('button', { name: confirm.cancel }),
    );

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(screen.getByRole('combobox')).toHaveValue('espana');
    expect(await option('Madrid')).toHaveAttribute('aria-selected', 'false');
    expect(bodiesOf(fetchMock, SETTINGS)).toEqual([]);
  });

  it('hides the notice after a few seconds', async () => {
    openSettings();
    const dialog = await choose('bogota', 'Bogotá');
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fireEvent.click(
      within(dialog).getByRole('button', { name: confirm.action }),
    );
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(screen.getByText(t.clinicSettings.saved)).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(5000));

    expect(screen.queryByText(t.clinicSettings.saved)).not.toBeInTheDocument();
  });

  it('saves, says so, and every «today» follows the new zone', async () => {
    const { fetchMock, router } = openSettings({ url: '/inicio' });
    expect(await screen.findByText(/Hoy · 10\/12\/2026/)).toBeInTheDocument();
    await act(() => router.navigate({ to: '/consultorio' }));
    const dialog = await choose('madrid', 'Madrid');
    const meRequests = () =>
      fetchMock.mock.calls.filter(([path]) => path === '/api/auth/me').length;
    const before = meRequests();

    fireEvent.click(
      within(dialog).getByRole('button', { name: confirm.action }),
    );

    expect(await screen.findByText(t.clinicSettings.saved)).toBeInTheDocument();
    expect(
      screen.getByText(t.clinicSettings.savedHint('Madrid')),
    ).toBeInTheDocument();
    expect(await screen.findByText('Madrid (UTC+1)')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(bodiesOf(fetchMock, SETTINGS)).toEqual([
      { timeZone: 'Europe/Madrid' },
    ]);
    expect(meRequests()).toBeGreaterThan(before);

    await act(() => router.navigate({ to: '/inicio' }));
    expect(await screen.findByText(/Hoy · 11\/12\/2026/)).toBeInTheDocument();
  });

  it('keeps the choice after a server error, to try again', async () => {
    let failures = 1;
    const { fetchMock, queryClient } = openSettings({
      patch: () =>
        failures-- > 0 ? json(500, apiError(500, 'INTERNAL_ERROR')) : null,
    });
    const dialog = await choose('bogota', 'Bogotá');

    fireEvent.click(
      within(dialog).getByRole('button', { name: confirm.action }),
    );
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      confirm.failed('Caracas (UTC−4)'),
    );
    expect(
      queryClient.getQueryData<AuthMe>(authKeys.me)?.memberships[0].timeZone,
    ).toBe('America/Caracas');
    fireEvent.click(
      within(dialog).getByRole('button', { name: confirm.retry }),
    );

    expect(await screen.findByText(t.clinicSettings.saved)).toBeInTheDocument();
    expect(screen.getByText('Bogotá (UTC−5)')).toBeInTheDocument();
    expect(bodiesOf(fetchMock, SETTINGS)).toHaveLength(2);
  });

  it('gives the change up when cancelling after an error', async () => {
    openSettings({ patch: () => json(403, apiError(403, 'FORBIDDEN')) });
    const dialog = await choose('bogota', 'Bogotá');
    fireEvent.click(
      within(dialog).getByRole('button', { name: confirm.action }),
    );
    await within(dialog).findByRole('alert');

    fireEvent.click(
      within(dialog).getByRole('button', { name: confirm.cancel }),
    );

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(screen.getByText('Caracas (UTC−4)')).toBeInTheDocument();
  });
});
