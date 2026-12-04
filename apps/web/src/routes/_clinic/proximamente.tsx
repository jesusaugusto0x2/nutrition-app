import { createFileRoute } from '@tanstack/react-router';
import { ComingSoonPage } from '@/features/coming-soon/components/coming-soon-page';

export const Route = createFileRoute('/_clinic/proximamente')({
  component: ComingSoonPage,
});
