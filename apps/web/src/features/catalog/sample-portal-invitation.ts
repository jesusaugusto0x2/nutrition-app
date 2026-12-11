import type { PortalInvitationPreview } from '@nutri/schemas';

/**
 * Fictional data for the invitation page states in the dev-only catalog
 * (/dev/components). Demo data, like the seed: it stays out of i18n/es.ts.
 */
export const portalInvitationCatalog = {
  title: 'Invitación al portal (página /invitacion)',
  states: {
    signedOut: '1 · Sin sesión: Google o contraseña',
    signedOutGuardian: '1b · Representante, solo Google (email apagado)',
    googleEmail: '2 · Google devolvió otro email',
    sameAccount: '3 · Sesión con el mismo email',
    otherAccount: '4 · Sesión con otro email',
    added: '5 · Perfil agregado',
    expired: '6 · Vencida',
    invalid: '7 · No válida (cancelada o reemplazada)',
    used: '8 · Ya usada',
  },
  token: 'catalogo-token',
  currentEmail: 'andrea.herrera@ejemplo.com',
  userName: 'Laura Méndez',
  patientId: '00000000-0000-4000-8000-0000000000c1',
};

export const sampleSelfInvitation: PortalInvitationPreview = {
  inviterName: 'Carmen Rojas',
  clinicName: 'Nutrición Rojas',
  patientFirstName: 'Laura',
  inviteeType: 'self',
  invitedEmail: 'laura.mendez@ejemplo.com',
  expiresAt: '2026-12-17T15:00:00.000Z',
};

export const sampleGuardianInvitation: PortalInvitationPreview = {
  ...sampleSelfInvitation,
  patientFirstName: 'Sofía',
  inviteeType: 'guardian',
  invitedEmail: 'andrea.herrera@ejemplo.com',
};
