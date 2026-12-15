import {
  answersToSend,
  countAnswers,
  historyFormDefaults,
  historyFormSchema,
  pathologyProblem,
  visibleAntecedents,
} from './history-form-schema';

const CARACAS = 'America/Caracas';
const TODAY = '2026-12-10';

const laura = { sex: 'female' as const, birthDate: '1992-08-18' };

describe('historyFormSchema', () => {
  it('parses the typed date, weight and height into API values', () => {
    const values = historyFormSchema(laura, CARACAS).parse({
      ...historyFormDefaults(null, TODAY),
      historyDate: '10/03/2026',
      weightKg: '72,4',
      heightM: '162',
    });

    expect(values.historyDate).toBe('2026-03-10');
    expect(values.weightKg).toBe(72.4);
    expect(values.heightM).toBe(1.62);
  });

  it('keeps empty weight and height as null', () => {
    const values = historyFormSchema(laura, CARACAS).parse({
      ...historyFormDefaults(null, TODAY),
      historyDate: '10/03/2026',
    });

    expect(values.weightKg).toBeNull();
    expect(values.heightM).toBeNull();
  });

  it('rejects a date before the birth date and an impossible weight', () => {
    const result = historyFormSchema(laura, CARACAS).safeParse({
      ...historyFormDefaults(null, TODAY),
      historyDate: '01/01/1990',
      weightKg: '900',
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      'historyDate',
      'weight',
    ]);
  });
});

describe('historyFormSchema date rule', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("judges «not in the future» in the clinic's zone", () => {
    // 23:30 on the 10th in Caracas, already the 11th in Auckland.
    vi.useFakeTimers({
      now: new Date('2026-12-11T03:30:00Z'),
      toFake: ['Date'],
    });
    const tomorrow = {
      ...historyFormDefaults(null, TODAY),
      historyDate: '11/12/2026',
    };

    expect(historyFormSchema(laura, CARACAS).safeParse(tomorrow).success).toBe(
      false,
    );
    expect(
      historyFormSchema(laura, 'Pacific/Auckland').safeParse(tomorrow).success,
    ).toBe(true);
  });
});

describe('visibleAntecedents', () => {
  it('hides menopause for a 33-year-old woman and shows menstruation', () => {
    const keys = visibleAntecedents(laura, '10/03/2026', TODAY);

    expect(keys).toContain('menstruation');
    expect(keys).not.toContain('menopause');
  });

  it('judges age on the typed history date', () => {
    expect(visibleAntecedents(laura, '18/08/2032', TODAY)).toContain(
      'menopause',
    );
  });

  it('hides both conditional antecedents for a man', () => {
    const keys = visibleAntecedents(
      { sex: 'male', birthDate: '1979-11-02' },
      '10/03/2026',
      TODAY,
    );

    expect(keys).not.toContain('menstruation');
    expect(keys).not.toContain('menopause');
    expect(keys).toHaveLength(15);
  });
});

describe('answersToSend', () => {
  it('sends only yes/no answers of applicable antecedents', () => {
    expect(
      answersToSend(
        {
          stress: 'yes',
          insomnia: 'unanswered',
          menopause: 'no',
          diabetes: 'no',
        },
        ['stress', 'insomnia', 'diabetes'],
      ),
    ).toEqual({ stress: 'yes', diabetes: 'no' });
  });
});

describe('countAnswers', () => {
  it('counts answered and unanswered applicable antecedents', () => {
    expect(
      countAnswers({ stress: 'yes', insomnia: 'unanswered', menopause: 'no' }, [
        'stress',
        'insomnia',
        'diabetes',
      ]),
    ).toEqual({ answered: 1, unanswered: 2 });
  });
});

describe('pathologyProblem', () => {
  it('refuses blank and repeated names, ignoring case', () => {
    expect(pathologyProblem('  ', [])).toBe('blank');
    expect(pathologyProblem('asma', ['Asma'])).toBe('duplicate');
    expect(pathologyProblem('Asma', ['Gota'])).toBeNull();
  });

  it('refuses a name past the limit', () => {
    const full = Array.from({ length: 30 }, (_, index) => `P${index}`);
    expect(pathologyProblem('Asma', full)).toBe('limit');
  });
});
