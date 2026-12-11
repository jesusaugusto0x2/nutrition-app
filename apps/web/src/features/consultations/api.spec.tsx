import { type QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createQueryClient } from '@/app/query-client';
import { homeKeys } from '@/features/home/api';
import { patientKeys } from '@/features/patients/api';
import { portalKeys } from '@/features/portal/api';
import { consultationKeys, useDeleteConsultation } from './api';

const patientId = '00000000-0000-4000-8000-000000000001';
const consultationId = '00000000-0000-4000-8000-0000000000c1';

function wrapperFor(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

describe('useDeleteConsultation', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('deletes the consultation and invalidates every view that shows it', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(new Response(null, { status: 204 })),
    );
    vi.stubGlobal('fetch', fetchMock);
    const queryClient = createQueryClient(vi.fn());
    // Cached, inactive data of each screen that lists consultations.
    const keys = [
      consultationKeys.byPatient(patientId),
      patientKeys.list(),
      homeKeys.all,
      portalKeys.progress(patientId),
    ];
    for (const key of keys) queryClient.setQueryData(key, []);

    const { result } = renderHook(
      () => useDeleteConsultation(patientId, consultationId),
      { wrapper: wrapperFor(queryClient) },
    );
    result.current.mutate();

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/clinic/patients/${patientId}/consultations/${consultationId}`,
      expect.objectContaining({ method: 'DELETE' }),
    );
    for (const key of keys) {
      expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
    }
  });
});
