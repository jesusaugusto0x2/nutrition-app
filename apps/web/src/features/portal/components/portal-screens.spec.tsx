import type { AuthMe, PortalConsultation, PortalProfile } from '@nutri/schemas';
import { screen, waitFor, within } from '@testing-library/react';
import { json, openApp, stubApi } from '@/features/auth/testing';
import { t } from '@/i18n';

const laura: PortalProfile = {
  patientId: '00000000-0000-4000-8000-000000000001',
  firstName: 'Laura',
  lastName: 'Méndez',
  birthDate: '1990-05-10',
  relationship: 'self',
  clinicName: 'Nutrición Rojas',
  timeZone: 'America/Caracas',
  invitedByName: 'Carmen Rojas',
};

// A child: a minor for years after these tests were written.
const sofia: PortalProfile = {
  patientId: '00000000-0000-4000-8000-000000000002',
  firstName: 'Sofía',
  lastName: 'Herrera',
  birthDate: '2017-01-15',
  relationship: 'guardian',
  clinicName: 'Centro Pediátrico Sur',
  timeZone: 'America/Caracas',
  invitedByName: null,
};

const me: AuthMe = {
  user: {
    id: '00000000-0000-4000-8000-000000000010',
    email: 'andrea@example.com',
    name: 'Andrea Herrera',
    emailVerified: true,
  },
  signInMethods: ['google'],
  memberships: [],
  patientAccess: [laura, sofia].map(
    ({ patientId, firstName, lastName, relationship }) => ({
      patientId,
      firstName,
      lastName,
      relationship,
    }),
  ),
  portalAccessEnded: false,
};

function consultation(
  date: string,
  values: Partial<PortalConsultation>,
): PortalConsultation {
  return {
    id: `00000000-0000-4000-8000-0000000001${date.slice(5, 7)}`,
    date,
    weightKg: 70,
    heightM: null,
    armCm: 30,
    waistCm: 90,
    legCm: 57,
    hipCm: 102,
    ...values,
  };
}

const lauraConsultations = [
  consultation('2026-06-02', { weightKg: 66.9, waistCm: 85 }),
  consultation('2026-04-07', { weightKg: 70.1 }),
  consultation('2026-03-10', { weightKg: 72.4, heightM: 1.62, waistCm: 92 }),
];

const sofiaConsultations = [
  consultation('2026-05-20', { weightKg: 29.4, heightM: 1.34 }),
  consultation('2026-02-11', { weightKg: 28, heightM: 1.3 }),
];

const progressPath = (profile: PortalProfile) =>
  `/api/portal/patients/${profile.patientId}/progress`;

function stubPortal({
  profiles = [laura, sofia],
  lauraProgress = lauraConsultations,
}: {
  profiles?: PortalProfile[];
  lauraProgress?: PortalConsultation[];
} = {}) {
  return stubApi({
    '/api/auth/me': () => json(200, me),
    '/api/portal/me': () => json(200, { profiles }),
    [progressPath(laura)]: () =>
      json(200, { patientId: laura.patientId, consultations: lauraProgress }),
    [progressPath(sofia)]: () =>
      json(200, {
        patientId: sofia.patientId,
        consultations: sofiaConsultations,
      }),
  });
}

const heading = (name: string | RegExp) =>
  screen.findByRole('heading', { level: 1, name });

/** No screen of the portal offers any way to change data. */
function expectNoEditControls() {
  expect(screen.queryByRole('button', { name: /editar/i })).toBeNull();
  expect(screen.queryByRole('link', { name: /editar/i })).toBeNull();
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByRole('spinbutton')).toBeNull();
}

/** A portal path showing Laura's profile. */
const asLaura = (path: string) => `${path}?patient=${laura.patientId}`;

