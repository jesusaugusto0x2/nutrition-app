import { QueryClient } from '@tanstack/react-query';
import type { AnyRoute } from '@tanstack/react-router';
import { configure } from '@testing-library/react';
// Adds DOM matchers (toBeInTheDocument, toHaveAttribute, ...) to Vitest.
import '@testing-library/jest-dom/vitest';

/*
 * `findBy*` and `waitFor` give up after 1 s by default. The first render of a
 * file loads the lazy routes, which takes longer than that while `pnpm test`
 * runs every project at once, or on a slow CI runner. A passing wait returns
 * as soon as it can, so a longer limit only slows down failures.
 */
configure({ asyncUtilTimeout: 5000 });

/*
 * The screens are lazy: each route's component loads on the first visit. In a
 * spec that visit is the first test, which took 4 to 5 s on a CI runner
 * against 0.5 s for the next ones, and went over the 5 s limit of a test as
 * the app grew. So importing the router here also loads every screen: the
 * time counts as the file's import, not as a test's. `/dev/components` is
 * left out, since only its own spec opens it and it imports the whole catalog.
 *
 * Routers in specs never show the pending component. While a navigation
 * loads, the router arms a `defaultPendingMs` timer to show it; a spec that
 * ends before the load settles leaves that timer behind, and when it fires
 * after the file has finished, React touches a `window` jsdom already tore
 * down. Every test passes, but Vitest reports the unhandled rejection
 * ("window is not defined") and fails the run. `Infinity` is the router's own
 * "never show it", which arms no timer. No spec asserts the loading state.
 */
vi.mock('@/app/router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/router')>();
  const loader = actual.createAppRouter(new QueryClient());
  await Promise.all(
    Object.values<AnyRoute>(loader.routesById)
      .filter((route) => !route.id.startsWith('/dev/'))
      .map((route) => loader.loadRouteChunk(route)),
  );
  return {
    ...actual,
    createAppRouter: (...args: Parameters<typeof actual.createAppRouter>) => {
      const router = actual.createAppRouter(...args);
      router.update({ ...router.options, defaultPendingMs: Infinity });
      return router;
    },
  };
});
