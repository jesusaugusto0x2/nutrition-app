import type { ReactNode } from 'react';
import {
  InvitationClosed,
  InvitationProfileAdded,
} from '@/features/portal-invitation/components/invitation-result';
import {
  InvitationOtherAccount,
  InvitationSameAccount,
} from '@/features/portal-invitation/components/invitation-signed-in';
import { InvitationSignedOut } from '@/features/portal-invitation/components/invitation-signed-out';
import {
  portalInvitationCatalog,
  sampleGuardianInvitation,
  sampleSelfInvitation,
} from '../sample-portal-invitation';
import { CatalogRow, CatalogSection } from './catalog-section';

const { states, token } = portalInvitationCatalog;
const noop = () => undefined;
const resolved = () => Promise.resolve();

/** A phone-wide frame, as the page column is. */
function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="flex w-full max-w-[440px] flex-col rounded-card border bg-background p-5">
      {children}
    </div>
  );
}

/** Every state of the invitation page (#93), with fictional data. */
export function PortalInvitationCatalog() {
  return (
    <CatalogSection
      id="portal-invitation"
      title={portalInvitationCatalog.title}
    >
      <CatalogRow label={states.signedOut} className="items-start">
        <Frame>
          <InvitationSignedOut
            token={token}
            invitation={sampleSelfInvitation}
            emailAuthEnabled
            onAccept={resolved}
            onSent={noop}
            onClosed={noop}
          />
        </Frame>
      </CatalogRow>
      <CatalogRow label={states.signedOutGuardian} className="items-start">
        <Frame>
          <InvitationSignedOut
            token={token}
            invitation={sampleGuardianInvitation}
            emailAuthEnabled={false}
            onAccept={resolved}
            onSent={noop}
            onClosed={noop}
          />
        </Frame>
      </CatalogRow>
      <CatalogRow label={states.googleEmail} className="items-start">
        <Frame>
          <InvitationSignedOut
            token={token}
            invitation={sampleSelfInvitation}
            googleError="google-email"
            emailAuthEnabled
            onAccept={resolved}
            onSent={noop}
            onClosed={noop}
          />
        </Frame>
      </CatalogRow>
      <CatalogRow label={states.sameAccount} className="items-start">
        <Frame>
          <InvitationSameAccount
            invitation={sampleSelfInvitation}
            userName={portalInvitationCatalog.userName}
            accepting={false}
            failed={false}
            signingOut={false}
            onAccept={noop}
            onSignOut={noop}
          />
        </Frame>
      </CatalogRow>
      <CatalogRow label={states.otherAccount} className="items-start">
        <Frame>
          <InvitationOtherAccount
            invitation={sampleSelfInvitation}
            currentEmail={portalInvitationCatalog.currentEmail}
            onSignOut={resolved}
          />
        </Frame>
      </CatalogRow>
      <CatalogRow label={states.added} className="items-start">
        <Frame>
          <InvitationProfileAdded
            invitation={sampleSelfInvitation}
            patientId={portalInvitationCatalog.patientId}
            focusHeading={false}
          />
        </Frame>
      </CatalogRow>
      <CatalogRow label={states.expired} className="items-start">
        <Frame>
          <InvitationClosed
            state="expired"
            emailAuthEnabled
            focusHeading={false}
          />
        </Frame>
      </CatalogRow>
      <CatalogRow label={states.invalid} className="items-start">
        <Frame>
          <InvitationClosed
            state="invalid"
            emailAuthEnabled
            focusHeading={false}
          />
        </Frame>
      </CatalogRow>
      <CatalogRow label={states.used} className="items-start">
        <Frame>
          <InvitationClosed
            state="used"
            emailAuthEnabled
            focusHeading={false}
          />
        </Frame>
      </CatalogRow>
    </CatalogSection>
  );
}