describe('portal screens', () => {
  beforeEach(() => {
    vi.stubGlobal('scrollTo', vi.fn());
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('Inicio', () => {
    it('opens the only profile from /portal, naming it in the URL', async () => {
      stubPortal({ profiles: [laura] });
      const { router } = openApp('/portal');

      await heading(t.portal.home.greeting('Laura'));
      expect(router.state.location.pathname).toBe('/portal/inicio');
      expect(router.state.location.search).toEqual({
        patient: laura.patientId,
      });
      expect(
        screen.getByText(t.portal.home.selfIntro('Nutrición Rojas')),
      ).toBeInTheDocument();
    });

    it('shows the cards with the derived numbers', async () => {
      stubPortal();
      openApp(asLaura('/portal/inicio'));
      await heading(t.portal.home.greeting('Laura'));

      // Latest weight; the total change from the first consultation; the
      // BMI with the latest known height (1,62 m).
      expect(screen.getAllByText('66,9 kg').length).toBeGreaterThan(0);
      expect(screen.getByText('−5,5 kg')).toBeInTheDocument();
      expect(
        screen.getByText(
          t.portal.home.changeSince(
            t.portal.home.changeSelf.down('5,5 kg'),
            '10/03/2026',
          ),
        ),
      ).toBeInTheDocument();
      expect(screen.getByText('25,5')).toBeInTheDocument();
      expect(
        screen.getByText(new RegExp(t.portal.home.consultations(3))),
      ).toBeInTheDocument();
      expect(screen.queryByText(t.bmi.percentileNote)).toBeNull();
      expect(screen.getByText(t.portal.footer.self)).toBeInTheDocument();
      expectNoEditControls();
    });

    it('shows the profile in ?patient=, in the third person for a guardian', async () => {
      const fetchMock = stubPortal();
      openApp(`/portal/inicio?patient=${sofia.patientId}`);

      // The guardian is greeted, the child is the one on screen.
      await heading(t.portal.home.greeting('Andrea'));
      expect(
        screen.getByText(
          t.portal.home.guardianIntro('Sofía Herrera', 'Centro Pediátrico Sur'),
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          t.portal.home.changeSince(
            t.portal.home.changeGuardian.up('1,4 kg'),
            '11/02/2026',
          ),
        ),
      ).toBeInTheDocument();
      expect(screen.getByText(t.portal.footer.guardian)).toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalledWith(
        progressPath(laura),
        expect.anything(),
      );
    });

    it('shows the pediatric note for a minor', async () => {
      stubPortal();
      openApp(`/portal/inicio?patient=${sofia.patientId}`);
      await heading(t.portal.home.greeting('Andrea'));

      expect(screen.getByText(t.bmi.percentileNote)).toBeInTheDocument();
      expect(screen.getByText(`${t.bmi.minor}.`)).toBeInTheDocument();
    });

    it("asks to choose for an id that is not the caller's, never fetching it", async () => {
      const fetchMock = stubPortal();
      const stranger = '00000000-0000-4000-8000-000000000099';
      const { router } = openApp(`/portal/inicio?patient=${stranger}`);

      await heading(t.portal.profiles.chooserTitle);
      expect(router.state.location.pathname).toBe('/portal/elegir');
      expect(fetchMock).not.toHaveBeenCalledWith(
        `/api/portal/patients/${stranger}/progress`,
        expect.anything(),
      );
    });

    it('says so when the profile has no consultations yet', async () => {
      stubPortal({ lauraProgress: [] });
      openApp(asLaura('/portal/inicio'));
      await heading(t.portal.home.greeting('Laura'));

      expect(screen.getByText(t.portal.home.emptySelf)).toBeInTheDocument();
      expect(screen.queryByText(t.portal.home.currentWeight)).toBeNull();
    });

    it('keeps the profile when moving to another screen', async () => {
      stubPortal();
      const { router } = openApp(`/portal/inicio?patient=${sofia.patientId}`);
      await heading(t.portal.home.greeting('Andrea'));

      const [sidebar] = screen.getAllByRole('navigation', {
        name: t.nav.label,
      });
      within(sidebar)
        .getByRole('link', { name: t.portal.nav.progress })
        .click();

      await heading(t.portal.progress.titleGuardian('Sofía'));
      expect(router.state.location.search).toEqual({
        patient: sofia.patientId,
      });
    });
  });

  describe('Progreso', () => {
    it('lists every consultation with its changes and no edit control', async () => {
      stubPortal();
      openApp(asLaura('/portal/progreso'));
      await heading(t.portal.progress.titleSelf);

      expect(
        screen.getByText(
          [
            t.portal.home.consultations(3),
            t.portal.progress.height('1,62 m'),
            t.portal.readOnly,
          ].join(' · '),
        ),
      ).toBeInTheDocument();
      const table = screen.getByRole('table');
      expect(within(table).getByText('−3,2')).toBeInTheDocument();
      expect(
        within(table).getByText(t.consultations.totalChange),
      ).toBeInTheDocument();
      expect(
        within(table).queryByRole('columnheader', {
          name: /talla/i,
        }),
      ).toBeNull();
      expectNoEditControls();
    });

    it("adds a minor's height as a column", async () => {
      stubPortal();
      openApp(`/portal/progreso?patient=${sofia.patientId}`);
      await heading(t.portal.progress.titleGuardian('Sofía'));

      const table = screen.getByRole('table');
      expect(
        within(table).getByRole('columnheader', { name: 'Talla (m)' }),
      ).toBeInTheDocument();
      expect(screen.getByText(t.bmi.percentileNote)).toBeInTheDocument();
    });

    it('says so when the profile has no consultations yet', async () => {
      stubPortal({ lauraProgress: [] });
      openApp(asLaura('/portal/progreso'));
      await heading(t.portal.progress.titleSelf);

      expect(screen.getByText(t.portal.home.emptySelf)).toBeInTheDocument();
      expect(screen.queryByRole('table')).toBeNull();
    });
  });

  describe('Mi cuenta', () => {
    it('shows the account, how it signs in and every profile', async () => {
      stubPortal();
      openApp(`/portal/cuenta?patient=${sofia.patientId}`);
      await heading(t.portal.account.title);

      expect(screen.getAllByText('andrea@example.com').length).toBeGreaterThan(
        0,
      );
      expect(screen.getByText(t.portal.account.google)).toBeInTheDocument();
      expect(screen.queryByText(t.portal.account.password)).toBeNull();

      const [viewing] = screen.getAllByText(t.portal.account.viewingNow);
      expect(viewing.closest('li')).toHaveTextContent('Sofía Herrera');
      expect(
        screen.getByText(t.portal.account.invitedToSee('Laura (tú)')),
      ).toBeInTheDocument();
      // Sofía's inviter is gone: the clinic stands in.
      expect(
        within(screen.getByRole('main')).getByText(
          t.portal.profile.unknownInviter,
        ),
      ).toBeInTheDocument();
      expectNoEditControls();
    });

    it('signs out to the login page', async () => {
      stubApi({
        '/api/auth/me': () => json(200, me),
        '/api/portal/me': () => json(200, { profiles: [laura] }),
        '/api/auth/sign-out': () => new Response(null, { status: 204 }),
      });
      const { router } = openApp('/portal/cuenta');
      await heading(t.portal.account.title);

      const main = screen.getByRole('main');
      within(main).getByRole('button', { name: t.account.signOut }).click();

      await waitFor(() => {
        expect(router.state.location.pathname).toBe('/login');
      });
    });
  });
});
