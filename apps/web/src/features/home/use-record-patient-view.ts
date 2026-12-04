import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { homeKeys, recordPatientView } from './api';

/**
 * Records one visit each time a patient's area opens (`$patientId` layout):
 * moving between its tabs and forms is the same visit, and hovering a link
 * (which preloads the profile's data) is not one. Runs from an effect, never
 * from a loader, so preloading cannot trigger it. The ref keeps Strict
 * Mode's second effect run from posting twice.
 */
export function useRecordPatientView(patientId: string) {
  const queryClient = useQueryClient();
  const recorded = useRef<string | null>(null);

  useEffect(() => {
    if (recorded.current === patientId) {
      return;
    }
    recorded.current = patientId;
    void recordPatientView(patientId).then((ok) => {
      if (ok) {
        void queryClient.invalidateQueries({ queryKey: homeKeys.all });
      }
    });
  }, [patientId, queryClient]);
}
