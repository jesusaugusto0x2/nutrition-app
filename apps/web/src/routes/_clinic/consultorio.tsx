import { createFileRoute } from '@tanstack/react-router';
import { ClinicSettingsScreen } from '@/features/clinic-settings/components/clinic-settings-screen';

export const Route = createFileRoute('/_clinic/consultorio')({
  component: ClinicSettingsScreen,
});
