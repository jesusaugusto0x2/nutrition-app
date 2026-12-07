import {
  RecordCards,
  TotalChangeCard,
} from '@/features/consultations/components/record-cards';
import { RecordsTable } from '@/features/consultations/components/records-table';
import { AccountScreen } from '@/features/portal/components/account-screen';
import {
  PediatricNote,
  ReadOnlyFooter,
} from '@/features/portal/components/portal-notes';
import {
  ClinicBlock,
  ProfileChip,
} from '@/features/portal/components/portal-shell';
import { portalRecordColumns } from '@/features/portal/progress';
import {
  samplePortalConsultations,
  samplePortalGuardian,
  samplePortalMinorConsultations,
  samplePortalSelf,
} from '../sample-portal';
import { catalog } from '../samples';
import { CatalogRow, CatalogSection } from './catalog-section';

const { components, portal } = catalog;

/** Pieces of the patient portal screens (#95), all read-only. */
export function PortalCatalog() {
  return (
    <>
      <CatalogSection id="portal-profile" title={components.portalProfile}>
        <CatalogRow label={portal.desktop} className="items-start">
          <div className="w-[240px]">
            <ClinicBlock profile={samplePortalSelf} />
          </div>
          <div className="w-[240px]">
            <ClinicBlock profile={samplePortalGuardian} />
          </div>
        </CatalogRow>
        <CatalogRow label={portal.phone} className="items-start">
          <ProfileChip profile={samplePortalSelf} className="w-[320px]" />
          <ProfileChip profile={samplePortalGuardian} className="w-[320px]" />
        </CatalogRow>
      </CatalogSection>

      <CatalogSection id="portal-notes" title={components.portalNotes}>
        <CatalogRow label={portal.self}>
          <ReadOnlyFooter guardian={false} />
        </CatalogRow>
        <CatalogRow label={portal.guardian}>
          <ReadOnlyFooter guardian />
        </CatalogRow>
        <CatalogRow label={portal.minor}>
          <PediatricNote />
        </CatalogRow>
      </CatalogSection>

      <CatalogSection id="portal-records" title={components.portalRecords}>
        <CatalogRow label={portal.adult} className="block">
          <div className="overflow-x-auto rounded-card border bg-surface">
            <RecordsTable
              consultations={samplePortalConsultations}
              range={[0, 3]}
            />
          </div>
        </CatalogRow>
        <CatalogRow label={portal.minor} className="block">
          <div className="overflow-x-auto rounded-card border bg-surface">
            <RecordsTable
              consultations={samplePortalMinorConsultations}
              columns={portalRecordColumns(true)}
            />
          </div>
        </CatalogRow>
        <CatalogRow label={portal.phone} className="items-start">
          <div className="flex w-[360px] flex-col gap-3">
            <RecordCards
              consultations={samplePortalMinorConsultations}
              columns={portalRecordColumns(true)}
              range={[0, 1]}
            />
            <TotalChangeCard
              consultations={samplePortalMinorConsultations}
              columns={portalRecordColumns(true)}
            />
          </div>
        </CatalogRow>
      </CatalogSection>

      <CatalogSection id="portal-account" title={components.portalAccount}>
        <AccountScreen
          user={{ name: 'Andrea Herrera', email: 'andrea@example.com' }}
          signInMethods={['google', 'password']}
          profiles={[samplePortalSelf, samplePortalGuardian]}
          activeId={samplePortalGuardian.patientId}
          onSignOut={() => undefined}
        />
      </CatalogSection>
    </>
  );
}
