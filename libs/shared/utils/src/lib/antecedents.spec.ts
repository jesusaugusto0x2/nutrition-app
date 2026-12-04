import { ANTECEDENT_KEYS } from '@nutri/schemas';
import {
  applicableAntecedents,
  isAntecedentApplicable,
} from './antecedents.js';

const laura = { sex: 'female', birthDate: '1992-08-18' } as const;
const carlos = { sex: 'male', birthDate: '1979-11-02' } as const;

describe('applicableAntecedents', () => {
  it('hides menopause from a 33-year-old woman, as in the design', () => {
    const keys = applicableAntecedents(laura, '2026-03-10');

    expect(keys).toContain('menstruation');
    expect(keys).not.toContain('menopause');
    expect(keys).toHaveLength(ANTECEDENT_KEYS.length - 1);
  });

  it('shows menopause to a woman from her 40th birthday', () => {
    const woman = { sex: 'female', birthDate: '1986-05-10' } as const;

    expect(isAntecedentApplicable('menopause', woman, '2026-05-09')).toBe(
      false,
    );
    expect(isAntecedentApplicable('menopause', woman, '2026-05-10')).toBe(true);
  });

  it('hides the female-only antecedents from men at any age', () => {
    const keys = applicableAntecedents(carlos, '2026-10-16');

    expect(keys).not.toContain('menstruation');
    expect(keys).not.toContain('menopause');
    expect(keys).toContain('hypertension');
  });

  it('hides menstruation from a girl under 9', () => {
    const girl = { sex: 'female', birthDate: '2020-01-15' } as const;

    expect(isAntecedentApplicable('menstruation', girl, '2026-06-01')).toBe(
      false,
    );
    expect(isAntecedentApplicable('menstruation', girl, '2029-01-15')).toBe(
      true,
    );
  });

  it('keeps the form order', () => {
    expect(applicableAntecedents(carlos, '2026-10-16').slice(0, 3)).toEqual([
      'hypertension',
      'heartDisease',
      'cholesterol',
    ]);
  });
});
