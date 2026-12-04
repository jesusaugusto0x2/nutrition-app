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
  return {
    ...actual,
    createAppRouter: (...args: Parameters<typeof actual.createAppRouter>) => {
      const router = actual.createAppRouter(...args);
      router.update({ ...router.options, defaultPendingMs: Infinity });
      return router;
    },
  };
});
