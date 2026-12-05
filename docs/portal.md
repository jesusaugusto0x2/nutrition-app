# Portal

The read-only portal where patients, and guardians of minors, follow their
progress; and the clinic side that invites them and manages who has access.
This is the reference for the Portal epic (#74). Every ticket of the epic
fills in its own section in the same pull request as the change.

**Status: in progress (#74).** What is built and verified is described per
section; the epic is done when every ticket is closed and this doc matches
what runs in production.

Design reference: the canvas «Consultorio de nutrición · Diseño webapp»
(`Acceso-portal-estados*`, `Invitacion-*`, `Perfiles-*`, `Portal-*`,
`Sin-acceso-*`, `Menu-cuenta-mi-portal-*`). Domain terms: [CLAUDE.md](../CLAUDE.md).

## Model and decisions

The decisions are recorded in epic #74 (D1–D10, 2026-12-05). The ones that
shape the code:

- **A portal account is a regular `users` row with `patient_access` grants.**
  There is no separate portal account table.
- **A patient record belongs to one clinic.** The same person seen by two
  clinics has two independent records, and neither clinic learns about the
  other.
- **One grant is one «profile».** An account can hold several: self in
  clinic A, self in clinic B, guardian of a child… The web app switches
  between them; data from two profiles is never mixed in one response.
- **The relationship is `self` or `guardian`.** The UI says «Paciente» and
  «Representante» only.
- **Read-only, shareable fields only:** never diagnoses, nutrition history,
  antecedents, consultation notes, internal notes, phone or address.
- **Revocation keeps the row** (`revoked_at`); every grant lookup filters it
  (D5). A user left without active grants sees «Sin acceso», never the
  clinic onboarding.
- **«Último ingreso» is per grant** (`last_accessed_at`), not per user, so a
  clinic never sees activity from another clinic's profile (D6).
- **«Tu nutricionista» is whoever sent the invitation**
  (`invited_by_user_id`), with the clinic name (D6).
- **Owners and nutritionists manage portal access; assistants do not** (D9).

## Grants (`patient_access`) (#94)

**Status: implemented.** Columns added by migration
`0005_patient_access_portal_columns`:

| Column               | Meaning                                                   |
| -------------------- | --------------------------------------------------------- |
| `revoked_at`         | Set when the clinic revokes the grant. Null while active. |
| `last_accessed_at`   | Last time the grantee opened the profile's progress.      |
| `invited_by_user_id` | Who sent the invitation; null for grants made before #91. |

- **An active grant** is one with `revoked_at IS NULL` whose patient is not
  soft-deleted. `PatientAccessRepository` applies that condition in every
  lookup that serves access (`findGrantsByUser`, `findAllByUser`,
  `findProfilesByUser`, `findActiveByPatient`).
- **`PortalAccessGuard`** loads the active grants of the user. It sets
  `request.portalGrants` (`{ accessId, patientId, clinicId }`) and
  `request.portalPatientIds`, and answers 403 when there are none, so a
  revocation takes effect on the next request without touching sessions.
  Handlers read them with `@PortalGrants()` / `@PortalPatientIds()`; the
  clinic of a grant always comes from the database, never from the client.
- **`(user_id, patient_id)` stays unique.** Re-inviting someone whose grant
  was revoked must reactivate that row (clear `revoked_at`, set the new
  inviter), not insert a second one — #132 implements acceptance.
- **«Último ingreso» is refreshed at most once an hour**
  (`LAST_ACCESS_REFRESH_MS`), by the progress endpoint, so reading the portal
  does not turn every request into a write.

### `/api/auth/me` additions

- `signInMethods`: `password` when the account has one, `google` when a
  Google identity is linked. The portal account screen shows «Cómo entras»
  from it.
- `portalAccessEnded`: true when the user has no active grant but had at
  least one (revoked, or its patient deleted). The web app uses it to show
  «Sin acceso» instead of onboarding (#96). It describes only the caller's
  own account: no detail about which grant ended. Onboarding itself still
  only checks active grants and memberships.

## Portal API (#94)

**Status: implemented.** Every route is `@PortalAccess()` and GET only; each
response is serialized with an allowlist schema from
`libs/shared/schemas/src/lib/portal.ts`.

| Route                                          | Returns                                                                                                           |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `GET /api/portal/me`                           | `{ profiles }`: one per active grant, oldest first — patient id, names, birth date, relationship, clinic, inviter |
| `GET /api/portal/patients/:patientId/progress` | `{ patientId, consultations }`: date, weight, height, arm, waist, leg, hip — newest first                         |

- **Clinical data comes through `ConsultationsService.listByPatient`**, called
  with the clinic of the grant. The portal never reads clinical tables with a
  repository of its own; `toPortalConsultation` copies the allowlisted
  fields one by one, so `notes` and any column added later stay out.
- **Profiles join the patient and clinic names** in
  `PatientAccessRepository.findProfilesByUser`, like `findAllByUser` already
  did for `/api/auth/me`: names and birth date only.
- **A patient outside the caller's active grants answers 404**, the same as
  a missing one: another user's patient, an unknown id, a revoked grant or a
  soft-deleted patient (while the user still has other grants; with none
  left the guard answers 403).
- **BMI and age are computed in the web app** from weight, height and birth
  date (`@nutri/utils`), so minors get the pediatric note.
- Account data (name, email, sign-in methods) comes from `/api/auth/me`, not
  from `/api/portal/me`: the portal module cannot import the auth module
  (the auth module already imports it).

## Clinic side: who has access (#94)

**Status: implemented.** Under `@ClinicAccess()`:

| Route                                                                 | Who                   | Result                                                                       |
| --------------------------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------- |
| `GET /api/clinic/patients/:patientId/portal-access`                   | any member            | active grants: name, email, relationship, active since, last access          |
| `POST /api/clinic/patients/:patientId/portal-access/:accessId/revoke` | owner or nutritionist | 204; 403 for assistants; 404 if unknown, already revoked or another clinic's |

- The role comes from `ClinicsService.findRoleInClinic`, checked in
  `PatientAccessService.revoke` before anything else.
- Revoking filters by clinic, patient and grant in one `UPDATE`, so a grant
  of another clinic or another patient cannot be revoked through a valid
  patient id.

## Anti-leak contract (#94)

The portal is the most sensitive surface of the product. These specs are the
contract; do not weaken them:

- `libs/shared/schemas/src/lib/portal.spec.ts`: every portal schema strips
  notes, diagnoses, history, antecedents, phone, address and ids.
- `apps/api/src/modules/portal/portal.service.spec.ts`: the progress built
  from a clinic consultation with notes has exactly the allowlisted keys,
  before and after serialization.
- `apps/api/src/app.module.spec.ts` («portal API»): through the real guards
  and HTTP, a patient with notes, phone, address and a nutrition history with
  diagnoses yields no `SECRET` marker in `/api/portal/me` or `/progress`;
  plus every isolation case (other user, unknown id, revoked, deleted,
  another clinic, assistant, CSRF).
- `patient-access.repository.spec.ts`: revoked grants and deleted patients
  are excluded from every lookup on PGlite.
