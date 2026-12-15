import type {
  PortalAccess,
  PortalInvitation,
  PortalInvitationWithLink,
} from '@nutri/schemas';

/**
 * Fictional data for the portal access card in the dev-only catalog
 * (/dev/components). Demo data, like the seed: it stays out of i18n/es.ts.
 */
export const portalAccessCatalog = {
  title: 'Acceso al portal (tarjeta de la ficha)',
  patientFirstName: 'Sofía',
  states: {
    none: '1 · Sin accesos',
    inviting: '2 · Invitando: quién y email',
    alreadyHasAccess: '3 · Error: el email ya tiene acceso',
    issued: '4 · Recién creada o reenviada: el enlace se ve una sola vez',
    issuedNoEmail: '4b · Igual, con el envío de email apagado',
    accessesAndPending: '5 · Varios accesos activos + una invitación pendiente',
    accessesOnly: '6 · Varios accesos activos, sin pendiente',
    assistant: '7 · Vista de asistente (sin controles)',
    archived: '8 · Paciente archivado: en pausa',
  },
};

export const sampleAccesses: PortalAccess[] = [
  {
    id: '00000000-0000-4000-8000-0000000000a1',
    name: 'Andrea Herrera',
    email: 'andrea.herrera@ejemplo.com',
    relationship: 'guardian',
    activeSince: '2026-09-14T15:00:00.000Z',
    lastAccessedAt: new Date().toISOString(),
  },
  {
    id: '00000000-0000-4000-8000-0000000000a2',
    name: 'Luis Herrera',
    email: 'luis.herrera@ejemplo.com',
    relationship: 'guardian',
    activeSince: '2026-11-02T15:00:00.000Z',
    lastAccessedAt: '2026-11-28T15:00:00.000Z',
  },
];

export const sampleInvitation: PortalInvitation = {
  id: '00000000-0000-4000-8000-0000000000b1',
  inviteeType: 'guardian',
  invitedEmail: 'rosa.herrera@ejemplo.com',
  sentAt: '2026-12-01T15:00:00.000Z',
  expiresAt: '2026-12-08T15:00:00.000Z',
};

export const sampleIssued: PortalInvitationWithLink = {
  invitation: { ...sampleInvitation, expiresAt: '2026-12-12T15:00:00.000Z' },
  link: 'https://mi-consulta.example/invitacion/7KQ2M9XD',
};
