import type { AuthMe, PortalInvitationLookup } from '@nutri/schemas';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import {
  accepted,
  apiError,
  bodiesOf,
  json,
  noContent,
  openApp,
  signedOut,
  stubApi,
} from '@/features/auth/testing';
import { t } from '@/i18n';

const token = 'tok_ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijk01';
const lookupPath = `/api/auth/portal-invitations/${token}`;
const pagePath = `/invitacion/${token}`;
const patientId = '00000000-0000-4000-8000-000000000010';

const selfInvitation: PortalInvitationLookup = {
  state: 'pending',
  invitation: {
    inviterName: 'Carmen Rojas',
    clinicName: 'Nutrición Rojas',
    patientFirstName: 'Laura',
    inviteeType: 'self',
    invitedEmail: 'laura@example.com',
    expiresAt: '2026-12-17T15:00:00.000Z',
  },
};

const guardianInvitation: PortalInvitationLookup = {
  state: 'pending',
  invitation: {
    ...selfInvitation.invitation!,
    patientFirstName: 'Sofía',
    inviteeType: 'guardian',
    invitedEmail: 'andrea@example.com',
  },
};

function account(email: string, name = 'Laura Méndez'): AuthMe {
  return {
    user: {
      id: '00000000-0000-4000-8000-000000000001',
      email,
      name,
      emailVerified: true,
    },
    signInMethods: ['google'],
    memberships: [],
    patientAccess: [
      {
        patientId: '00000000-0000-4000-8000-000000000020',
        firstName: 'Laura',
        lastName: 'Méndez',
        relationship: 'self',
      },
    ],
    portalAccessEnded: false,
  };
}

const closed = (state: 'expired' | 'used' | 'invalid') => () =>
  json(200, { state, invitation: null });

