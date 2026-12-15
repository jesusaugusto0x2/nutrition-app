import { DEFAULT_CLINIC_TIME_ZONE } from '@nutri/schemas';
import { useQuery } from '@tanstack/react-query';
import { todayIn } from '@/lib/time-zone';
import { meQueryOptions } from './api';

/**
 * Time zone of the clinic the staff user works in: the first membership, the
 * one the API uses for every request. Only reads `me`, which the layout
 * guard keeps fresh (`enabled: false` adds no request). The default covers
 * the moment of signing out, when `me` is already `null`.
 */
export function useClinicTimeZone(): string {
  const { data: me } = useQuery({ ...meQueryOptions(), enabled: false });
  return me?.memberships[0]?.timeZone ?? DEFAULT_CLINIC_TIME_ZONE;
}

/**
 * The clinic's «today» (`YYYY-MM-DD`) as of this render, for what the screen
 * shows. Form rules use `useClinicTimeZone` and compute it when they run, so
 * a form left open past midnight is still judged right.
 */
export function useClinicToday(): string {
  return todayIn(useClinicTimeZone());
}
