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
import { NoAccessScreen } from '@/features/portal/components/no-access-screen';
import {
  ActiveProfileRow,
  ClinicBlock,
  ProfileChip,
} from '@/features/portal/components/portal-shell';
import { ProfileChooser } from '@/features/portal/components/profile-chooser';
import { ProfileOption } from '@/features/portal/components/profile-option';
import { portalRecordColumns } from '@/features/portal/progress';
import {
  samplePortalConsultations,
  samplePortalGuardian,
  samplePortalMinorConsultations,
  samplePortalOtherClinic,
  samplePortalSelf,
} from '../sample-portal';
import { catalog } from '../samples';
import { CatalogRow, CatalogSection } from './catalog-section';

const { components, portal } = catalog;

/** Laura in two clinics and as Sofía's guardian (#96). */
const sampleProfiles = [
  samplePortalSelf,
  samplePortalOtherClinic,
  samplePortalGuardian,
];

/** Pieces of the patient portal screens (#95, #96), all read-only. */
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

      <CatalogSection id="portal-profiles" title={components.portalProfiles}>
        <CatalogRow label={portal.switcher} className="items-start">
          <div className="w-[240px]">
            <ActiveProfileRow
              profile={samplePortalSelf}
              profiles={sampleProfiles}
            />
          </div>
          <ProfileChip
            profile={samplePortalSelf}
            profiles={sampleProfiles}
            className="w-[340px]"
          />
        </CatalogRow>
        <CatalogRow label={portal.options} className="items-start">
          <div className="flex w-[380px] flex-col gap-2">
            {sampleProfiles.map((profile) => (
              <ProfileOption
                key={profile.patientId}
                profile={profile}
                to="."
                active={profile.patientId === samplePortalSelf.patientId}
              />
            ))}
          </div>
        </CatalogRow>
        <CatalogRow label={portal.chooser} className="items-start">
          <div className="flex w-[440px]">
            <ProfileChooser
              profiles={sampleProfiles}
              email="laura@example.com"
              onSignOut={() => undefined}
            />
          </div>
        </CatalogRow>
        <CatalogRow label={portal.noAccess} className="items-start">
          <div className="flex w-[440px]">
            <NoAccessScreen
              email="laura@example.com"
              onSignOut={() => undefined}
            />
          </div>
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
