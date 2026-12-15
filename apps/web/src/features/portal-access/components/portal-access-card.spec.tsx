import type {
  AuthMe,
  MembershipRole,
  Patient,
  PortalAccess,
  PortalInvitation,
} from '@nutri/schemas';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { Suspense } from 'react';
import { t } from '@/i18n';
import { canManagePortalAccess, PortalAccessCard } from './portal-access-card';
import { rowInitials } from './portal-access-panel';

const texts = t.portalAccess;

const patient: Patient = {
  id: '00000000-0000-4000-8000-000000000003',
  firstName: 'Sofía',
  lastName: 'Herrera',
  birthDate: '2017-04-02',
  sex: 'female',
  phone: null,
  address: null,
  archivedAt: null,
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-01T10:00:00.000Z',
};

function me(role: MembershipRole): AuthMe {
  return {
    user: {
      id: '00000000-0000-4000-8000-000000000001',
      email: 'carmen@example.com',
      name: 'Carmen Rojas',
      emailVerified: true,
    },
    memberships: [
      {
        clinicId: '00000000-0000-4000-8000-000000000002',
        clinicName: 'Nutrición Rojas',
        timeZone: 'America/Caracas',
        role,
      },
    ],
    signInMethods: ['password'],
    portalAccessEnded: false,
    patientAccess: [],
  };
}

const andrea: PortalAccess = {
  id: '00000000-0000-4000-8000-000000000011',
  name: 'Andrea Herrera',
  email: 'andrea.herrera@example.com',
  relationship: 'guardian',
  activeSince: '2026-09-14T15:00:00.000Z',
  lastAccessedAt: null,
};
const luis: PortalAccess = {
  id: '00000000-0000-4000-8000-000000000012',
  name: 'Luis Herrera',
  email: 'luis.herrera@example.com',
  relationship: 'guardian',
  activeSince: '2026-11-02T15:00:00.000Z',
  lastAccessedAt: '2026-11-28T15:00:00.000Z',
};
const rosaInvitation: PortalInvitation = {
  id: '00000000-0000-4000-8000-000000000021',
  inviteeType: 'guardian',
  invitedEmail: 'rosa.herrera@example.com',
  sentAt: '2026-12-01T15:00:00.000Z',
  expiresAt: '2026-12-08T15:00:00.000Z',
};
const LINK = 'http://localhost:4200/invitacion/abcDEF123';
const NEW_LINK = 'http://localhost:4200/invitacion/newToken456';

const base = `/api/clinic/patients/${patient.id}`;

interface ServerState {
  role?: MembershipRole;
  emailAuthEnabled?: boolean;
  accesses?: PortalAccess[];
  invitation?: PortalInvitation | null;
  /** Answer for POST …/portal-invitations. */
  create?: () => Response;
  failGrants?: boolean;
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status });
}

function apiError(status: number, code: string) {
  return json(status, {
    statusCode: status,
    code,
    message: code,
    path: '/api',
    timestamp: '2026-01-01T10:00:00.000Z',
  });
}

/**
 * A small in-memory API: writes change what the next GET returns, like the
 * real one, so the card's refetches can be asserted.
 */
