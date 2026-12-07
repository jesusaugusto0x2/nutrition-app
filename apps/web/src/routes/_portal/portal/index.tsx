import { createFileRoute, redirect } from '@tanstack/react-router';

/** `/portal` (the portal's home path) opens «Inicio», keeping `?patient=`. */
export const Route = createFileRoute('/_portal/portal/')({
  beforeLoad: ({ search }) => {
    throw redirect({ to: '/portal/inicio', search, replace: true });
  },
});
