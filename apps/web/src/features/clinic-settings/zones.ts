import { locale } from '@/i18n';
import { timeZoneCities } from '@/i18n/time-zone-cities';
import { formatUtcOffset } from '@/lib/format';
import { normalizeForSearch } from '@/lib/parse';
import { clockIn } from '@/lib/time-zone';
import { ZONE_ALIASES, ZONES_BY_COUNTRY } from './zone-table';

/** A time zone as a person knows it: a city and its country, in Spanish. */
export interface Zone {
  /** IANA name, what the API stores. */
  id: string;
  city: string;
  /** `null` for a saved zone outside the table, such as `UTC`. */
  country: string | null;
}

export interface ZoneGroup {
  key: 'nearby' | 'world';
  zones: readonly Zone[];
}

/** «Latinoamérica y España», listed before the rest of the world. */
const NEARBY_COUNTRIES =
  'AR BO BR CL CO CR CU DO EC ES GT HN HT MX NI PA PE PR PY SV UY VE'.split(
    ' ',
  );

/** Shown first, in the design's order; the others follow from A to Z. */
const FIRST_ZONES = [
  'America/Caracas',
  'America/Bogota',
  'America/Mexico_City',
  'America/Lima',
  'America/Argentina/Buenos_Aires',
  'America/Santiago',
  'Europe/Madrid',
  'Atlantic/Canary',
];

/** The table's name for a zone, whichever alias it is known by. */
export function canonicalZoneId(timeZone: string): string {
  return ZONE_ALIASES[timeZone] ?? timeZone;
}

/** `America/Porto_Velho` → `Porto Velho`. */
function nameInId(id: string): string {
  return id.slice(id.lastIndexOf('/') + 1).replaceAll('_', ' ');
}

const countryNames = new Intl.DisplayNames(locale, { type: 'region' });

let catalog: {
  groups: readonly ZoneGroup[];
  byId: ReadonlyMap<string, Zone>;
} | null = null;

/** Built on first use: nobody pays for it until the settings open. */
function zoneCatalog() {
  if (!catalog) {
    // An older browser may not know a recent zone and could not show its time.
    const known = new Set(
      Intl.supportedValuesOf('timeZone').map(canonicalZoneId),
    );
    const nearby: Zone[] = [];
    const world: Zone[] = [];
    for (const [code, ids] of Object.entries(ZONES_BY_COUNTRY)) {
      const country = countryNames.of(code) ?? code;
      const group = NEARBY_COUNTRIES.includes(code) ? nearby : world;
      for (const id of ids.split(' ').filter((name) => known.has(name))) {
        group.push({ id, city: timeZoneCities[id] ?? nameInId(id), country });
      }
    }
    const { compare } = new Intl.Collator(locale);
    const rank = ({ id }: Zone) => {
      const position = FIRST_ZONES.indexOf(id);
      return position === -1 ? FIRST_ZONES.length : position;
    };
    const byCity = (a: Zone, b: Zone) => compare(a.city, b.city);
    nearby.sort((a, b) => rank(a) - rank(b) || byCity(a, b));
    world.sort(byCity);
    catalog = {
      groups: [
        { key: 'nearby', zones: nearby },
        { key: 'world', zones: world },
      ],
      byId: new Map([...nearby, ...world].map((zone) => [zone.id, zone])),
    };
  }
  return catalog;
}

/** Every zone to choose from, without aliases. */
export function zoneGroups(): readonly ZoneGroup[] {
  return zoneCatalog().groups;
}

/**
 * A saved zone as a person knows it. The API accepts any IANA name, so one
 * outside the table still reads well: its city comes from its own name.
 */
export function zoneOf(timeZone: string): Zone {
  return (
    zoneCatalog().byId.get(canonicalZoneId(timeZone)) ?? {
      id: timeZone,
      city: nameInId(timeZone),
      country: null,
    }
  );
}

/** «Caracas (UTC−4)», with the offset in force at `now`. */
export function zoneLabel(zone: Zone, now: Date): string {
  const { offsetMinutes } = clockIn(zone.id, now);
  return `${zone.city} (${formatUtcOffset(offsetMinutes)})`;
}

/**
 * Zones whose city or country contains every word of `query`, in any order
 * and ignoring case and accents. The IANA name counts too, for who types
 * «New York». Short words («de», «la») only count when there is no other.
 */
export function searchZones(query: string): Zone[] {
  const typed = normalizeForSearch(query).split(/\s+/).filter(Boolean);
  const long = typed.filter((word) => word.length > 2);
  const words = long.length > 0 ? long : typed;
  return zoneGroups().flatMap(({ zones }) =>
    zones.filter((zone) => {
      const text = normalizeForSearch(
        `${zone.city} ${zone.country ?? ''} ${nameInId(zone.id)}`,
      );
      return words.every((word) => text.includes(word));
    }),
  );
}
