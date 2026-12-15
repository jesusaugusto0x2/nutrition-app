import type { Consultation } from '@nutri/schemas';
import { formatDate } from '@/lib/format';
import {
  comesAfter,
  consultationFormDraftFrom,
  draftFrom,
  emptyConsultationFormDraft,
  isTimeUnreadable,
  readConsultationFormDraft,
  readConsultationFormMeasures,
  readDraft,
} from './record-draft';

const TODAY = '2026-12-10';
const NOW = { date: TODAY, time: '09:15' };

const consultation: Consultation = {
  id: '00000000-0000-4000-8000-000000000001',
  patientId: '00000000-0000-4000-8000-000000000002',
  date: '2026-06-02',
  time: '10:30',
  type: 'follow_up',
  weightKg: 66.9,
  heightM: 1.62,
  armCm: 29,
  waistCm: 85.5,
  legCm: null,
  hipCm: 100,
  notes: null,
  createdAt: '2026-06-02T10:00:00.000Z',
  updatedAt: '2026-06-02T10:00:00.000Z',
};

describe('draftFrom', () => {
  it('formats values as the user reads them', () => {
    expect(draftFrom(consultation)).toEqual({
      date: '02/06/2026',
      weightKg: '66,9',
      armCm: '29',
      waistCm: '85,5',
      legCm: '',
      hipCm: '100',
    });
  });
});

describe('readDraft', () => {
  it('reads back an unchanged draft', () => {
    expect(readDraft(draftFrom(consultation))).toEqual({
      date: '2026-06-02',
      weightKg: 66.9,
      armCm: 29,
      waistCm: 85.5,
      legCm: null,
      hipCm: 100,
    });
  });

  it('turns cleared measurements into null', () => {
    const draft = { ...draftFrom(consultation), armCm: ' ' };
    expect(readDraft(draft)?.armCm).toBeNull();
  });

  it('cannot be saved without a valid date and weight', () => {
    const draft = draftFrom(consultation);
    expect(readDraft({ ...draft, date: '31/02/2026' })).toBeNull();
    expect(readDraft({ ...draft, weightKg: '' })).toBeNull();
    expect(readDraft({ ...draft, weightKg: '0' })).toBeNull();
  });

  it('cannot be saved with an unreadable measurement', () => {
    expect(
      readDraft({ ...draftFrom(consultation), waistCm: 'ochenta' }),
    ).toBeNull();
  });
});

describe('emptyConsultationFormDraft', () => {
  it('starts at the given date and hour with everything else blank', () => {
    const draft = emptyConsultationFormDraft(NOW);
    expect(draft.date).toBe(formatDate(TODAY));
    expect(draft.time).toBe('09:15');
    expect(draft.weightKg).toBe('');
    expect(draft.heightM).toBe('');
    expect(draft.notes).toBe('');
  });
});

describe('consultationFormDraftFrom', () => {
  it('adds the hour, height and notes to the record draft', () => {
    expect(
      consultationFormDraftFrom({ ...consultation, notes: 'Retuvo líquidos' }),
    ).toEqual({
      date: '02/06/2026',
      time: '10:30',
      weightKg: '66,9',
      heightM: '1,62',
      armCm: '29',
      waistCm: '85,5',
      legCm: '',
      hipCm: '100',
      notes: 'Retuvo líquidos',
    });
  });

  it('leaves the hour empty for a consultation without one', () => {
    expect(
      consultationFormDraftFrom({ ...consultation, time: null }).time,
    ).toBe('');
  });
});

describe('readConsultationFormDraft', () => {
  it('reads back an unchanged draft', () => {
    expect(
      readConsultationFormDraft(
        consultationFormDraftFrom({
          ...consultation,
          notes: 'Retuvo líquidos',
        }),
        TODAY,
      ),
    ).toEqual({
      date: '2026-06-02',
      time: '10:30',
      weightKg: 66.9,
      heightM: 1.62,
      armCm: 29,
      waistCm: 85.5,
      legCm: null,
      hipCm: 100,
      notes: 'Retuvo líquidos',
    });
  });

  it('reads a height typed in centimeters and empty notes as null', () => {
    const draft = {
      ...emptyConsultationFormDraft(NOW),
      date: '02/06/2026',
      weightKg: '66,9',
      heightM: '162',
    };
    const values = readConsultationFormDraft(draft, TODAY);
    expect(values?.heightM).toBe(1.62);
    expect(values?.notes).toBeNull();
  });

  it('cannot be saved without weight or with an unreadable height', () => {
    const draft = consultationFormDraftFrom(consultation);
    expect(
      readConsultationFormDraft({ ...draft, weightKg: '' }, TODAY),
    ).toBeNull();
    expect(
      readConsultationFormDraft({ ...draft, heightM: 'alta' }, TODAY),
    ).toBeNull();
  });
});

describe('readConsultationFormDraft hour', () => {
  const draft = consultationFormDraftFrom(consultation);

  it('reads an empty hour as none', () => {
    expect(
      readConsultationFormDraft({ ...draft, time: ' ' }, TODAY),
    ).toMatchObject({ time: null });
  });

  it('cannot be saved with an unreadable hour', () => {
    expect(isTimeUnreadable('25:00')).toBe(true);
    expect(
      readConsultationFormDraft({ ...draft, time: '25:00' }, TODAY),
    ).toBeNull();
  });
});

describe('comesAfter', () => {
  const at = (date: string, time: string | null) => ({ date, time });

  it('compares the date, then the hour', () => {
    expect(comesAfter(at('2026-12-10', null), at('2026-12-09', '23:59'))).toBe(
      true,
    );
    expect(
      comesAfter(at('2026-12-10', '09:15'), at('2026-12-10', '15:00')),
    ).toBe(false);
  });

  it('counts no hour as the end of the day', () => {
    expect(comesAfter(at('2026-12-10', null), at('2026-12-10', '15:00'))).toBe(
      true,
    );
    expect(comesAfter(at('2026-12-10', '15:00'), at('2026-12-10', null))).toBe(
      false,
    );
    expect(comesAfter(at('2026-12-10', null), at('2026-12-10', null))).toBe(
      true,
    );
  });
});

describe('readConsultationFormDraft date rule', () => {
  it("cannot be saved dated after the clinic's today", () => {
    const draft = consultationFormDraftFrom(consultation);

    expect(
      readConsultationFormDraft({ ...draft, date: '10/12/2026' }, TODAY),
    ).not.toBeNull();
    expect(
      readConsultationFormDraft({ ...draft, date: '11/12/2026' }, TODAY),
    ).toBeNull();
  });
});

describe('readConsultationFormMeasures', () => {
  it('parses each field on its own, without the save rule', () => {
    const draft = {
      ...emptyConsultationFormDraft(NOW),
      weightKg: '68,5',
      waistCm: 'ochenta',
    };
    const measures = readConsultationFormMeasures(draft);
    expect(measures.date).toBe(TODAY);
    expect(measures.weightKg).toBe(68.5);
    expect(measures.waistCm).toBeNull();
    expect(measures.heightM).toBeNull();
  });
});