describe('InvitationPage', () => {
  describe('signed out, pending', () => {
    it('shows the invitation and both ways to create the access', async () => {
      stubApi({ [lookupPath]: () => json(200, selfInvitation) });
      openApp(pagePath);

      expect(
        await screen.findByRole('heading', {
          name: t.invitation.greeting('Laura'),
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          t.invitation.invitedSelf('Carmen Rojas', 'Nutrición Rojas'),
        ),
      ).toBeInTheDocument();
      expect(screen.getByText('laura@example.com')).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: t.google.continue }),
      ).toHaveAttribute(
        'href',
        `/api/auth/google?invitation=${encodeURIComponent(token)}`,
      );
      expect(screen.getByLabelText(t.auth.password)).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: t.invitation.signIn }),
      ).toHaveAttribute(
        'href',
        `/login?redirect=${encodeURIComponent(pagePath)}`,
      );
      // Signed out, it never says whether the email has an account.
      expect(
        screen.queryByText(t.invitation.sameAccount.title('laura@example.com')),
      ).not.toBeInTheDocument();
    });

    it('speaks to a guardian about the child', async () => {
      stubApi({ [lookupPath]: () => json(200, guardianInvitation) });
      openApp(pagePath);

      expect(
        await screen.findByText(
          t.invitation.invitedGuardian(
            'Carmen Rojas',
            'Sofía',
            'Nutrición Rojas',
          ),
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: t.invitation.greetingGeneric }),
      ).toBeInTheDocument();
      expect(
        screen.getByText(t.invitation.benefitsGuardian('Sofía')[0]),
      ).toBeInTheDocument();
    });

    it('offers only Google when email auth is off', async () => {
      stubApi({
        [lookupPath]: () => json(200, selfInvitation),
        '/api/auth/config': () => json(200, { emailAuthEnabled: false }),
      });
      openApp(pagePath);

      expect(await screen.findByText(t.invitation.googleOnly)).toBeVisible();
      expect(screen.queryByLabelText(t.auth.password)).not.toBeInTheDocument();
    });

    it('creates the access with a password and asks to check the email', async () => {
      const fetchMock = stubApi({
        [lookupPath]: () => json(200, selfInvitation),
        [`${lookupPath}/accept-with-password`]: accepted,
      });
      openApp(pagePath);

      fireEvent.change(await screen.findByLabelText(t.signUp.name), {
        target: { value: '  Laura Méndez ' },
      });
      fireEvent.change(screen.getByLabelText(t.auth.password), {
        target: { value: 'una frase larga y bastante segura' },
      });
      fireEvent.click(
        screen.getByRole('button', { name: t.invitation.submit }),
      );

      expect(
        await screen.findByRole('heading', { name: t.checkEmail.title }),
      ).toBeInTheDocument();
      expect(screen.getByText('laura@example.com')).toBeInTheDocument();
      // The invited email is fixed: no «wrong email» action.
      expect(
        screen.queryByRole('button', { name: t.checkEmail.wrongEmail }),
      ).not.toBeInTheDocument();
      expect(bodiesOf(fetchMock, `${lookupPath}/accept-with-password`)).toEqual(
        [
          {
            name: 'Laura Méndez',
            password: 'una frase larga y bastante segura',
          },
        ],
      );
    });

    it('shows the closed state when the link expired meanwhile', async () => {
      stubApi({
        [lookupPath]: () => json(200, selfInvitation),
        [`${lookupPath}/accept-with-password`]: () =>
          json(410, apiError(410, 'INVITATION_EXPIRED')),
      });
      openApp(pagePath);

      fireEvent.change(await screen.findByLabelText(t.signUp.name), {
        target: { value: 'Laura' },
      });
      fireEvent.change(screen.getByLabelText(t.auth.password), {
        target: { value: 'una frase larga y bastante segura' },
      });
      fireEvent.click(
        screen.getByRole('button', { name: t.invitation.submit }),
      );

      expect(
        await screen.findByRole('heading', {
          name: t.invitation.closed.expiredTitle,
        }),
      ).toBeInTheDocument();
    });

    it('explains a compromised password without closing the form', async () => {
      stubApi({
        [lookupPath]: () => json(200, selfInvitation),
        [`${lookupPath}/accept-with-password`]: () =>
          json(400, apiError(400, 'COMPROMISED_PASSWORD')),
      });
      openApp(pagePath);

      fireEvent.change(await screen.findByLabelText(t.signUp.name), {
        target: { value: 'Laura' },
      });
      fireEvent.change(screen.getByLabelText(t.auth.password), {
        target: { value: 'una frase larga y bastante segura' },
      });
      fireEvent.click(
        screen.getByRole('button', { name: t.invitation.submit }),
      );

      expect(
        await screen.findByText(t.auth.compromisedPasswordBody),
      ).toBeInTheDocument();
      expect(screen.getByLabelText(t.auth.password)).toBeInTheDocument();
    });

    it('says the Google account had another email', async () => {
      stubApi({ [lookupPath]: () => json(200, selfInvitation) });
      openApp(`${pagePath}?error=google-email`);

      expect(
        await screen.findByText(t.invitation.googleEmail('laura@example.com')),
      ).toBeInTheDocument();
    });

    it('says a Google sign-in failed', async () => {
      stubApi({ [lookupPath]: () => json(200, selfInvitation) });
      openApp(`${pagePath}?error=google`);

      expect(
        await screen.findByText(t.invitation.googleFailedTitle),
      ).toBeInTheDocument();
    });
  });

  describe('signed in', () => {
    it('adds the profile to an account with the invited email', async () => {
      const fetchMock = stubApi({
        '/api/auth/me': () => json(200, account('Laura@Example.com')),
        [lookupPath]: () => json(200, selfInvitation),
        [`${lookupPath}/accept`]: () => json(200, { patientId }),
      });
      openApp(pagePath);

      fireEvent.click(
        await screen.findByRole('button', {
          name: t.invitation.sameAccount.accept,
        }),
      );

      expect(
        await screen.findByRole('heading', { name: t.invitation.added.title }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('link', {
          name: t.invitation.added.viewSelf('Nutrición Rojas'),
        }),
      ).toHaveAttribute('href', `/portal/inicio?patient=${patientId}`);
      expect(
        screen.getByRole('link', { name: t.invitation.added.allProfiles }),
      ).toHaveAttribute('href', '/portal/elegir');
      expect(
        fetchMock.mock.calls.filter(
          ([path]) => path === `${lookupPath}/accept`,
        ),
      ).toHaveLength(1);
      // The new grant shows up in the portal: `me` is read again.
      await waitFor(() =>
        expect(
          fetchMock.mock.calls.filter(([path]) => path === '/api/auth/me')
            .length,
        ).toBeGreaterThan(1),
      );
    });

    it('accepts nothing with another email and signs out to continue', async () => {
      const fetchMock = stubApi({
        '/api/auth/me': () => json(200, account('andrea@example.com')),
        [lookupPath]: () => json(200, selfInvitation),
        '/api/auth/sign-out': noContent,
      });
      openApp(pagePath);

      const alert = await screen.findByRole('alert');
      expect(
        within(alert).getByText(
          t.invitation.otherAccount.title('laura@example.com'),
        ),
      ).toBeInTheDocument();
      expect(
        within(alert).getByText(
          t.invitation.otherAccount.body('andrea@example.com'),
        ),
      ).toBeInTheDocument();

      fireEvent.click(
        screen.getByRole('button', { name: t.invitation.otherAccount.signOut }),
      );

      // Still on the invitation, now signed out.
      expect(
        await screen.findByRole('button', { name: t.invitation.submit }),
      ).toBeInTheDocument();
      expect(
        fetchMock.mock.calls.some(([path]) => path === `${lookupPath}/accept`),
      ).toBe(false);
    });

    it('keeps a signed-in staff user on the invitation', async () => {
      stubApi({
        '/api/auth/me': () =>
          json(200, {
            ...account('laura@example.com'),
            memberships: [
              {
                clinicId: '00000000-0000-4000-8000-000000000002',
                clinicName: 'Otro consultorio',
                timeZone: 'America/Caracas',
                role: 'nutritionist',
              },
            ],
            patientAccess: [],
          }),
        [lookupPath]: () => json(200, selfInvitation),
      });
      const { router } = openApp(pagePath);

      expect(
        await screen.findByRole('button', {
          name: t.invitation.sameAccount.accept,
        }),
      ).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(pagePath);
    });
  });

  describe('closed links', () => {
    it.each([
      ['expired', t.invitation.closed.expiredTitle],
      ['invalid', t.invitation.closed.invalidTitle],
      ['used', t.invitation.closed.usedTitle],
    ] as const)('shows the %s state', async (state, title) => {
      stubApi({ [lookupPath]: closed(state) });
      openApp(pagePath);

      expect(
        await screen.findByRole('heading', { name: title }),
      ).toBeInTheDocument();
      expect(screen.queryByLabelText(t.auth.password)).not.toBeInTheDocument();
    });

    it('stays public for a signed-out visitor', async () => {
      stubApi({ '/api/auth/me': signedOut, [lookupPath]: closed('invalid') });
      const { router } = openApp(pagePath);

      await screen.findByRole('heading', {
        name: t.invitation.closed.invalidTitle,
      });
      expect(router.state.location.pathname).toBe(pagePath);
    });
  });
});
