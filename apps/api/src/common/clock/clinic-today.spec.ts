import { ZodValidationException } from 'nestjs-zod';
import { ZodError } from 'zod';
import { assertNotAfterClinicToday, clinicToday } from './clinic-today';

const clockAt = (iso: string) => ({ now: () => new Date(iso) });

describe('clinicToday', () => {
  it('is still yesterday in Caracas at 23:30 local, when UTC is already tomorrow', () => {
    expect(
      clinicToday(clockAt('2026-12-11T03:30:00Z'), 'America/Caracas'),
    ).toBe('2026-12-10');
  });

  it('is already tomorrow in Auckland while UTC is still today', () => {
    expect(
      clinicToday(clockAt('2026-12-10T12:00:00Z'), 'Pacific/Auckland'),
    ).toBe('2026-12-11');
  });
});

describe('assertNotAfterClinicToday', () => {
  it('accepts today', () => {
    expect(() =>
      assertNotAfterClinicToday('2026-12-10', '2026-12-10', ['date']),
    ).not.toThrow();
  });

  it('rejects tomorrow as a validation error on the given path', () => {
    let thrown: unknown;
    try {
      assertNotAfterClinicToday('2026-12-11', '2026-12-10', ['date']);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ZodValidationException);
    const zodError = (thrown as ZodValidationException).getZodError();
    expect(zodError).toBeInstanceOf(ZodError);
    expect((zodError as ZodError).issues).toEqual([
      expect.objectContaining({
        code: 'custom',
        path: ['date'],
        message: 'Date cannot be in the future',
      }),
    ]);
  });
});
