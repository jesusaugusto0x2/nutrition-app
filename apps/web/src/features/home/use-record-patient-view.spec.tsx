import type { AuthMe, Patient } from '@nutri/schemas';
import { fireEvent, screen } from '@testing-library/react';
import {
  type FetchMock,
  json,
  noContent,
  openApp,
  serverError,
  stubApi,
} from '@/features/auth/testing';
import { t } from '@/i18n';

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

const patient: Patient = {
  id: '00000000-0000-4000-8000-000000000003',
  firstName: 'Laura',
  lastName: 'Méndez',
  birthDate: '1992-04-10',
  sex: 'female',
  phone: null,
  address: null,
  archivedAt: null,
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-01T10:00:00.000Z',
};

const viewsPath = `/api/clinic/patients/${patient.id}/views`;

function openProfile(views: () => Response = noContent) {
  const fetchMock = stubApi({
    '/api/auth/me': () => json(200, staff),
    [`/api/clinic/patients/${patient.id}`]: () => json(200, patient),
    [`/api/clinic/patients/${patient.id}/history`]: () =>
      json(200, { history: null }),
    [`/api/clinic/patients/${patient.id}/consultations`]: () => json(200, []),
    [`/api/clinic/patients/${patient.id}/notes`]: () => json(200, []),
    [`/api/clinic/patients/${patient.id}/portal-access`]: () => json(200, []),
    [`/api/clinic/patients/${patient.id}/portal-invitations`]: () =>
      json(200, { invitation: null }),
    [viewsPath]: views,
  });
  openApp(`/patients/${patient.id}`);
  return fetchMock;
}

function viewPosts(fetchMock: FetchMock) {
  return fetchMock.mock.calls.filter(
    (call) =>
      call[0] === viewsPath &&
      (call as unknown as [string, RequestInit])[1].method === 'POST',
  );
}

describe('useRecordPatientView', () => {
  it('records one view when the profile opens, also across its tabs', async () => {
    const fetchMock = openProfile();
    await screen.findByRole('heading', { name: 'Laura Méndez' });

    expect(viewPosts(fetchMock)).toHaveLength(1);

    fireEvent.click(screen.getByRole('tab', { name: t.profileTabs.notes }));
    await screen.findByText(t.notes.empty);

    expect(viewPosts(fetchMock)).toHaveLength(1);
  });

  it('keeps the profile on screen when recording the view fails', async () => {
    const fetchMock = openProfile(serverError);

    expect(
      await screen.findByRole('heading', { name: 'Laura Méndez' }),
    ).toBeInTheDocument();
    expect(viewPosts(fetchMock)).toHaveLength(1);
    expect(screen.queryByText(t.common.errorTitle)).not.toBeInTheDocument();
  });
});
