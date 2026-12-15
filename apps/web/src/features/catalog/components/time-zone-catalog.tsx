import { GlobeIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmZoneDialog } from '@/features/clinic-settings/components/confirm-zone-dialog';
import { ZonePicker } from '@/features/clinic-settings/components/zone-picker';
import { type Zone, zoneOf } from '@/features/clinic-settings/zones';
import { t } from '@/i18n';
import { catalog } from '../samples';
import { CatalogRow, CatalogSection } from './catalog-section';

const { components, samples } = catalog;
const current = 'America/Caracas';

/** «Cambiar zona horaria» (#142), with the outcomes of saving. */
export function TimeZoneSection() {
  return (
    <CatalogSection id="time-zone" title={components.timeZone}>
      <CatalogRow label={samples.timeZoneStates.normal} className="block">
        <ZoneExample />
      </CatalogRow>
      <CatalogRow label={samples.timeZoneStates.saving} className="block">
        <ZoneExample saving />
      </CatalogRow>
      <CatalogRow label={samples.timeZoneStates.failed} className="block">
        <ZoneExample failed />
      </CatalogRow>
    </CatalogSection>
  );
}

function ZoneExample({
  saving = false,
  failed = false,
}: {
  saving?: boolean;
  failed?: boolean;
}) {
  const [picking, setPicking] = useState(false);
  const [chosen, setChosen] = useState<Zone | null>(null);
  const [confirming, setConfirming] = useState(false);

  function close() {
    setConfirming(false);
    setPicking(false);
  }

  return (
    <ZonePicker
      open={picking}
      onOpenChange={setPicking}
      trigger={<Button variant="secondary" className="text-primary" />}
      triggerLabel={
        <>
          <GlobeIcon aria-hidden className="size-5" />
          {t.clinicSettings.change}
        </>
      }
      current={zoneOf(current)}
      onPick={(zone) => {
        setChosen(zone);
        setConfirming(true);
        if (saving) {
          // The saving state has no way out of its own.
          setTimeout(close, 3000);
        }
      }}
    >
      {chosen && (
        <ConfirmZoneDialog
          open={confirming}
          from={zoneOf(current)}
          to={chosen}
          saving={saving}
          failed={failed}
          onCancel={() => setConfirming(false)}
          onConfirm={close}
        />
      )}
    </ZonePicker>
  );
}
