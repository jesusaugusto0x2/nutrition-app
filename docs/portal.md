# Portal

Patients and guardians of minors see their progress in the portal: read-only,
by invitation from the patient's profile. This is the reference for the Portal
epic (#74). Every ticket of the epic fills in its own section in the same pull
request as the change.

**Status: built (#74).** Every ticket of the epic is implemented; each
section describes what runs. The epic closes once #93 is merged and the
production flow is checked end to end (invite, copy the link, accept with
Google). Real email delivery stays off until Resend (#42), see D2.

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
- **Revoked grants** do not count for `ALREADY_HAS_ACCESS`
  (`PortalInvitationsRepository.hasAccess` filters `revoked_at`), so a
  person whose access was revoked can be invited again.

### Accepting an invitation (#132)

**Status: implemented.** The web pages are «Accept invitation pages (#93)» below.

**Where it lives.** The routes are under `/api/auth/portal-invitations`, not
`/api/portal`: like signing in, accepting comes before any portal access
(CLAUDE.md allows `/api/auth` for that), and the invitee may have no account
yet. `PortalInvitationsAuthController` and `PortalInvitationAcceptanceService`
are in the auth module, because they create accounts and sessions; the
invitation and the grant belong to the portal module, whose
`PortalInvitationsService.claim` / `complete` run inside the transaction the
auth side opens (the portal module cannot import auth).

**Link states** (`invitationState`, one function for every path):

| State     | When                                                                                                                                    |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `pending` | open (not accepted, not cancelled) and `expires_at` ahead                                                                               |
| `used`    | accepted, whenever that was                                                                                                             |
| `expired` | past `expires_at`, also when a later invitation closed it (`cancelled_at` after the expiry)                                             |
| `invalid` | unknown token (never issued, or replaced by a resend), cancelled by the clinic before it expired, soft-deleted patient, malformed token |

**Endpoints:**

| Method and path                                           | Session  | Result                                                                                                                                                                  |
| --------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/auth/portal-invitations/:token`                 | public   | 200 `{ state, invitation }`; `invitation` (inviter name, clinic name, patient first name, invitee type, invited email, expiry) only while `pending`                     |
| `POST …/:token/accept-with-password` `{ name, password }` | public   | 202, no body, no session. 404 `INVITATION_INVALID`, 410 `INVITATION_EXPIRED`, 409 `INVITATION_USED`, 400 `COMPROMISED_PASSWORD` / validation, 403 `EMAIL_AUTH_DISABLED` |
| `POST …/:token/accept`                                    | required | 200 `{ patientId }`. 403 `INVITATION_EMAIL_MISMATCH` when the session's email is not the invited one; the same 404/410/409 codes                                        |
| `GET /api/auth/google?invitation=<token>`                 | public   | Google sign-in that accepts the invitation; see «Google» below                                                                                                          |

- **Why the public routes are public:** the invitee opens the link before
  signing in, usually before having an account. The 256-bit token in the path
  is the credential. The lookup is a GET that changes nothing, so link
  previews (WhatsApp, email clients) are harmless; the POSTs pass `CsrfGuard`
  like every write. All are rate limited per IP (lookup 30, accept 10 per 15
  minutes).
- **Nothing reveals whether an email has an account.** The lookup answers the
  same for both; a closed link carries its state only.
- **One transaction per acceptance:** claim (the invitation row is locked with
  `FOR UPDATE`, so two acceptances of one token run in turn), create or
  resolve the account, grant (`PatientAccessService.grant`: insert, or
  reactivate a revoked row, «Activo desde» restarting; an active grant is
  left alone), then `markAccepted` with a conditional update on a pending row.
  Two clicks at the same time grant once: the second gets 409
  `INVITATION_USED`. Emails and the session cookie come after the commit.
- **The grant:** relationship = the invitation's invitee type;
  `invited_by_user_id` = the invitation's `created_by_user_id` («Tu
  nutricionista»).

**With a password (email auth on only).** Like sign-up, the response is 202
whether or not the invited email already has an account, and the work runs in
the background:

- No account yet → an **unverified** user (the email comes from the
  invitation, never from the body; `name` is typed by the invitee), the grant
  and the accepted invitation in one transaction; then the usual verification
  email. The user signs in by verifying, and lands on the portal (the grant
  is there).
- An account already exists → nothing changes and the owner gets the
  `sign-up-attempt` notice; they accept by signing in and opening the link
  again (the signed-in path).
- **Why the account starts unverified:** holding the link does not prove
  owning the inbox: the clinic may have sent it by WhatsApp, and it may have
  reached someone else. Marking the email verified would let that person keep
  a password on another person's email. Password sign-in already refuses
  unverified emails, so the verification email is the proof. Trade-off: the
  invitation is consumed when the password is set, before the email is
  verified; if a stranger did it, the real invitee sees «Invitación usada»
  and the clinic revokes and re-invites (a later Google sign-in by the real
  owner also takes the unverified account over, see authentication.md).

**Signed in (D3).** The session's email must equal the invited one (403
otherwise, nothing changes). It adds the profile to any account, staff
included (a nutritionist who is a patient elsewhere).

**With Google (D4).** The token rides in the Google flow cookie (fourth part,
same lifetime, never sent to Google). In one transaction: claim, require
Google's email to be the invited one before touching any account, resolve the
account with the usual Google rules (linked `sub`, authoritative email,
pre-registration takeover, new user), grant to that account's stored email
(an account linked by `sub` whose stored email is another one is refused),
mark accepted. Redirects: success → `/portal/inicio?patient=<id>` with a new
session; closed link → `/invitacion/<token>`; another Google email →
`/invitacion/<token>?error=google-email`; anything else →
`/invitacion/<token>?error=google`. The log gets a fixed reason, never the
token or an email.

## Grants (`patient_access`) (#94)

**Status: implemented.** Columns added by migration
`0006_patient_access_portal_columns`:

| Column               | Meaning                                                   |
| -------------------- | --------------------------------------------------------- |
| `revoked_at`         | Set when the clinic revokes the grant. Null while active. |
| `last_accessed_at`   | Last time the grantee opened the profile's progress.      |
| `invited_by_user_id` | Who sent the invitation; null for grants made before #91. |

- **An active grant** is one with `revoked_at IS NULL` whose patient is not
  soft-deleted. `PatientAccessRepository` applies that condition in every
  lookup that serves access (`findGrantsByUser`, `findAllByUser`,
  `findProfilesByUser`, `findActiveByPatient`).
- **An archived patient (#130) is hidden from the portal, not revoked.**
  The three lookups that serve the portal (`findGrantsByUser`,
  `findAllByUser`, `findProfilesByUser`) also require
  `patients.archived_at IS NULL`, so the profile disappears (a user left with
  none gets `portalAccessEnded` and «Sin acceso») and comes back on restore
  with the same grant. The clinic's list (`findActiveByPatient`) still shows
  the grants. An archived patient's invitation link reads as `invalid` and
  cannot be accepted; creating or resending one answers 409
  `PATIENT_ARCHIVED`. Details:
  [patients.md](patients.md#archiving-a-patient-130).
- **`PortalAccessGuard`** loads the active grants of the user. It sets
  `request.portalGrants` (`{ accessId, patientId, clinicId }`) and
  `request.portalPatientIds`, and answers 403 when there are none, so a
  revocation takes effect on the next request without touching sessions.
  Handlers read them with `@PortalGrants()` / `@PortalPatientIds()`; the
  clinic of a grant always comes from the database, never from the client.
- **`(user_id, patient_id)` stays unique.** Accepting a new invitation for
  someone whose grant was revoked reactivates that row
  (`PatientAccessRepository.grant`: clears `revoked_at` and
  `last_accessed_at`, sets the new inviter and relationship, restarts
  `created_at`, «Activo desde»), never a second one. An active grant is left
  as it is.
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

| Route                                          | Returns                                                                                                                             |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/portal/me`                           | `{ profiles }`: one per active grant, oldest first — patient id, names, birth date, relationship, clinic and its time zone, inviter |
| `GET /api/portal/patients/:patientId/progress` | `{ patientId, consultations }`: date, weight, height, arm, waist, leg, hip — newest first                                           |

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

## Portal access card (#92)

**Status: implemented.** «Acceso al portal» closes the profile summary
(`features/portal-access`), also under the empty state: inviting does not
need a consultation. Design: `Acceso-portal-estados` (desktop and mobile).

- **Split.** `PortalAccessCard` holds the queries, mutations and the two
  pieces of local state (`inviting`, `issued`); `PortalAccessPanel` is
  presentational, so `/dev/components#portal-access` shows every state with
  fictional data (`features/catalog/sample-portal-access.ts`).
- **States.**
  - Nobody: «Sin acceso», what the portal shows, «Invitar al portal».
  - Inviting: «¿Quién va a usar el portal?» and «Email de quien va a
    entrar». `ALREADY_HAS_ACCESS` is an error on the email field.
    `INVITATION_PENDING` is an alert while the card refetches.
  - Just issued: the link, «Copiar enlace» and the copy-once warning.
  - List: active grants (role, email, active since, last access as «Hoy,
    dd/mm/aaaa» when it was today) and the pending invitation with
    «Reenviar» and «Cancelar invitación». «Invitar a otra persona» stays
    disabled while one is pending (one pending invitation per patient).
  - Revoke and cancel ask through `ConfirmDialog`.
- **The link is shown once (D1).** The create and resend responses live
  only in `PortalAccessCard` state: they are never written to the Query
  cache, and «Listo», leaving the page or a reload drops them. The GET
  never returns a link. Lost link → «Reenviar», which issues a new one and
  voids the old one.
- **Email-dependent copy.** `emailAuthEnabled` (`/api/auth/config`) picks
  «Enviar invitación»/«Reenviar» and the «Le llegará un email…» hint, or
  «Crear invitación»/«Nuevo enlace» and a hint to share the link by hand.
- **Roles.** Controls show for owners and nutritionists only
  (`canManagePortalAccess`). The role is `me.memberships[0].role`, the same
  first membership `ClinicAccessGuard` scopes staff routes to. Assistants
  see the list read-only; the API refuses their writes anyway (403).
- **Wording.** Rows say «Paciente» or «Representante» only (no
  madre/padre). The «La propia paciente / El propio paciente» option follows
  the patient's sex.
- **Loading.** The profile loader _prefetches_ both GETs (no `ensure`), and
  the card uses plain `useQuery`: if they fail, the card shows «No pudimos
  cargar el acceso al portal» with «Reintentar» and the summary stays up.
- Specs: `portal-access-card.spec.tsx` (every state and transition through
  a method-aware fake API) and `summary-tab.spec.tsx` (card under the empty
  state).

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

## Portal screens (#95)

**Status: implemented.** The read-only screens of the active profile, in the
`_portal` layout. Design: `Portal-Laura-*` (self), `Portal-Andrea-*`
(guardian of a minor) and `Perfiles-uno-solo-*` (shell with one profile).

| Route              | Shows                                                                                                                         |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `/portal`          | Redirects to `/portal/inicio`, keeping `?patient=` (it is still the home path `homePath` returns)                             |
| `/portal/inicio`   | Greeting, «Tu progreso en …» / «Estás viendo a … en …», cards (peso actual, cambio total, IMC, última consulta), weight chart |
| `/portal/progreso` | Every chart (one at a time with chips on phones), the consultations with their changes, total change, pagination              |
| `/portal/cuenta`   | Name and email (read-only), «Cómo entras», «Tus perfiles» with «Viendo ahora», «Tu nutricionista» per profile, sign-out       |

- **The active profile is `?patient=<patientId>`** on every portal route.
  `_portal` validates it as an id (`validatePortalSearch`) and its guard
  makes it explicit, or sends the account to the chooser (see «Profiles and
  «Sin acceso» (#96)»). An id that is not the caller's is never requested.
  The sidebar and bottom-bar links keep the param (`keepSearch`), so moving
  between screens keeps the profile.
- **`usePortalProfiles()`** (`features/portal`) returns `{ profiles, active }`
  for the screens; `active === null` (no profile left) renders «Sin acceso».
- **Loaders only fill the query cache**: `_portal` caches the profiles,
  inicio and progreso call `prefetchActiveProgress` (profiles, then the
  progress of the resolved profile); none returns data. Screens read with
  `useSuspenseQuery`; the account data comes from `/api/auth/me`, already
  cached by the guard. Sign-out clears the whole cache.
- **Derived numbers** come from `features/portal/progress.ts` with
  `@nutri/utils`: `summarizeHome` (current weight, total change since the
  first consultation, BMI of the latest weight with the latest known height,
  days since the latest consultation). With one consultation the total
  change says a second one is needed. Everything shown goes through
  `lib/format.ts`.
- **Minors** (`isMinor` on the profile's birth date) get the pediatric note
  (`bmi.minor` + `bmi.percentileNote`) on inicio and progreso, and a height
  column and chart on progreso: a child's height changes, an adult's is
  recorded once and shown in the subtitle («talla 1,62 m»).
- **Progreso reuses the staff «Control de medidas» components.**
  `RecordsTable`, `RecordCards` and `TotalChangeCard` accept the portal's
  consultations (they take only the measurement fields) and a `columns` list;
  without `onEdit` or `editAction` they render no «Editar» and no action
  column. No portal screen has an input, a form or an edit link.
- **Shell.** Desktop: the staff `Sidebar` with the portal items
  (Inicio · Progreso · Mi cuenta), the clinic block under the brand (clinic
  and inviter) and the account with «Cerrar sesión» at the foot; no
  Próximamente list. Phones: brand and profile chip on top, the bottom bar
  below; sign-out is on «Mi cuenta», as in the design.
- **Wording.** The portal says «tú». A guardian is greeted by the account's
  first name and reads about the child in the third person («Progreso de
  Sofía», «Subió 1,4 kg»). A null inviter (their account is gone) shows
  «Tu consultorio».
- **Tests**: `profiles.spec.ts` (search validation, profile fallback),
  `progress.spec.ts` (total change, BMI, days, height series and columns),
  `components/portal-screens.spec.tsx` (the three screens through the app
  router: figures, guardian wording, pediatric note, empty states, no edit
  controls, profile kept across screens, someone else's id never fetched,
  sign-out to the login page). The catalog shows the pieces under «Portal
  del paciente (#95)».
- **Differences from the boards.** The records keep the staff table's
  column order and row tags («Última consulta», «Primera consulta»; no
  «Consulta N de M»), so both apps read the same.

## Profiles and «Sin acceso» (#96)

**Status: implemented.** One account, several profiles (D10): one per active
grant, across clinics — self in clinic A, self in clinic B, guardian of a
child. Design: `Perfiles-elegir-*`, `Perfiles-cambiar-*`,
`Perfiles-otro-consultorio-*`, `Perfiles-uno-solo-*`, `Sin-acceso-*`,
`Menu-cuenta-mi-portal-*`.

| Route            | Shows                                                                                   |
| ---------------- | --------------------------------------------------------------------------------------- |
| `/portal/elegir` | «¿A quién quieres ver?»: every profile as a card; each opens its «Inicio». No shell     |
| `/sin-acceso`    | «Por ahora no tienes perfiles en el portal», what to do (ask the clinic), sign-out only |

- **Which profile opens** (`selectProfile`, `features/portal/profile-selection.ts`),
  decided in the `_portal` guard before any screen loads:
  1. the requested `?patient=` when it is one of the caller's profiles;
  2. with a single profile, that one (a tampered id included): no chooser,
     no «Cambiar»;
  3. with several and nothing requested, the profile used last on this
     device;
  4. otherwise the chooser — the first visit, a remembered profile that is no
     longer granted, or a tampered/revoked id. A wrong id never lands
     silently on another record.

  The guard then redirects (`replace`) to the same screen with `?patient=`
  explicit, so every portal URL names its profile and Back/Forward move
  between profiles.

- **Last used profile:** `localStorage` key `nutri.portal.lastProfile`, the
  patient id only (never names or clinical data). An id not in the profile
  list is ignored. Written by the `_portal` layout when a profile is on
  screen, removed by `clearSessionData` (sign-out, expired session), so the
  next account on the device starts clean.
- **«Cambiar»** appears only with more than one profile: under the clinic
  block on desktop (`ActiveProfileRow`, Base UI popover) and in the profile
  chip on phones (`ProfileChip`, Base UI dialog as a bottom sheet). Each
  entry (`ProfileOption`) links to the **current screen** with the other
  `?patient=`; the router marks the active one `aria-current="page"`. The
  clinic block and the chip follow the active profile.
- **«Sin acceso»:** `homePath` returns `/sin-acceso` for a user with no
  membership, no active grant and `portalAccessEnded` (#94), instead of
  `/onboarding`. Its guard (`requireEndedPortalAccess`) lets only those users
  in; `/onboarding` sends them there. The `_portal` layout shows the same
  screen if the profile list comes back empty after the guard. It says
  nothing about which grant ended or why.
- **«Mi portal»** in the staff app: `SidebarAccount` and `BottomNavAccount`
  of `_clinic` take `portalLink`, and `AccountPanel` shows «Mi portal · Tu
  progreso como paciente» (a link to `/portal`) only when `/api/auth/me`
  lists portal profiles. The portal's own account panel never shows it.
- **Seed:** `portal@example.com` (password `nutri-dev-password`) is guardian
  of Valentina Rodríguez in «Consultorio Nutrición Integral» and a patient
  herself in «Centro Equilibrio» (a second clinic with no staff), so
  `pnpm db:seed` gives two profiles: the chooser on first sign-in, then
  «Cambiar».

## Accept invitation pages (#93)

**Status: implemented.** The page the invitation link opens:
`/invitacion/$token` (`routes/invitacion.$token.tsx`, components in
`features/portal-invitation/`).

- **Outside `_auth` and `_link`, with no guard.** A signed-out visitor must
  not be sent to the login page, and a signed-in staff or portal user must
  stay to accept, or to learn the link is for another email. The loader only
  prefetches the auth config, `me` and the lookup into the Query cache.
- **The token stays in the path.** Unlike the emailed `?token=` links it is
  not removed from the address bar: the API sends Google sign-ins back to
  `/invitacion/<token>`, and a reload must keep working. It is the
  credential, so it is never logged; the lookup query is keyed by it and is
  dropped with the rest of the cache on sign-out.
- **What the page shows**, decided in `InvitationPage`:

  | Situation                               | Screen (design)                                                                                                                                                          |
  | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
  | pending, signed out                     | inviter and clinic, locked email, benefits (self or guardian copy), «Continuar con Google», name + password form when `emailAuthEnabled` (`Invitacion-*`)                |
  | `?error=google-email` / `?error=google` | the same, with the inline error (`Invitacion-google-error`)                                                                                                              |
  | password accepted (202)                 | `CheckEmail` with the invited email and no «wrong email» action: the account starts unverified, the user signs in from the verification email                            |
  | signed in, same email                   | «Ya tienes una cuenta con …» + «Aceptar invitación» (`Invitacion-cuenta-existente`), then «Agregamos un perfil nuevo» with links to that profile and to `/portal/elegir` |
  | signed in, another email                | «Esta invitación es para …» + «Cerrar sesión y continuar», which signs out and stays here (`Invitacion-otro-email`); nothing is accepted                                 |
  | `expired` / `invalid` / `used`          | `Invitacion-vencida`, `Invitacion-invalida`, `Invitacion-usada`; none offers to request a link alone                                                                     |

- **Never reveals whether an email has an account.** Signed out, every
  invitee sees the same form; «Ya tienes una cuenta» appears only to someone
  already signed in with that email. The password path answers 202 either
  way (#132).
- **Emails compared normalized** (`normalizeEmail`) on both sides.
- **An accept attempt that finds the link closed** (410, 409, 404) shows the
  matching closed state; a 400 `COMPROMISED_PASSWORD` or a 429 stays on the
  form with the sign-up alerts. After a signed-in accept, `me` is removed so
  the portal and `homePath()` see the new grant.
- **Email-promising copy follows `emailAuthEnabled`.** Off (production for
  now, D2): Google only, and the closed states do not promise an email.
- **«¿Ya tienes cuenta? Inicia sesión»** goes to `/login?redirect=` back to
  the invitation, where the signed-in path takes over.
- **The design says «Hola, Laura»**: the lookup has the patient's first name,
  which is the invitee only for a self invitation; a guardian reads «Hola».
- **The name field** is not in the design: every account needs a name (#132).
- `BrandPanel` and `AuthLayout` take the panel text, so the desktop panel
  says «Tu progreso, a la vista.» (or the guardian version) here.
- Tests: `invitation-page.spec.tsx` covers every state and accept path with
  every request stubbed; the states are at `/dev/components#portal-invitation`.

**Check it locally:** `pnpm db:seed`, sign in as `owner@example.com`, open a
patient without portal access, «Invitar al portal», copy the link, sign out
(or use a private window) and open it.

## FAQ

- **Why can't the clinic copy the link again later?** Only the hash is stored
  (D1). «Reenviar» issues a new link, which is what the card offers.
- **Why is there no «expired» status or cleanup job?** Expiry is a comparison
  with `expires_at` (D8); a stored status could be up to a day stale.
- **Why does an expired invitation end up with `cancelled_at`?** The partial
  unique index only knows open rows; closing the expired one is what lets the
  next invitation in.
- **Why are the accept routes under `/api/auth` and not `/api/portal`?**
  Portal routes require `@PortalAccess()`, which an invitee does not have yet;
  accepting is part of getting an account, like signing in.
- **Why does accepting with a password not sign the user in?** The account is
  unverified until the emailed link is opened (see «With a password»). Google
  and the signed-in path prove the email, so they land on the portal at once.