function stubServer(initial: ServerState = {}) {
  const state = {
    accesses: initial.accesses ?? [],
    invitation: initial.invitation ?? null,
  };
  const fetchMock = vi.fn((path: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const route = `${method} ${path}`;
    switch (route) {
      case 'GET /api/auth/me':
        return Promise.resolve(json(200, me(initial.role ?? 'owner')));
      case 'GET /api/auth/config':
        return Promise.resolve(
          json(200, { emailAuthEnabled: initial.emailAuthEnabled ?? true }),
        );
      case `GET ${base}`:
        return Promise.resolve(json(200, patient));
      case `GET ${base}/portal-access`:
        return Promise.resolve(
          initial.failGrants
            ? apiError(500, 'INTERNAL_ERROR')
            : json(200, state.accesses),
        );
      case `GET ${base}/portal-invitations`:
        return Promise.resolve(json(200, { invitation: state.invitation }));
      case `POST ${base}/portal-invitations`: {
        if (initial.create) {
          return Promise.resolve(initial.create());
        }
        const body = JSON.parse(init?.body as string) as {
          inviteeType: 'self' | 'guardian';
          email: string;
        };
        state.invitation = {
          ...rosaInvitation,
          inviteeType: body.inviteeType,
          invitedEmail: body.email,
        };
        return Promise.resolve(
          json(201, { invitation: state.invitation, link: LINK }),
        );
      }
      case `POST ${base}/portal-invitations/${rosaInvitation.id}/resend`:
        return Promise.resolve(
          json(200, { invitation: state.invitation, link: NEW_LINK }),
        );
      case `POST ${base}/portal-invitations/${rosaInvitation.id}/cancel`:
        state.invitation = null;
        return Promise.resolve(new Response(null, { status: 204 }));
    }
    const revoke = /\/portal-access\/([^/]+)\/revoke$/.exec(path);
    if (method === 'POST' && revoke) {
      state.accesses = state.accesses.filter(
        (access) => access.id !== revoke[1],
      );
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return Promise.reject(new Error(`Unexpected request to ${route}`));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function callsTo(fetchMock: ReturnType<typeof stubServer>, route: string) {
  return fetchMock.mock.calls.filter(
    ([path, init]) => `${init?.method ?? 'GET'} ${path}` === route,
  );
}

function renderCard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={null}>
        <PortalAccessCard patientId={patient.id} />
      </Suspense>
    </QueryClientProvider>,
  );
}

async function card() {
  return within(await screen.findByRole('region', { name: texts.title }));
}

describe('PortalAccessCard', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn(() => Promise.resolve()) },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('explains what the portal shows when nobody has access', async () => {
    stubServer();
    renderCard();

    const region = await card();
    expect(region.getByText(texts.noAccess)).toBeInTheDocument();
    expect(region.getByText(texts.nobodyYet('Sofía'))).toBeInTheDocument();
    expect(region.getByText(texts.whatTheySee)).toBeInTheDocument();
    expect(
      region.getByRole('button', { name: texts.invite }),
    ).toBeInTheDocument();
  });

  it('asks who and which email, with the expiry in the help', async () => {
    stubServer();
    renderCard();

    fireEvent.click((await card()).getByRole('button', { name: texts.invite }));
    const region = await card();
    expect(region.getByText(texts.newInvitation)).toBeInTheDocument();
    expect(
      region.getByRole('radio', { name: texts.selfFemale }),
    ).toBeInTheDocument();
    expect(
      region.getByRole('radio', { name: texts.guardianOption }),
    ).toBeInTheDocument();
    expect(region.getByText(texts.inviteHintEmail)).toBeInTheDocument();

    fireEvent.click(region.getByRole('button', { name: texts.sendEmail }));
    expect(await region.findByText(texts.whoRequired)).toBeInTheDocument();
    expect(region.getByText(texts.emailRequired)).toBeInTheDocument();

    fireEvent.click(region.getByRole('button', { name: texts.cancel }));
    expect(
      (await card()).getByRole('button', { name: texts.invite }),
    ).toBeInTheDocument();
  });

  it('shows the link once after inviting, then only the pending row', async () => {
    const fetchMock = stubServer();
    renderCard();

    fireEvent.click((await card()).getByRole('button', { name: texts.invite }));
    const region = await card();
    fireEvent.click(region.getByRole('radio', { name: texts.guardianOption }));
    fireEvent.change(region.getByLabelText(texts.emailLabel), {
      target: { value: '  Rosa.Herrera@Example.com ' },
    });
    fireEvent.click(region.getByRole('button', { name: texts.sendEmail }));

    expect(await region.findByDisplayValue(LINK)).toBeInTheDocument();
    expect(region.getByText(texts.linkOnce)).toBeInTheDocument();
    const [, init] = callsTo(fetchMock, `POST ${base}/portal-invitations`)[0];
    expect(JSON.parse(init?.body as string)).toEqual({
      inviteeType: 'guardian',
      email: 'rosa.herrera@example.com',
    });

    fireEvent.click(region.getByRole('button', { name: texts.copyLink }));
    expect(await region.findByText(texts.copied)).toBeInTheDocument();
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(LINK);

    fireEvent.click(region.getByRole('button', { name: texts.done }));
    await waitFor(() => {
      expect(region.queryByDisplayValue(LINK)).not.toBeInTheDocument();
    });
    expect(
      await region.findByText('rosa.herrera@example.com'),
    ).toBeInTheDocument();
    expect(region.getByText(texts.counts(0, 1))).toBeInTheDocument();
    expect(screen.queryByText(LINK)).not.toBeInTheDocument();
  });

  it('says when the email already has access to this patient', async () => {
    stubServer({ create: () => apiError(409, 'ALREADY_HAS_ACCESS') });
    renderCard();

    fireEvent.click((await card()).getByRole('button', { name: texts.invite }));
    const region = await card();
    fireEvent.click(region.getByRole('radio', { name: texts.selfFemale }));
    fireEvent.change(region.getByLabelText(texts.emailLabel), {
      target: { value: 'andrea.herrera@example.com' },
    });
    fireEvent.click(region.getByRole('button', { name: texts.sendEmail }));

    expect(await region.findByText(texts.alreadyHasAccess)).toBeInTheDocument();
    expect(region.getByLabelText(texts.emailLabel)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('promises no email while email delivery is off', async () => {
    stubServer({ emailAuthEnabled: false });
    renderCard();

    fireEvent.click((await card()).getByRole('button', { name: texts.invite }));
    const region = await card();
    expect(region.getByText(texts.inviteHintLink)).toBeInTheDocument();
    expect(
      region.getByRole('button', { name: texts.createLink }),
    ).toBeInTheDocument();
    expect(
      region.queryByRole('button', { name: texts.sendEmail }),
    ).not.toBeInTheDocument();
  });

  it('lists active accesses and the pending invitation, and blocks a second one', async () => {
    stubServer({ accesses: [andrea, luis], invitation: rosaInvitation });
    renderCard();

    const region = await card();
    expect(await region.findByText(texts.counts(2, 1))).toBeInTheDocument();
    expect(region.getByText('Andrea Herrera')).toBeInTheDocument();
    expect(region.getAllByText(texts.relationship.guardian).length).toBe(2);
    expect(region.getByText('14/09/2026')).toBeInTheDocument();
    expect(region.getByText(texts.neverAccessed)).toBeInTheDocument();
    expect(region.getByText('28/11/2026')).toBeInTheDocument();
    expect(
      region.getByText(
        texts.pendingSentEmail(
          texts.relationship.guardian,
          '01/12/2026',
          '08/12/2026',
        ),
      ),
    ).toBeInTheDocument();
    expect(
      region.getByRole('button', { name: texts.inviteAnother }),
    ).toBeDisabled();
    expect(region.getByText(texts.inviteAnotherBlocked)).toBeInTheDocument();
  });

  it('revokes an access after confirming', async () => {
    const fetchMock = stubServer({ accesses: [andrea, luis] });
    renderCard();

    fireEvent.click(
      await (
        await card()
      ).findByRole('button', { name: texts.revokeOf('Luis Herrera') }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: texts.revokeTitle('Luis Herrera'),
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: texts.revokeConfirm }),
    );

    await waitFor(() => {
      expect(screen.queryByText('Luis Herrera')).not.toBeInTheDocument();
    });
    expect(
      callsTo(fetchMock, `POST ${base}/portal-access/${luis.id}/revoke`),
    ).toHaveLength(1);
  });

  it('keeps the access when the confirmation is dismissed', async () => {
    const fetchMock = stubServer({ accesses: [andrea] });
    renderCard();

    fireEvent.click(
      await (
        await card()
      ).findByRole('button', { name: texts.revokeOf('Andrea Herrera') }),
    );
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: texts.goBack }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Andrea Herrera')).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([path]) => path.endsWith('/revoke')),
    ).toBe(false);
  });

  it('cancels the pending invitation after confirming', async () => {
    const fetchMock = stubServer({ invitation: rosaInvitation });
    renderCard();

    fireEvent.click(
      await (
        await card()
      ).findByRole('button', { name: texts.cancelInvitation }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: texts.cancelTitle,
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: texts.cancelInvitation }),
    );

    expect(await screen.findByText(texts.noAccess)).toBeInTheDocument();
    expect(
      callsTo(
        fetchMock,
        `POST ${base}/portal-invitations/${rosaInvitation.id}/cancel`,
      ),
    ).toHaveLength(1);
  });

  it('shows the new link once after resending', async () => {
    stubServer({ invitation: rosaInvitation });
    renderCard();

    fireEvent.click(
      await (await card()).findByRole('button', { name: texts.resendEmail }),
    );

    expect(await screen.findByDisplayValue(NEW_LINK)).toBeInTheDocument();
    expect(screen.getByText(texts.linkOnce)).toBeInTheDocument();
  });

  it('shows assistants who has access without any control', async () => {
    stubServer({
      role: 'assistant',
      accesses: [andrea],
      invitation: rosaInvitation,
    });
    renderCard();

    const region = await card();
    expect(await region.findByText('Andrea Herrera')).toBeInTheDocument();
    for (const name of [
      texts.revokeOf('Andrea Herrera'),
      texts.resendEmail,
      texts.cancelInvitation,
      texts.inviteAnother,
    ]) {
      expect(region.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('says so when the access cannot be loaded', async () => {
    stubServer({ failGrants: true });
    renderCard();

    expect(await screen.findByText(texts.loadFailed)).toBeInTheDocument();
  });
});

describe('canManagePortalAccess', () => {
  it('lets owners and nutritionists manage, not assistants', () => {
    expect(canManagePortalAccess(me('owner'))).toBe(true);
    expect(canManagePortalAccess(me('nutritionist'))).toBe(true);
    expect(canManagePortalAccess(me('assistant'))).toBe(false);
    expect(canManagePortalAccess(null)).toBe(false);
  });
});

describe('rowInitials', () => {
  it('takes the first and last word of a name or an email', () => {
    expect(rowInitials('Andrea Herrera')).toBe('AH');
    expect(rowInitials('rosa.herrera@example.com')).toBe('RH');
    expect(rowInitials('mateo@example.com')).toBe('MA');
  });
});
