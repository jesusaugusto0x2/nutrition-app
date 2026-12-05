# Portal

Patients and guardians of minors see their progress in the portal: read-only,
by invitation from the patient's profile. This is the reference for the Portal
epic (#74). Every ticket of the epic fills in its own section in the same pull
request as the change.

**Status: in progress (#74).** What is built is described per section; the
epic is done when every ticket is closed and this doc matches what runs in
production.

Domain terms and layout: [CLAUDE.md](../CLAUDE.md). The visual reference is
the design canvas «Consultorio de nutrición · Diseño webapp» (screens
`Acceso-portal-*`, `Invitacion-*`, `Perfiles-*`, `Portal-*`, `Sin-acceso-*`,
`Menu-cuenta-mi-portal-*`); each ticket lists the screens it implements.

## Model

- **Portal accounts are regular `users`.** What makes someone a portal user is
  a `patient_access` grant; there is no separate portal account table.
- **A patient record belongs to one clinic.** The same person seen by two
  clinics has two independent records, and no clinic ever learns about the
  other.
- **One grant is one «profile».** An account can hold several profiles: self
  in clinic A, self in clinic B, guardian of a child. The web app switches
  between them like accounts in Instagram; data from two profiles is never
  shown together.
- **Relationship:** `self` or `guardian` in the data; the UI says «Paciente» or
  «Representante» only (no «madre»/«padre» sub-relation).
- **Read-only, shareable fields only:** weight, height, measurements, BMI and
  consultation dates. Never diagnoses, nutrition history, antecedents,
  consultation notes, internal notes, or any editing.

## Decisions

Taken on 2026-12-05 while planning the epic (issue #74 holds the same list).

| #   | Decision                                                                                                                                                                                                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **The link is shown once.** The raw invitation link is returned only by create and resend; the token is stored as a SHA-256 hash. Resend issues a new token and the previous link stops working.                                                                                                                                      |
| D2  | **Email stays off for now.** Real delivery waits until Resend (#42) is set up for real. In production the flow is «copy the link, send it by WhatsApp» plus Google sign-in. Copy that promises an email switches on `GET /api/auth/config` `emailAuthEnabled`, and the invitation email is sent only when `EMAIL_AUTH_ENABLED` is on. |
| D3  | **Existing accounts accept while signed in** with the invited email; a session with another email is refused. Signed-out pages never reveal whether an email has an account.                                                                                                                                                          |
| D4  | **Google must return the invited email**; otherwise nothing changes.                                                                                                                                                                                                                                                                  |
| D5  | **Revocation** sets `patient_access.revoked_at` and every grant query filters it. A user left with no profiles sees «Sin acceso», never onboarding.                                                                                                                                                                                   |
| D6  | **Last access is per grant** (`patient_access.last_accessed_at`), so clinic B never sees activity from clinic A. «Tu nutricionista» is whoever sent the invitation. No password change and no phone in the portal account screen.                                                                                                     |
| D7  | **Several active grants per patient** (mother and father), and **at most one pending invitation** per patient.                                                                                                                                                                                                                        |
| D8  | **«Expired» is derived** from `expires_at` when read. No status column and no cleanup job.                                                                                                                                                                                                                                            |
| D9  | **Owners and nutritionists invite and revoke**; assistants do not (they can see the card).                                                                                                                                                                                                                                            |
| D10 | **Profile switcher** for every multi-profile account (guardians and patients of several clinics).                                                                                                                                                                                                                                     |

Passwords created from an invitation follow the NIST rule of the auth epic
(at least 15 characters, blocklist), not the design's older «8 with a letter
and a number».

## Invitations

### Clinic side (#91)

**Status: implemented.** Table `portal_invitations` (migration
`0005_portal_invitations`):

| Column                    | Meaning                                                                  |
| ------------------------- | ------------------------------------------------------------------------ |
| `patient_id`, `clinic_id` | Composite FK to `patients(id, clinic_id)`: the patient is in the clinic. |
| `invited_email`           | Normalized (`normalizeEmail`), backed by a CHECK like `users.email`.     |
| `invitee_type`            | `self` or `guardian` (the `patient_access_relationship` enum).           |
| `token_hash`              | SHA-256 of the link's token, unique. The raw token is never stored.      |
| `sent_at`                 | When the current link was issued: creation or the latest resend.         |
| `expires_at`              | `sent_at` + 7 days (`PORTAL_INVITATION_TTL_DAYS`).                       |
| `accepted_at`             | Set by acceptance (#132).                                                |
| `cancelled_at`            | Set by cancel, or when an expired open invitation is closed.             |
| `created_by_user_id`      | Who sent it; the portal shows them as «Tu nutricionista».                |

**States.** An invitation is _open_ while neither `accepted_at` nor
`cancelled_at` is set, and _pending_ while it is open and `expires_at` is
still ahead (D8). A CHECK forbids being both accepted and cancelled. A partial
unique index (`portal_invitations_one_open_per_patient`) allows one open
invitation per patient, so two concurrent creates cannot both win. Creating a
new invitation first closes the patient's open one if it already expired
(recorded in `cancelled_at`; the link was dead anyway).

**Endpoints** (`@ClinicAccess()`, under
`/api/clinic/patients/:patientId/portal-invitations`):

| Method and path                 | Who                 | Result                                                                                                  |
| ------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------- |
| `GET`                           | any staff member    | `{ invitation }`: the pending one or `null`. Never the link.                                            |
| `POST` `{ inviteeType, email }` | owner, nutritionist | 201 `{ invitation, link }`. 409 `ALREADY_HAS_ACCESS` or `INVITATION_PENDING`.                           |
| `POST /:invitationId/resend`    | owner, nutritionist | 200 `{ invitation, link }` with a new token and expiry; the old link stops working. 404 if not pending. |
| `POST /:invitationId/cancel`    | owner, nutritionist | 204. 404 if not pending.                                                                                |

- Another clinic's patient or invitation answers 404, exactly like a missing
  one. The role is checked first (403 for assistants), so a 403 says nothing
  about the patient.
- `ALREADY_HAS_ACCESS` looks only at grants to this patient, so it reveals
  nothing about the email's other profiles or clinics.
- The link is `${APP_ORIGIN}/invitacion/<token>` (the token is 32 random
  bytes, base64url). It appears only in the create and resend responses and in
  the email; responses and logs never carry the hash.
- **Email:** template `portal-invitation` (`mail-messages.ts`): inviter,
  clinic, patient for a guardian, the 7-day expiry. Sent after the transaction
  and only when `EMAIL_AUTH_ENABLED` is on (D2). A delivery failure is logged
  with the transport code only and does not fail the request: the caller
  already has the link. `pnpm mail:test` sends a patient and a guardian
  version to Mailpit.
- **Revoked grants:** `ALREADY_HAS_ACCESS` must ignore revoked grants once
  #94 adds `patient_access.revoked_at` (TODO in
  `PortalInvitationsRepository.hasAccess`, for whichever of #91/#94 merges
  second).

**For #132 (accepting):** look the token up by its hash; check expiry before
anything else, so an expired link closed by a later create still reads as
expired; treat unknown, cancelled and replaced tokens the same («invalid»);
accept with a conditional update on an open, unexpired row so a token grants
once.

## FAQ

- **Why can't the clinic copy the link again later?** Only the hash is stored
  (D1). «Reenviar» issues a new link, which is what the card offers.
- **Why is there no «expired» status or cleanup job?** Expiry is a comparison
  with `expires_at` (D8); a stored status could be up to a day stale.
- **Why does an expired invitation end up with `cancelled_at`?** The partial
  unique index only knows open rows; closing the expired one is what lets the
  next invitation in.
