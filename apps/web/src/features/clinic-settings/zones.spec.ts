import { timeZoneSchema } from '@nutri/schemas';
import { timeZoneCities } from '@/i18n/time-zone-cities';
import { ZONE_ALIASES } from './zone-table';
import {
  canonicalZoneId,
  searchZones,
  zoneGroups,
  zoneLabel,
  zoneOf,
} from './zones';

const all = zoneGroups().flatMap(({ zones }) => zones);
const ids = all.map(({ id }) => id);
const cities = (query: string) => searchZones(query).map(({ city }) => city);

describe('zoneGroups', () => {
  it('offers only zones the API accepts', () => {
    expect(ids.filter((id) => !timeZoneSchema.safeParse(id).success)).toEqual(
      [],
    );
  });

  it('offers each zone once, never under an alias', () => {
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => id in ZONE_ALIASES)).toEqual([]);
  });

  it('covers every zone the system knows', () => {
    const known = Intl.supportedValuesOf('timeZone').filter(
      (id) => timeZoneSchema.safeParse(id).success && id !== 'UTC',
    );

    expect(known.length).toBeGreaterThan(300);
    expect(known.filter((id) => !ids.includes(canonicalZoneId(id)))).toEqual(
      [],
    );
  });

  it('lists Latin America and Spain first, then the rest from A to Z', () => {
    const [nearby, world] = zoneGroups();

    expect(nearby.zones.slice(0, 9).map(({ city }) => city)).toEqual([
      'Caracas',
      'Bogotá',
      'Ciudad de México',
      'Lima',
      'Buenos Aires',
      'Santiago',
      'Madrid',
      'Islas Canarias',
      'Araguaína',
    ]);
    expect(world.zones[0]).toEqual({
      id: 'Africa/Abidjan',
      city: 'Abiyán',
      country: 'Côte d’Ivoire',
    });
  });

  it('names only zones of the table in Spanish', () => {
    expect(
      Object.keys(timeZoneCities).filter((id) => !ids.includes(id)),
    ).toEqual([]);
  });
});

describe('zoneOf', () => {
  it('knows a saved zone by any of its names', () => {
    const buenosAires = {
      id: 'America/Argentina/Buenos_Aires',
      city: 'Buenos Aires',
      country: 'Argentina',
    };

    expect(zoneOf('America/Argentina/Buenos_Aires')).toEqual(buenosAires);
    // What Chrome reports in Argentina.
    expect(zoneOf('America/Buenos_Aires')).toEqual(buenosAires);
  });

  it('still reads well for a saved zone outside the table', () => {
    expect(zoneOf('US/East_Indiana')).toEqual({
      id: 'US/East_Indiana',
      city: 'East Indiana',
      country: null,
    });
    expect(zoneOf('UTC').city).toBe('UTC');
  });
});

describe('zoneLabel', () => {
  it('shows the offset in force, daylight saving included', () => {
    const santiago = zoneOf('America/Santiago');

    expect(zoneLabel(santiago, new Date('2026-12-10T12:00:00Z'))).toBe(
      'Santiago (UTC−3)',
    );
    expect(zoneLabel(santiago, new Date('2026-07-10T12:00:00Z'))).toBe(
      'Santiago (UTC−4)',
    );
  });
});

describe('searchZones', () => {
  it('ignores accents and case', () => {
    expect(cities('bogota')).toEqual(['Bogotá']);
    expect(cities('  BOGOTÁ ')).toEqual(['Bogotá']);
  });

  it('finds the zones of a country', () => {
    expect(cities('espana').slice(0, 3)).toEqual([
      'Madrid',
      'Islas Canarias',
      'Ceuta',
    ]);
    expect(cities('mexico')).toContain('Tijuana');
  });

  it('takes words in any order, ignoring short ones', () => {
    expect(cities('chile santiago')).toEqual(['Santiago']);
    expect(cities('Santiago de Chile')).toEqual(['Santiago']);
  });

  it("finds a city by the zone's own name", () => {
    expect(cities('new york')).toEqual(['Nueva York']);
  });

  it('finds nothing for an unknown place', () => {
    expect(cities('Atlantida')).toEqual([]);
  });
});
