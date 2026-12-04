import { createFileRoute } from '@tanstack/react-router';
import { homeQueryOptions } from '@/features/home/api';
import { HomeScreen } from '@/features/home/components/home-screen';

export const Route = createFileRoute('/_clinic/inicio')({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(homeQueryOptions()),
  component: HomeScreen,
});
