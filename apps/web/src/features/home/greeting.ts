import { t } from '@/i18n';

/**
 * «Buenos días» from 05:00 until noon, «Buenas tardes» until 19:00, then
 * «Buenas noches», by the device's local hour.
 */
export function greetingFor(hour: number): string {
  if (hour >= 5 && hour < 12) {
    return t.home.greeting.morning;
  }
  if (hour >= 12 && hour < 19) {
    return t.home.greeting.afternoon;
  }
  return t.home.greeting.evening;
}
