import { render, screen, within } from '@testing-library/react';
import { t } from '@/i18n';
import { ComingSoonPage } from './coming-soon-page';

describe('ComingSoonPage', () => {
  it('lists the four future features with their badge', () => {
    render(<ComingSoonPage />);

    expect(
      screen.getByRole('heading', { level: 1, name: t.comingSoon.title }),
    ).toBeInTheDocument();
    const cards = screen.getAllByRole('article');
    expect(
      cards.map((card) => within(card).getByRole('heading').textContent),
    ).toEqual([
      t.comingSoon.features.agenda.title,
      t.comingSoon.features.mealPlan.title,
      t.comingSoon.features.pdfReport.title,
      t.comingSoon.features.whatsapp.title,
    ]);
    for (const card of cards) {
      expect(within(card).getByText(t.comingSoon.badge)).toBeInTheDocument();
    }
  });

  it('offers no action that does nothing', () => {
    render(<ComingSoonPage />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
