import {
  type AuthMe,
  clinicSettingsSchema,
  type UpdateClinicSettingsInput,
} from '@nutri/schemas';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authKeys } from '@/features/auth/api';
import { homeKeys } from '@/features/home/api';
import { portalKeys } from '@/features/portal/api';
import { apiClient } from '@/lib/api-client';

/**
 * Changes the clinic's settings (owner only; the API answers 403 to anyone
 * else). The zone decides every «today», so on success `me` takes it at once
 * (staff screens compute «today» from it, even if the refetch fails), and
 * what else depends on it is refreshed: `me` itself, Inicio, whose day the
 * API decides, and the portal, where the same account may have a profile of
 * this clinic.
 */
export function useUpdateClinicSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateClinicSettingsInput) =>
      apiClient.patch('/clinic/settings', body, clinicSettingsSchema),
    onSuccess: ({ timeZone }) => {
      queryClient.setQueryData<AuthMe | null>(authKeys.me, (me) =>
        me
          ? {
              ...me,
              memberships: me.memberships.map((membership, index) =>
                index === 0 ? { ...membership, timeZone } : membership,
              ),
            }
          : me,
      );
      // Not on screen here: dropped, so Inicio never opens on the old day.
      queryClient.removeQueries({ queryKey: homeKeys.all });
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: authKeys.me }),
        queryClient.invalidateQueries({ queryKey: portalKeys.all }),
      ]);
    },
  });
}
