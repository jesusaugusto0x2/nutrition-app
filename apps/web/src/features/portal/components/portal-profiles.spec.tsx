import type { AuthMe, PortalProfile } from '@nutri/schemas';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { json, openApp, stubApi } from '@/features/auth/testing';
import { t } from '@/i18n';
import { LAST_PROFILE_KEY } from '../profile-selection';

const lauraHere: PortalProfile = {
  patientId: '00000000-0000-4000-8000-000000000001',
  firstName: 'Laura',
  lastName: 'Méndez',
  birthDate: '1990-05-10',
  relationship: 'self',
  clinicName: 'Nutrición Rojas',
  timeZone: 'America/Caracas',
  invitedByName: 'Carmen Rojas',
};

// The same person, seen by a second clinic: another record.
const lauraThere: PortalProfile = {
  ...lauraHere,
  patientId: '00000000-0000-4000-8000-000000000002',
  clinicName: 'Centro Equilibrio',
  timeZone: 'America/Caracas',
  invitedByName: 'Daniel Suárez',
};

const me = (profiles: PortalProfile[], ended = false): AuthMe => ({
  user: {
    id: '00000000-0000-4000-8000-000000000010',
    email: 'laura@example.com',
    name: 'Laura Méndez',
    emailVerified: true,
  },
  signInMethods: ['google'],
  memberships: [],
  patientAccess: profiles.map(
    ({ patientId, firstName, lastName, relationship }) => ({
      patientId,
      firstName,
      lastName,
      relationship,
    }),
  ),
  portalAccessEnded: ended,
});

function stubProfiles(profiles: PortalProfile[]) {
  const progress = Object.fromEntries(
    profiles.map((profile) => [
      `/api/portal/patients/${profile.patientId}/progress`,
      () => json(200, { patientId: profile.patientId, consultations: [] }),
    ]),
  );
  return stubApi({
    '/api/auth/me': () => json(200, me(profiles)),
    '/api/portal/me': () => json(200, { profiles }),
    ...progress,
  });
}

const intro = (clinic: string) =>
  screen.findByText(t.portal.home.selfIntro(clinic));

describe('portal profiles', () => {
  beforeEach(() => {
    vi.stubGlobal('scrollTo', vi.fn());
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks «¿A quién quieres ver?» the first time there are several', async () => {
    stubProfiles([lauraHere, lauraThere]);
    const { router } = openApp('/portal');

    await screen.findByRole('heading', {
      level: 1,
      name: t.portal.profiles.chooserTitle,
    });
    expect(router.state.location.pathname).toBe('/portal/elegir');
    expect(
      screen.getByText(t.portal.profiles.chooserIntro(2)),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        t.portal.profiles.clinicAndInviter(
          'Centro Equilibrio',
          'Daniel Suárez',
        ),
      ),
    ).toBeInTheDocument();
  });

  it('opens the chosen profile and remembers only its id', async () => {
    stubProfiles([lauraHere, lauraThere]);
    const { router } = openApp('/portal');
    await screen.findByRole('heading', {
      name: t.portal.profiles.chooserTitle,
    });

    fireEvent.click(screen.getByRole('link', { name: /Centro Equilibrio/ }));

    await intro('Centro Equilibrio');
    expect(router.state.location.pathname).toBe('/portal/inicio');
    expect(router.state.location.search).toEqual({
      patient: lauraThere.patientId,
    });
    expect(window.localStorage.getItem(LAST_PROFILE_KEY)).toBe(
      lauraThere.patientId,
    );
  });

  it('skips the chooser for the profile used last on this device', async () => {
    window.localStorage.setItem(LAST_PROFILE_KEY, lauraThere.patientId);
    stubProfiles([lauraHere, lauraThere]);
    const { router } = openApp('/portal');

    await intro('Centro Equilibrio');
    expect(router.state.location.search).toEqual({
      patient: lauraThere.patientId,
    });
  });

  it('asks again when the remembered profile is no longer granted', async () => {
    window.localStorage.setItem(
      LAST_PROFILE_KEY,
      '00000000-0000-4000-8000-000000000099',
    );
    stubProfiles([lauraHere, lauraThere]);
    openApp('/portal');

    await screen.findByRole('heading', {
      name: t.portal.profiles.chooserTitle,
    });
  });

  it('switches profile from «Cambiar», keeping the screen', async () => {
    stubProfiles([lauraHere, lauraThere]);
    const { router } = openApp(`/portal/inicio?patient=${lauraHere.patientId}`);
    await intro('Nutrición Rojas');

    // The sidebar and the phone header both have one; CSS shows one.
    const [change] = screen.getAllByRole('button', {
      name: t.portal.profiles.changeLabel('Laura'),
    });
    fireEvent.click(change);
    const list = await screen.findByRole('dialog', {
      name: t.portal.profiles.switcherTitle,
    });
    expect(
      within(list).getByRole('link', { current: 'page' }),
    ).toHaveTextContent('Nutrición Rojas');
    fireEvent.click(
      within(list).getByRole('link', { name: /Centro Equilibrio/ }),
    );

    await intro('Centro Equilibrio');
    expect(router.state.location.pathname).toBe('/portal/inicio');
    expect(router.state.location.search).toEqual({
      patient: lauraThere.patientId,
    });
  });

  it('goes back to the previous profile with the browser', async () => {
    stubProfiles([lauraHere, lauraThere]);
    const { router } = openApp(`/portal/inicio?patient=${lauraHere.patientId}`);
    await intro('Nutrición Rojas');

    const [change] = screen.getAllByRole('button', {
      name: t.portal.profiles.changeLabel('Laura'),
    });
    fireEvent.click(change);
    fireEvent.click(
      within(
        await screen.findByRole('dialog', {
          name: t.portal.profiles.switcherTitle,
        }),
      ).getByRole('link', { name: /Centro Equilibrio/ }),
    );
    await intro('Centro Equilibrio');

    router.history.back();

    await intro('Nutrición Rojas');
    expect(router.state.location.search).toEqual({
      patient: lauraHere.patientId,
    });
  });

  it('shows no «Cambiar» with a single profile', async () => {
    stubProfiles([lauraHere]);
    openApp('/portal/inicio');

    await intro('Nutrición Rojas');
    expect(
      screen.queryByRole('button', { name: /Cambiar de perfil/ }),
    ).toBeNull();
  });

  it('shows «Sin acceso» when the account has no profile left', async () => {
    stubApi({
      '/api/auth/me': () => json(200, me([], true)),
    });
    const { router } = openApp('/portal');

    await screen.findByRole('heading', {
      level: 1,
      name: t.portal.noAccess.title,
    });
    expect(router.state.location.pathname).toBe('/sin-acceso');
    expect(screen.getByText('laura@example.com')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: t.account.signOut }),
    ).toBeInTheDocument();
  });

  it('signs out from «Sin acceso»', async () => {
    stubApi({
      '/api/auth/me': () => json(200, me([], true)),
      '/api/auth/sign-out': () => new Response(null, { status: 204 }),
    });
    const { router } = openApp('/sin-acceso');
    await screen.findByRole('heading', { name: t.portal.noAccess.title });

    fireEvent.click(screen.getByRole('button', { name: t.account.signOut }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login');
    });
  });
});
