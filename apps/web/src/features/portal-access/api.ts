import {
  type CreatePortalInvitationInput,
  pendingPortalInvitationSchema,
  portalAccessSchema,
  portalInvitationWithLinkSchema,
} from '@nutri/schemas';
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { z } from 'zod';
import { ApiClientError, apiClient } from '@/lib/api-client';

/** Nested under the patient's key, so a patient invalidation covers them. */
export const portalAccessKeys = {
  all: (patientId: string) => ['patients', patientId, 'portal'] as const,
  grants: (patientId: string) =>
    [...portalAccessKeys.all(patientId), 'access'] as const,
  invitation: (patientId: string) =>
    [...portalAccessKeys.all(patientId), 'invitation'] as const,
};

const basePath = (patientId: string) => `/clinic/patients/${patientId}`;

/** Who can see the patient in the portal now (active grants). */
export function portalAccessQueryOptions(patientId: string) {
  return queryOptions({
    queryKey: portalAccessKeys.grants(patientId),
    queryFn: () =>
      apiClient.get(
        `${basePath(patientId)}/portal-access`,
        z.array(portalAccessSchema),
      ),
  });
}

/**
 * The pending invitation, if any. Never carries the link: only the create
 * and resend responses do (docs/portal.md, D1).
 */
export function portalInvitationQueryOptions(patientId: string) {
  return queryOptions({
    queryKey: portalAccessKeys.invitation(patientId),
    queryFn: () =>
      apiClient.get(
        `${basePath(patientId)}/portal-invitations`,
        pendingPortalInvitationSchema,
      ),
  });
}

function useInvalidatePortal(patientId: string) {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({
      queryKey: portalAccessKeys.all(patientId),
    });
}

/**
 * Creates an invitation. The response holds the only copy of the link: the
 * card keeps it in component state and never writes it to the query cache.
 */
export function useCreatePortalInvitation(patientId: string) {
  const invalidate = useInvalidatePortal(patientId);
  return useMutation({
    mutationFn: (body: CreatePortalInvitationInput) =>
      apiClient.post(
        `${basePath(patientId)}/portal-invitations`,
        body,
        portalInvitationWithLinkSchema,
      ),
    onSettled: invalidate,
  });
}

/** New token and expiry; the previous link stops working. */
export function useResendPortalInvitation(patientId: string) {
  const invalidate = useInvalidatePortal(patientId);
  return useMutation({
    mutationFn: (invitationId: string) =>
      apiClient.post(
        `${basePath(patientId)}/portal-invitations/${invitationId}/resend`,
        undefined,
        portalInvitationWithLinkSchema,
      ),
    onSettled: invalidate,
  });
}

export function useCancelPortalInvitation(patientId: string) {
  const invalidate = useInvalidatePortal(patientId);
  return useMutation({
    mutationFn: (invitationId: string) =>
      apiClient.postEmpty(
        `${basePath(patientId)}/portal-invitations/${invitationId}/cancel`,
      ),
    onSettled: invalidate,
  });
}

export function useRevokePortalAccess(patientId: string) {
  const invalidate = useInvalidatePortal(patientId);
  return useMutation({
    mutationFn: (accessId: string) =>
      apiClient.postEmpty(
        `${basePath(patientId)}/portal-access/${accessId}/revoke`,
      ),
    onSettled: invalidate,
  });
}

/** The API's error code (`ALREADY_HAS_ACCESS`, `INVITATION_PENDING`…). */
export function apiErrorCode(error: unknown): string | null {
  return error instanceof ApiClientError ? (error.body?.code ?? null) : null;
}
