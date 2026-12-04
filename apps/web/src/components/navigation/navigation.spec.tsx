import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { t } from '@/i18n';
import { BottomNav } from './bottom-nav';
import { Sidebar } from './sidebar';

function renderAt(path: string) {
  const rootRoute = createRootRoute({
    component: () => (
      <>
        <Sidebar comingSoonTo="/proximamente" />
        <BottomNav />
        <Outlet />
      </>
    ),
  });
  const routes = [
    '/',
    '/patients',
    '/patients/$patientId',
    '/proximamente',
  ].map((routePath) =>
    createRoute({ getParentRoute: () => rootRoute, path: routePath }),
  );
  const router = createRouter({
    routeTree: rootRoute.addChildren(routes),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  return render(<RouterProvider router={router} />);
}

describe('Sidebar and BottomNav', () => {
  it('keep Pacientes active inside a patient profile', async () => {
    renderAt('/patients/00000000-0000-4000-8000-000000000001');

    const links = await screen.findAllByRole('link', { name: t.nav.patients });
    for (const link of links) {
      expect(link).toHaveAttribute('aria-current', 'page');
    }
    for (const link of screen.getAllByRole('link', { name: t.nav.home })) {
      expect(link).not.toHaveAttribute('aria-current');
    }
  });

  it('show coming-soon features as disabled', async () => {
    renderAt('/patients');

    expect(
      await screen.findByRole('button', {
        name: t.comingSoon.features.agenda.menu,
      }),
    ).toBeDisabled();
  });

  it('reach the Próximamente screen from the sidebar and the phone bar', async () => {
    renderAt('/patients');

    const links = await screen.findAllByRole('link', {
      name: t.nav.comingSoon,
    });
    // One in the sidebar heading, one in the phone bar.
    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link).toHaveAttribute('href', '/proximamente');
      expect(link).not.toHaveAttribute('aria-current');
    }
  });

  it('mark Próximamente as the current page on its screen', async () => {
    renderAt('/proximamente');

    const links = await screen.findAllByRole('link', {
      name: t.nav.comingSoon,
    });
    for (const link of links) {
      expect(link).toHaveAttribute('aria-current', 'page');
    }
    for (const link of screen.getAllByRole('link', { name: t.nav.patients })) {
      expect(link).not.toHaveAttribute('aria-current');
    }
  });
});
