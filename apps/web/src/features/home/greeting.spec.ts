import { t } from '@/i18n';
import { greetingFor } from './greeting';

describe('greetingFor', () => {
  it.each([
    [0, t.home.greeting.evening],
    [4, t.home.greeting.evening],
    [5, t.home.greeting.morning],
    [11, t.home.greeting.morning],
    [12, t.home.greeting.afternoon],
    [18, t.home.greeting.afternoon],
    [19, t.home.greeting.evening],
    [23, t.home.greeting.evening],
  ])('greets at %i:00 with «%s»', (hour, greeting) => {
    expect(greetingFor(hour)).toBe(greeting);
  });
});
