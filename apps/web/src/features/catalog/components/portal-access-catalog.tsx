import {
  PortalAccessPanel,
  type PortalAccessPanelProps,
} from '@/features/portal-access/components/portal-access-panel';
import {
  portalAccessCatalog,
  sampleAccesses,
  sampleInvitation,
  sampleIssued,
} from '../sample-portal-access';
import { CatalogRow, CatalogSection } from './catalog-section';

const { states } = portalAccessCatalog;

const noop = () => undefined;
const resolved = () => Promise.resolve();

/** Every state of the portal access card (#92), with fictional data. */
const base: PortalAccessPanelProps = {
  patientFirstName: portalAccessCatalog.patientFirstName,
  patientSex: 'female',
  accesses: [],
  invitation: null,
  canManage: true,
  emailEnabled: true,
  issued: null,
  onDismissIssued: noop,
  inviting: false,
  onStartInvite: noop,
  onCancelInvite: noop,
  onInvite: noop,
  onResend: noop,
  onCancelInvitation: resolved,
  onRevoke: resolved,
};

const variants: [label: string, props: Partial<PortalAccessPanelProps>][] = [
  [states.none, {}],
  [states.inviting, { inviting: true }],
  [
    states.alreadyHasAccess,
    {
      inviting: true,
      inviteError: 'already-has-access',
      inviteDefaults: {
        inviteeType: 'guardian',
        email: sampleAccesses[0].email,
      },
    },
  ],
  [states.issued, { issued: sampleIssued }],
  [states.issuedNoEmail, { issued: sampleIssued, emailEnabled: false }],
  [
    states.accessesAndPending,
    { accesses: sampleAccesses, invitation: sampleInvitation },
  ],
  [states.accessesOnly, { accesses: sampleAccesses }],
  [
    states.assistant,
    {
      accesses: sampleAccesses,
      invitation: sampleInvitation,
      canManage: false,
    },
  ],
  [states.archived, { accesses: sampleAccesses, archived: true }],
];

export function PortalAccessSection() {
  return (
    <CatalogSection id="portal-access" title={portalAccessCatalog.title}>
      {variants.map(([label, props]) => (
        <CatalogRow key={label} label={label} className="block">
          <div className="max-w-[880px]">
            <PortalAccessPanel {...base} {...props} />
          </div>
        </CatalogRow>
      ))}
    </CatalogSection>
  );
}
