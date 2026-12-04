import { comingSoonItems } from '@/components/navigation/nav-items';
import { ComingSoonCard } from '@/components/ui/empty-state';
import { t } from '@/i18n';

/**
 * Design §13: the features that are not built yet, one card each (spec
 * 35), in the order the sidebar lists them. Nothing here is actionable:
 * the cards are articles, not links or buttons.
 */
export function ComingSoonPage() {
  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1.5">
        <h1 className="m-0 font-heading text-display font-medium md:text-display-lg">
          {t.comingSoon.title}
        </h1>
        <p className="m-0 text-meta">{t.comingSoon.intro}</p>
      </header>
      <div className="grid gap-3 md:grid-cols-2 md:gap-4">
        {comingSoonItems.map((item) => {
          const feature = t.comingSoon.features[item.feature];
          return (
            <ComingSoonCard
              key={item.feature}
              icon={item.icon}
              title={feature.title}
              description={feature.description}
            />
          );
        })}
      </div>
    </div>
  );
}
