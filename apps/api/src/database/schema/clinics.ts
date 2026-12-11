import { DEFAULT_CLINIC_TIME_ZONE } from '@nutri/schemas';
import { pgTable, text } from 'drizzle-orm/pg-core';
import { baseColumns } from './columns';

export const clinics = pgTable('clinics', {
  ...baseColumns,
  name: text().notNull(),
  /**
   * IANA zone that defines the clinic's calendar day («today»). Validated
   * with `timeZoneSchema` before every write (docs/architecture.md, «Time
   * zones and calendar dates»).
   */
  timeZone: text().notNull().default(DEFAULT_CLINIC_TIME_ZONE),
});
