import { InfoNotice } from '@/components/ui/notice';
import { t } from '@/i18n';

/** Under every portal screen: where the data comes from. */
export function ReadOnlyFooter({ guardian }: { guardian: boolean }) {
  return (
    <InfoNotice>
      {guardian ? t.portal.footer.guardian : t.portal.footer.self}
    </InfoNotice>
  );
}

/** For minors: their BMI reads by percentile, not by adult categories. */
export function PediatricNote() {
  return (
    <InfoNotice tone="clinical">
      <strong>{t.bmi.minor}.</strong> {t.bmi.percentileNote}
    </InfoNotice>
  );
}
