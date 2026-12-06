import type {
  Consultation,
  PortalAccess,
  PortalConsultation,
} from '@nutri/schemas';
import type { PatientAccessRow } from './patient-access.repository';

/** A grant as the clinic sees it on the patient's profile. */
export function toPortalAccess(row: PatientAccessRow): PortalAccess {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    relationship: row.relationship,
    activeSince: row.createdAt.toISOString(),
    lastAccessedAt: row.lastAccessedAt?.toISOString() ?? null,
  };
}

/**
 * A consultation as the portal shows it. Built field by field from an
 * allowlist: `notes` and anything added to consultations later stay out
 * unless they are listed here and in `portalConsultationSchema`.
 */
export function toPortalConsultation(
  consultation: Consultation,
): PortalConsultation {
  return {
    id: consultation.id,
    date: consultation.date,
    weightKg: consultation.weightKg,
    heightM: consultation.heightM,
    armCm: consultation.armCm,
    waistCm: consultation.waistCm,
    legCm: consultation.legCm,
    hipCm: consultation.hipCm,
  };
}
