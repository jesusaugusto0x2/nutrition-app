import { sql, type SQL } from 'drizzle-orm';

/**
 * The one order of a patient's consultations: date, hour, registration time,
 * and the id so that no two are ever equal. A consultation without an hour
 * counts as the last of its day (`24:00`, after every real hour). Use it for
 * every «latest», «previous» or «first» (docs/patients.md, «Consultation hour
 * and type»), both to sort (`order by ${consultationOrder('c')} desc`) and to
 * compare two rows with `<`.
 *
 * Takes the table's name or alias in the query, since drizzle renders an
 * interpolated column unqualified, which a subquery would resolve against
 * its own table.
 */
export function consultationOrder(table: 'consultations' | 'c' | 'p'): SQL {
  const t = sql.raw(table);
  return sql`(${t}.date, coalesce(${t}.time, '24:00'::time), ${t}.created_at, ${t}.id)`;
}
